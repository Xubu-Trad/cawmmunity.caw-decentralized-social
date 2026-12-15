// Address and gas review only. No calldata, signing, RPC writes or consent.
// The archive replay separately checks the actual historical top-up.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {accountHead,accountTip,publicReader,readAccount} from './funding.mjs';
import {address,chain,quantity,need,sha,eth} from './roots.mjs';
import {genesis,projection} from './plan.mjs';
import {budget} from './budget.mjs';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';

const feeCap=50000000000n;
const gas=budget([1,2,3].map(n=>JSON.parse(readFileSync(new URL('./results/gas'+n+'.json',import.meta.url))))).costs.deployer.limit;
const max=BigInt(gas)*feeCap;
const now=()=>Math.floor(Date.now()/1000);
const normalize=x=>x.toLowerCase();
function addresses(n){
  need(n>=0n&&n<=4294967292n,'nonce outside projection');
  return Object.fromEntries(Object.entries(projection(Number(n))).map(([k,v])=>[k,normalize(v)]));
}
async function collect(tip,provider) {
  const call=publicReader(provider);
  const chainId=await call('eth_chainId',[]);
  need(chainId==='0xaa36a7','network');
  const origin=await call('eth_getBlockByNumber',['0x0',false]);
  need(origin.number==='0x0' && origin.hash===genesis,'genesis');
  const selector={blockHash:tip.hash,requireCanonical:true};
  const nonce=await call('eth_getTransactionCount',[address,selector]);
  const balance=await call('eth_getBalance',[address,selector]);
  const destinations=addresses(quantity(nonce));
  const proofs=[];
  for(const a of [address,...Object.values(destinations)])proofs.push(await call('eth_getProof',[a,[],selector]));
  return {chainId,genesis:origin.hash,block:tip.hash,balance,nonce,proofs};
}
export function evaluate(tip,data) {
  need(data.chainId==='0xaa36a7' && data.genesis===genesis && data.block===tip.hash,'anchor mismatch');
  need(Array.isArray(data.proofs)&&data.proofs.length===4,'account proof count');
  const payer=readAccount(tip.stateRoot,data.proofs[0],address);
  need(payer.exists&&payer.codeHash===eth.keccak256('0x'),'unexpected deployment account type');
  need(BigInt(payer.nonce)===quantity(data.nonce)&&BigInt(payer.wei)===quantity(data.balance),'separate RPC values differ');
  const targets=Object.entries(addresses(BigInt(payer.nonce))).map(([role,to],i)=>{
    const state=readAccount(tip.stateRoot,data.proofs[i+1],to);
    // A strictly absent account is a more conservative review criterion than
    // the EVM collision rule. Any existing account needs human investigation.
    return {role,address:to,creationNonce:Number(payer.nonce)+i,absent:!state.exists};
  });
  const reserve=BigInt(payer.wei)-max;
  return {chainId:chain,genesis,block:tip.number,hash:tip.hash,stateRoot:tip.stateRoot,timestamp:tip.timestamp,
    address,wei:payer.wei,nonce:payer.nonce,targets,allAbsent:targets.every(t=>t.absent),
    gasLimitSum:gas,assumedMaxFeeWei:String(feeCap),maximumModeledWei:String(max),
    reserveAtLimitsWei:String(reserve),balanceCoversModel:reserve>=0n,
    independentOperatorProven:false,rootTrustEstablished:false,pendingNonceVerified:false,
    approvedWei:'0',fundingHistoryVerifiedHere:false,signingEnabled:false,broadcastEnabled:false};
}
export async function preflight(options){
  const {file,provider}=options,live=provider!==undefined;
  const {tip,report,header}=await accountHead(options,live);
  const data=live?await collect(tip,provider):decode(snapshot(file,262144));
  const facts=evaluate(tip,data);
  const encoded=JSON.stringify(data)+'\n';
  need(Buffer.byteLength(encoded)<=262144,'account evidence limit');
  if(live) {
    accountTip(report,header,true,now());
    writeFileSync(file,encoded,{flag:'wx',mode:0o600,flush:true});
  }
  return {schema:'caw-sepolia-address-review/1',result:'PASS_WITHIN_SCOPE',scope:'FINALIZED_ACCOUNT_SNAPSHOT',
    evidenceSha256:sha(Buffer.from(encoded)),checkpoint:{slot:report.checkpoint,root:report.beacon,digest:report.digest,
    rotations:report.committeeRotations},...facts,baseFeeWei:String(quantity(header.baseFeePerGas))};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [mode,dir,periods,digest,slot,root,file,provider,...rest]=process.argv.slice(2);
  need(file&&((mode==='--online'&&provider)||(mode==='verify'&&!provider))&&!rest.length,'arguments');
  console.log(JSON.stringify(await preflight({dir,periods,digest,slot,root,file,provider}),null,2));
}
