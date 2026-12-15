// RPC-only hints. Pending transactions have no proof against a finalized
// state root. Agreement is useful for pausing, never for granting consent.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {publicReader} from './funding.mjs';
import {address,quantity,need} from './roots.mjs';
import {genesis} from './plan.mjs';

export async function hints(call){
  const chain=await call('eth_chainId',[]);
  need(chain==='0xaa36a7','Sepolia required');
  const origin=await call('eth_getBlockByNumber',['0x0',false]);
  need(origin.number==='0x0'&&origin.hash===genesis,'chain mismatch');
  // Give no advice from an unavailable or changing pending pool. Keep
  // each failure visible rather than synthesizing a zero or trying a vote.
  const get=async(method,...params)=>{
    try{return String(quantity(await call(method,params)));}
    catch{return null;}
  };
  const pair=async tag=>({
    nonce:await get('eth_getTransactionCount',address,tag),
    wei:await get('eth_getBalance',address,tag)
  });
  const first=await get('eth_blockNumber');
  const latest=await pair('latest');
  const pending=await pair('pending');
  const last=await get('eth_blockNumber');
  return {first,latest,pending,last};
}

export function annotate(anchored,samples){
  need(anchored.chainId===11155111&&anchored.genesis===genesis&&anchored.address===address&&
    anchored.approvedWei==='0'&&anchored.pendingNonceVerified===false&&
    anchored.signingEnabled===false&&anchored.broadcastEnabled===false,'unsupported reference');
  const checks={};
  for(const provider of ['panda','tenderly']){
    const row=samples[provider];
    if(!row){
      checks[provider]={status:'INCOMPLETE',reason:'source unavailable'};
      continue;
    }
    const {first,last,latest,pending}=row;
    const valid=[first,last,latest?.nonce,latest?.wei,pending?.nonce,pending?.wei].every(x=>
      typeof x==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(x));
    const changed=valid&&(first!==last||BigInt(first)<BigInt(anchored.block)||
      [latest,pending].some(v=>v.nonce!==anchored.nonce||v.wei!==anchored.wei));
    checks[provider]={status:!valid?'INCOMPLETE':changed?'RECHECK':'SAME_REPORTED_VALUES',sample:row};
  }
  return {scope:'UNVERIFIED_RPC_OBSERVATIONS_ONLY',chainId:11155111,address,
    compareToBlock:anchored.block,compareToHash:anchored.hash,checks,
    anyMissingOrChanged:Object.values(checks).some(x=>x.status!=='SAME_REPORTED_VALUES'),
    consensusProof:false,pendingNonceVerified:false,privateOrderFlowVisible:false,
    rootTrustEstablished:false,independentOperatorProven:false,approvedWei:'0',
    signingEnabled:false,broadcastEnabled:false};
}

export async function inspectHints(reference){
  const samples={},start=Math.floor(Date.now()/1000);
  for(const label of ['panda','tenderly']){
    try{samples[label]=await hints(publicReader(label));}
    catch{samples[label]=null;}
  }
  return {...annotate(reference,samples),startedAt:start,finishedAt:Math.floor(Date.now()/1000)};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,record,...rest]=process.argv.slice(2);
  need(mode==='--online'&&record&&!rest.length,'pass --online and previous account review');
  const {snapshot}=await import('../replay/independent/acquire.mjs');
  const {decode}=await import('../replay/independent/anchor.mjs');
  // An input report is a comparison target only. Do not assign proof
  // status here. Run preflight.mjs verify before using any of its values.
  const comparison=decode(snapshot(resolve(record),16384));
  need(Number.isSafeInteger(comparison.block)&&comparison.block>0&&
    /^0x[0-9a-f]{64}$/.test(comparison.hash),'comparison target');
  const result=await inspectHints(comparison);
  console.log(JSON.stringify(result,null,2));
  if(result.anyMissingOrChanged)process.exitCode=2;
}
