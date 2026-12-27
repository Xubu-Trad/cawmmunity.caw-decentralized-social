// Local Cancun EVM calls only. No signed transaction, peer, wallet,
// upstream provider, or ability to publish any message. These synthetic
// headers commit the call inputs. They are not Ethereum blocks.
import {Common,Hardfork,Sepolia} from '@ethereumjs/common';
import {createEVM} from '@ethereumjs/evm';
import {createAddressFromString as address,createContractAddress,createZeroAddress} from '@ethereumjs/util';
import {getMerkleStateProof,MerkleStateManager} from '@ethereumjs/statemanager';
import {Bloom} from '@ethereumjs/vm';
import {data,need,hash,rlp} from '../../release/sepolia/replay/block-range/state/trie.mjs';
import {receiptsRoot,emptyRoot} from '../../release/sepolia/replay/block-range/logbook/receipts.mjs';
import {digest} from '../../release/sepolia/replay/block-range/logbook/range-reader.mjs';
import {inputs,programs,workload,firstHeight,wrongEpoch} from './local-choices.mjs';

const marker=Buffer.from('CAW/OFFLINE-UNSIGNED/1');
const asHex=v=>'0x'+Buffer.from(v).toString('hex');
const qty=n=>'0x'+n.toString(16);
const integer=n=>{
  if(!n)return Buffer.alloc(0);
  const h=n.toString(16);
  return Buffer.from((h.length%2?'0':'')+h,'hex');
};
const fields=('parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom '+
  'difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas '+
  'withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot').split(' ');
const numbers=new Set([7,8,9,10,11,15,17,18]);
const clock=h=>1900000000+h; // Logical order only. Never a custody timestamp.
const gasLimit=30000000n;
const zero=asHex(Buffer.alloc(32));

function record(previous,n,call,result,stateRoot){
  const {sender,to,payload,refusal}=call;
  const gas=result.executionGasUsed;
  const ok=!result.exceptionError;
  const logs=(result.logs??[]).map(([account,topics,body])=>({
    address:asHex(account),topics:topics.map(asHex),data:asHex(body)
  }));
  need(ok!==refusal&&gas>0n&&gas<gasLimit,'unexpected EVM outcome at '+n);
  if(refusal)need(result.exceptionError.error==='revert'&&!logs.length&&
    Buffer.from(result.returnValue).equals(wrongEpoch),'expected previous-holder refusal');
  const filter=new Bloom();
  const events=logs.map(log=>{
    const who=data(log.address,20),topics=log.topics.map(t=>data(t,32));
    for(const x of [who,...topics])filter.add(x);
    return [who,topics,data(log.data,(log.data.length-2)/2)];
  });
  const bloom=Buffer.from(filter.bitvector);
  const receipt=rlp([integer(ok?1:0),integer(gas),bloom,events]);
  // Commit the entire unsigned message, including the simulated caller.
  // The ordinary reader never attributes a real network fee or signature.
  const action=rlp([marker,integer(n),data(sender,20),to?data(to,20):Buffer.alloc(0),payload]);
  const header=[previous,hash(rlp([])),asHex(Buffer.alloc(20)),stateRoot,
    receiptsRoot([action]),receiptsRoot([receipt]),asHex(bloom),0,n,gasLimit,gas,clock(n),
    asHex(marker),previous,asHex(Buffer.alloc(8)),0,emptyRoot,0,0,zero];
  const blockHash=hash(rlp(header.map((x,i)=>numbers.has(i)?integer(x):data(x))));
  const block=Object.fromEntries(fields.map((f,i)=>[f,numbers.has(i)?qty(header[i]):header[i]]));
  return {
    header:{...block,hash:blockHash,uncles:[],withdrawals:[],transactions:[hash(action)]},
    rows:[{type:'0x0',status:qty(ok?1:0),blockHash,blockNumber:qty(n),transactionIndex:'0x0',
      cumulativeGasUsed:qty(gas),logsBloom:asHex(bloom),logs}]
  };
}

export async function executeTrial(build,source,observer,extension=null){
  const choice=inputs(source,observer,extension);
  const job=workload(choice,programs(build),
    (caller,n)=>createContractAddress(address(caller),BigInt(n)).toString());
  const common=new Common({chain:Sepolia,hardfork:Hardfork.Cancun});
  const sm=new MerkleStateManager({common});
  const evm=await createEVM({common,stateManager:sm});
  const rows=[],roles=[];
  let previous=job.parent,earlier=null;
  for(const [index,call] of job.calls.entries()){
    const n=index+1;
    const block={header:{number:BigInt(n),coinbase:createZeroAddress(),timestamp:BigInt(clock(n)),
      difficulty:0n,prevRandao:data(previous,32),gasLimit,baseFeePerGas:0n,getBlobGasPrice:()=>1n}};
    const {createdAddress,execResult}=await evm.runCall({block,caller:address(call.sender),
      to:call.to?address(call.to):undefined,gasLimit:gasLimit-1n,data:call.payload});
    await evm.journal.cleanup();
    sm.originalStorageCache.clear();
    const root=asHex(await sm.getStateRoot());
    const r=record(previous,n,call,execResult,root);
    if(n<=4){
      need(createdAddress?.toString()===job.roles[index],'creation role');
      const code=Buffer.from(await sm.getCode(createdAddress));
      need(code.length>0,'program absent');
      roles.push([job.roles[index],hash(code)]);
    }
    rows.push(r);
    previous=r.header.hash;
    if(n===firstHeight){
      earlier=digest(['caw/local-two-stops/1',job.parent,roles,n,previous]);
      need(!extension||earlier===choice.prior,'earlier history changed');
    }
  }
  const end=rows.length;
  const opts={paired:true,parent:job.parent.slice(2),roles,first:firstHeight,
    earlier:rows[firstHeight-1].header.hash,end,tip:previous};
  // This callback is private to the local capture. Never expose it as RPC.
  // Each proof comes from the root at that exact height. A missing node is fatal.
  const rpc=async(method,params)=>{
    const [key,keys,at]=params;
    if(method==='eth_chainId'&&!params.length)return '0xaa36a7';
    if(method==='eth_getBlockByNumber'||method==='eth_getBlockReceipts'){
      const r=rows[Number(key)-1];
      need(r&&qty(Number(key))===key,'block outside session');
      if(method==='eth_getBlockByNumber'&&params.length===2&&keys===false)return structuredClone(r.header);
      if(method==='eth_getBlockReceipts'&&params.length===1)return structuredClone(r.rows);
    }
    need(method==='eth_getProof'&&params.length===3&&job.roles.includes(key)&&
      Array.isArray(keys)&&keys.length<=16,'unknown trial request');
    const r=keys.length?rows.find(o=>at?.requireCanonical===true&&o.header.hash===at.blockHash)
      :at===qty(end)?rows[end-1]:undefined;
    need(r,'wrong proof point');
    const view=sm.shallowCopy();
    await view.setStateRoot(data(r.header.stateRoot,32));
    const proof=await getMerkleStateProof(view,address(key),keys.map(k=>data(k,32)));
    for(const entry of proof.storageProof)entry.value=qty(BigInt(entry.value));
    return proof;
  };
  return {opts,rpc,earlier};
}
