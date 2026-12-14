// Read-only. Local and public bundles are separate build targets. The wallet
// supplies the signed hash. Never ingest a provider's "verified" JSON report.
import {Buffer} from 'node:buffer';
import {Transaction,decodeRlp,keccak256,getAddress} from 'ethers';
import {orderedEnvelopeRoot} from '../../../reference/ethereum-block-transactions.mjs';
import {encodeHeader,readBlockEntry} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {accountChange} from '../replay/account-change.mjs';
import {verifySepoliaHeader} from '../observer/headers.mjs';
import {verifyFinality} from '../observer/finality.mjs';

const local=__CAW_DISPOSABLE__;
const network=local?1337:11155111;
const pins=__CAW_PINS__;
const hash=s=>typeof s==='string' && /^0x[0-9a-f]{64}$/.test(s);
const check=(ok,reason)=>{if(!ok)throw Error(reason);};
const root=list=>orderedEnvelopeRoot(list.map(v=>Buffer.from(v.slice(2),'hex')),
  node=>Buffer.from(keccak256(node).slice(2),'hex'));
const now=()=>Math.floor(Date.now()/1000);
async function header(rpc,digest) {
  check(hash(digest),'Missing header hash');
  const block=await rpc('eth_getBlockByHash',[digest,false]);
  check(block?.hash===digest,'Missing block');
  if(local) encodeHeader(block);
  else verifySepoliaHeader(block,{hash:digest,now:now(),maxAgeSeconds:86400});
  return block;
}
async function canonical(rpc,b){
  check(BigInt(await rpc('eth_chainId',[]))===BigInt(network),'Network changed');
  check((await rpc('eth_getBlockByNumber',[b.number,false]))?.hash===b.hash,'Block changed');
}

// Relative to the selected block only. Authenticate every receipt before
// deciding whether changes can be attributed to just one transaction.
export async function inclusion({rpc,txHash,blockHash}) {
  check(hash(txHash),'Invalid transaction hash');
  const b=await header(rpc,blockHash);
  const parent=await header(rpc,b.parentHash);
  check(BigInt(parent.number)+1n===BigInt(b.number),'Parent height');
  const hashes=b.transactions;
  check(Array.isArray(hashes) && hashes.length>0 && hashes.length<=512 &&
    hashes.every(hash) && new Set(hashes).size===hashes.length,'Unsupported block');
  const index=hashes.indexOf(txHash);
  check(index!==-1,'Missing transaction');
  const txs=[],receipts=[];
  let size=0;
  for(let i=0;i<hashes.length;i+=6){
    const rows=await Promise.all(hashes.slice(i,i+6).map((_,j)=>readBlockEntry(rpc,b,i+j)));
    for(const {txBytes,receipt} of rows){
      size+=(txBytes.length+receipt.length-4)/2;
      check(size<=8388608,'Block exceeds review limit');
      txs.push(txBytes); receipts.push(receipt);
    }
  }
  check(root(txs)===b.transactionsRoot && root(receipts)===b.receiptsRoot,'Inclusion root mismatch');
  const tx=Transaction.from(txs[index]);
  check(tx.isSigned() && tx.from && tx.hash===txHash && tx.chainId===BigInt(network),'Signature or chain mismatch');
  const others=new Set();
  let logs;
  receipts.forEach((bytes,i)=>{
    const kind=parseInt(bytes.slice(2,4),16);
    const typed=kind<128;
    const [status,,,events]=decodeRlp(typed?'0x'+bytes.slice(4):bytes);
    if(i===index){
      check((typed?kind:0)===tx.type,'Receipt type');
      check(status==='0x01','Transaction reverted');
      logs=events.map(([address,topics,data])=>({address,topics,data}));
    }else for(const [address] of events)others.add(address);
  });
  await canonical(rpc,b);
  return {Block:Number(b.number),Hash:b.hash,StateRoot:b.stateRoot,ParentHash:parent.hash,
    ParentState:parent.stateRoot,Transactions:hashes.length,OtherEmitters:[...others],
    Selected:{transactionHash:txHash,transactionIndex:'0x'+index.toString(16),blockNumber:b.number,
      blockHash:b.hash,status:'0x1',logs},sender:tx.from,to:tx.to,data:tx.data,value:tx.value};
}

// Public verification needs the light-client inputs, an independently chosen
// root and reviewed deployment pins. Walk back at most 128 authenticated links.
export async function verifyFinalizedReceipt({rpc,root,proof,txHash,blockHash}) {
  check(!local && hash(root) && hash(blockHash),'Public finality inputs required');
  const tip=verifyFinality(root,proof,now());
  let cursor=tip.executionHash;
  for(let i=0;i<128 && cursor!==blockHash;i++)cursor=(await header(rpc,cursor)).parentHash;
  check(cursor===blockHash,'Outside verified finality window');
  const execution=await inclusion({rpc,txHash,blockHash});
  const expires=Math.min(1655733600+12*tip.finalizedSlot+3600,tip.executionTime+7200);
  check(now()<expires,'Checkpoint expired');
  return {...execution,expires,finalizedBeaconRoot:tip.finalizedBeaconRoot,executionReplayed:false};
}

export async function reviewTransaction({rpc,txHash,blockHash,names,config,expected,root,proof,record}) {
  check(Array.isArray(names) && names.length>=1 && names.length<=2,'Choose one or two names');
  let execution;
  if(local){
    record=pins;
    check(getAddress(config.registry)===pins.contracts.CawUsernameRegistration.address &&
      getAddress(config.actions.funded)===pins.contracts.FundedNames.address &&
      getAddress(config.token)===pins.contracts.TestCaw.address,'Local deployment mismatch');
    check(hash(config.genesis) && (await rpc('eth_getBlockByNumber',['0x0',false]))?.hash===config.genesis,'Local chain changed');
    execution=await inclusion({rpc,txHash,blockHash});
  }else{
    execution=await verifyFinalizedReceipt({rpc,root,proof,txHash,blockHash});
  }
  if(expected){
    check(execution.sender===getAddress(expected.sender) && execution.to===getAddress(expected.to) &&
      execution.value===0n && execution.data===expected.data,'Signed call differs from review');
  }
  const reports=[];
  for(const name of new Set(names)){
    reports.push(await accountChange({execution,txHash,record,name,rpc,localAnvil:local}));
  }
  await canonical(rpc,{number:execution.Selected.blockNumber,hash:blockHash});
  if(!local) check(now()<execution.expires,'Checkpoint expired');
  return {reports,finalized:!local,executionReplayed:false,signingEnabled:false};
}
