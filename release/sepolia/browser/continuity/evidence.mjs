// Local, hash-relative evidence only. The browser receives a bounded read
// transcript. It never connects to a provider, sponsor or deployment URL.
import {Buffer} from 'node:buffer';
import {decodeRlp,keccak256,toQuantity,getAddress} from 'ethers';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {orderedEnvelopeRoot} from '../../../../reference/ethereum-block-transactions.mjs';
import {encodeHeader,readBlockEntry} from '../../../../integration/local-console/registration/single-post-proof.mjs';
import {accountChange} from '../../replay/account-change.mjs';
import {isHash,requireOk as check} from '../adapter/wallet.mjs';
import {descriptor,signedCandidate,reconstruct} from './match.mjs';

const schema='caw-local-delivery/1';
const maxBlocks=64,maxTx=32;
const root=list=>orderedEnvelopeRoot(list.map(v=>Buffer.from(v.slice(2),'hex')),
  node=>Buffer.from(keccak256(node).slice(2),'hex'));
const tip=b=>({executionHash:b.hash,executionBlock:Number(b.number),stateRoot:b.stateRoot,localAnvil:true});
const key=(method,params)=>JSON.stringify([method,params]);
const byHash=(rpc,hash)=>rpc('eth_getBlockByHash',[hash,false]);

// Use only Cancun headers in this disposable build. In particular this is
// not a Sepolia header/finality decoder or a mode switch on a public verifier.
function header(b,hash,child){
  check(isHash(hash) && b?.hash===hash && isHash(b.parentHash) && isHash(b.stateRoot) &&
    b.withdrawalsRoot!=null && b.blobGasUsed!=null && b.excessBlobGas!=null &&
    b.parentBeaconBlockRoot!=null && b.requestsHash==null && b.blockAccessListHash==null &&
    Number.isSafeInteger(Number(b.number)) && Number(b.number)>=0 &&
    toQuantity(b.number)===b.number && (!child || BigInt(child.number)===BigInt(b.number)+1n),
    'Missing or disconnected local header');
  encodeHeader(b);
}
function indexes(block){
  const hashes=block.transactions;
  check(Array.isArray(hashes) && hashes.length<=maxTx && hashes.every(isHash) &&
    new Set(hashes).size===hashes.length,'Unsupported local block');
  return hashes;
}
function inputs(digest,anchor){
  check(isHash(digest) && isHash(anchor) && digest!==anchor,'Supply the original digest and an independent execution hash');
}
async function inclusion(rpc,b,parent,index){
  const hashes=indexes(b);
  check(Number.isSafeInteger(index) && index>=0 && index<hashes.length,'Invalid transaction index');
  const rows=[];
  for(let i=0;i<hashes.length;i++)rows.push(await readBlockEntry(rpc,b,i));
  check(root(rows.map(r=>r.txBytes))===b.transactionsRoot &&
    root(rows.map(r=>r.receipt))===b.receiptsRoot,'Transaction or receipt root mismatch');
  const others=new Set();
  let selected;
  for(const [i,{txBytes,receipt}] of rows.entries()){
    const kind=parseInt(receipt.slice(2,4),16);
    const typed=kind<128;
    const [status,,,logs]=decodeRlp(typed?'0x'+receipt.slice(4):receipt);
    if(i!==index){
      for(const [address] of logs)others.add(address);
    }else{
      check(status==='0x01','Only successful inclusion can establish delivery');
      selected={txBytes,type:typed?kind:0,logs:logs.map(([address,topics,data])=>({address,topics,data}))};
    }
  }
  const execution={Block:Number(b.number),Hash:b.hash,StateRoot:b.stateRoot,
    ParentHash:parent.hash,ParentState:parent.stateRoot,Transactions:rows.length,OtherEmitters:[...others],
    Selected:{transactionHash:hashes[index],transactionIndex:toQuantity(index),blockHash:b.hash,
      blockNumber:b.number,status:'0x1',logs:selected.logs}};
  return {execution,selected};
}

async function verify({record,anchor,digest,distance,index,rpc}){
  inputs(digest,anchor);
  check(Number.isSafeInteger(distance) && distance>=0 && distance<maxBlocks,'Outside local search window');
  let b;
  for(let i=0;i<=distance;i++){
    const hash=b?b.parentHash:anchor;
    const next=await byHash(rpc,hash);
    header(next,hash,b);
    b=next;
  }
  const parent=await byHash(rpc,b.parentHash);
  header(parent,b.parentHash,b);
  const {execution,selected}=await inclusion(rpc,b,parent,index);
  const match=signedCandidate(selected.txBytes,record,digest);
  check(match && match.tx.type===selected.type,'The receipt does not match this authorization');
  const bound=await reconstruct({candidate:match,record,digest,rpc,before:tip(parent),after:tip(b),
    timestamp:BigInt(b.timestamp)});
  const {request,names}=bound,txHash=match.tx.hash;
  const reports=[];
  for(const name of names)reports.push(await accountChange({execution,txHash,record,name,rpc,localAnvil:true}));
  const [payer,recipient]=reports;
  const owner=record.contracts.FundedWallet.address;
  check(payer.operation===(request.op==='move'?'transfer':request.op==='recaw'?'reCAW':request.op) &&
    (request.op==='register'?payer.after.owner===owner:
      payer.before.owner===owner && payer.before.epoch===BigInt(request.epoch)) &&
    (request.op!=='move' || payer.after.owner===getAddress(request.recipient)) &&
    (!recipient || recipient.role==='recipient' && recipient.before.epoch===BigInt(request.targetEpoch)),
    'Operation, owner or recipient mismatch');
  return {scope:'LOCAL_ANVIL',txHash,blockHash:b.hash,block:execution.Block,index,anchor,
    digest,op:request.op,gasPayer:match.tx.from,summary:bound.summary,reports,
    finalized:false,executionReplayed:false,signingEnabled:false};
}

// Rebuild results entirely from evidence. No claims or trust roots may be
// imported from this file. The two external inputs are values, never URLs.
export async function recover(text,{digest,anchor}){
  inputs(digest,anchor);
  const file=parseBoundedJson(text);
  check(file.schema===schema && Object.keys(file).sort().join(',')==='distance,index,reads,record,schema' &&
    Array.isArray(file.reads) && file.reads.length<=512,'Invalid delivery evidence');
  const record=descriptor(file.record);
  const reads=new Map();
  for(const row of file.reads){
    check(Array.isArray(row) && row.length===2 && typeof row[0]==='string' && !reads.has(row[0]),'Duplicate read');
    reads.set(...row);
  }
  const used=new Set();
  async function rpc(method,params){
    const k=key(method,params);
    check(reads.has(k),'Missing chain data');
    used.add(k);
    return reads.get(k);
  }
  const report=await verify({record,digest,anchor,distance:file.distance,index:file.index,rpc});
  check(used.size===reads.size,'Unexpected chain data');
  return report;
}

// Capture only the proof path, never the user's digest or private signing
// material. Raw transactions in the transcript have already been mined.
export async function collect({record,rpc,digest,anchor}){
  inputs(digest,anchor);
  record=descriptor(record);
  check(await rpc('eth_chainId',[])==='0xaa36a7','Wrong chain');
  let child,hash=anchor;
  for(let distance=0;distance<maxBlocks;distance++){
    const b=await byHash(rpc,hash);
    header(b,hash,child);
    const hashes=indexes(b);
    for(const [index,txHash] of hashes.entries()){
      const bytes=await rpc('eth_getRawTransactionByHash',[txHash]);
      check(keccak256(bytes)===txHash,'Missing transaction bytes');
      if(!signedCandidate(bytes,record,digest))continue;
      const rc=await rpc('eth_getTransactionReceipt',[txHash]);
      if(rc?.status==='0x0')continue; // A failed attempt cannot prove non-delivery.
      const reads=new Map();
      const capture=async(method,params)=>{
        const k=key(method,params);
        if(!reads.has(k))reads.set(k,await rpc(method,params));
        return reads.get(k);
      };
      await verify({record,anchor,digest,distance,index,rpc:capture});
      const text=JSON.stringify({schema,record,distance,index,reads:[...reads]});
      const report=await recover(text,{digest,anchor});
      check((await rpc('eth_getBlockByNumber',[(await byHash(rpc,anchor)).number,false]))?.hash===anchor &&
        await rpc('eth_chainId',[])==='0xaa36a7','Chain changed during collection');
      return {text,report};
    }
    if(b.number==='0x0')break;
    child=b;hash=b.parentHash;
  }
  throw Error('Unresolved delivery. Do not resend.');
}
