// Explicit public reads only. The verifier has no wallet, signing or send method.
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {read as boundedRead,rpc} from '../observer/transport.mjs';
import {verifySepoliaHeader} from '../observer/headers.mjs';
import {word,proveSlots} from '../observer/state.mjs';
import {inspectEthereumStateProof} from '../../../reference/ethereum-state-proof.mjs';
import {cwd,offline} from '../replay/onboard/source.mjs';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';
import {verify} from '../replay/beacon/first.mjs';
import {height,compareFunding,paid,address,need,sha,chain,quantity} from './roots.mjs';

const path=x=>fileURLToPath(new URL(x,import.meta.url));
const configFile=path('../replay/accounts/operators.example.json');
const configSha256='2b7da3daeb7d88a62e0892862a12a49dbd959b66c6968a17322bda0e4d312e11';
const tlsPin='a360235b352bfa335782cf6b1e12f4be5369fdf741828feb1f5c866af29db6d4';
const clock=()=>Math.floor(Date.now()/1000);
const key=word(height%8191);
const ring='0x0000f90827f1c53a10cb7a02335b175320002935';
const code='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const get=(dir,name)=>decode(snapshot(join(dir,name+'.json'),1048576));
const save=(dir,name,x)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(x)+'\n',{flag:'wx',mode:0o600,flush:true});
const hashArgs=blockHash=>({blockHash,requireCanonical:true});
export function account(root,a){return readAccount(root,a,address);}
export function readAccount(root,a,target){
  need(/^0x[0-9a-f]{40}$/.test(target),'account address');
  const x=inspectEthereumStateProof(a,{stateRoot:root,address:target,storageKeys:[]});
  const proof=execFileSync('go',['run','-mod=readonly',path('account.go')],{
    input:JSON.stringify({root,address:target,nodes:a.accountProof}),timeout:180000,cwd,env:offline(),maxBuffer:1024
  }).toString().trim();
  const wei=String(quantity(x.balance)),nonce=String(quantity(x.nonce));
  need(proof===(x.accountExists?[wei,nonce,x.codeHash,x.storageHash].join(' '):'absent'),'second account reader');
  return {exists:x.accountExists,wei,nonce,codeHash:x.codeHash};
}

export function tipFor(report,header,live,now=clock()){
  const {block}=report.descendant;
  need(block>height&&block-height<=8191,'funding history window');
  return accountTip(report,header,live,now);
}
// A new account proof at a signed tip need not reference the ring buffer.
// This separate path never attests a historical payment.
export function accountTip(report,header,live,now=clock()){
  const {block:number,hash}=report.descendant;
  if(live)need(now>=report.completedAt&&now-report.observedAt<=3600,'new checkpoint required');
  const h=verifySepoliaHeader(header,{number,hash,now:live?now:report.completedAt,maxAgeSeconds:3600,maxFutureSeconds:0});
  need(h.profile==='amsterdam-23','fork');
  return h;
}

export async function committedBlock(tip,data,body){
  need(data.chainId==='0xaa36a7'&&tip.number>height&&tip.number-height<=8191,'history range');
  const h=await proveSlots({executionHash:tip.hash,stateRoot:tip.stateRoot},()=>data.ring,ring,code,[key]);
  const block=verifySepoliaHeader(body,{hash:word(h(key)),number:height,now:tip.timestamp,maxAgeSeconds:172800,maxFutureSeconds:0});
  return block;
}

export async function checkFunds(tip,data,body,receipts){
  const block=await committedBlock(tip,data,body);
  const prior=verifySepoliaHeader(data.previous,{hash:block.parentHash,number:height-1,now:block.timestamp,maxAgeSeconds:3600,maxFutureSeconds:0});
  const before=account(prior.stateRoot,data.before),after=account(block.stateRoot,data.after);
  const final=account(tip.stateRoot,data.final);
  need(BigInt(after.wei)-BigInt(before.wei)===paid,'block balance delta');
  need(quantity(data.balance).toString()===final.wei&&quantity(data.nonce).toString()===final.nonce,'RPC and proof disagree');
  return {funding:compareFunding(body,receipts),before,after,final};
}

// In recovery mode only the two historical account paths come from the
// supplied snapshot. Require the chosen service to return its own block,
// every receipt and fresh final-state and history proofs. No silent retry.
export function publicReader(provider){
  need(['panda','publicnode','tenderly'].includes(provider),'provider');
  return async(m,p)=>{
    if(provider!=='tenderly')return rpc(m,p,provider);
    const r=await boundedRead('https://sepolia.gateway.tenderly.co',{jsonrpc:'2.0',id:1,method:m,params:p});
    need(Object.keys(r).sort().join()==='id,jsonrpc,result'&&r.jsonrpc==='2.0'&&r.id===1&&r.result,'Tenderly '+m);
    return r.result;
  };
}

export async function acquire(tip,dir,provider,historical){
  const read=publicReader(provider);
  mkdirSync(dir,{mode:0o700});
  const chainId=await read('eth_chainId',[]);need(chainId==='0xaa36a7','chain');
  const selector=hashArgs(tip.hash);
  const history=await read('eth_getProof',[ring,[key],selector]);
  const target=await proveSlots({executionHash:tip.hash,stateRoot:tip.stateRoot},()=>history,ring,code,[key]);
  const hash=word(target(key));
  const block=await read('eth_getBlockByHash',[hash,true]);
  verifySepoliaHeader(block,{hash,number:height,now:tip.timestamp,maxAgeSeconds:172800,maxFutureSeconds:0});
  const receipts=await read('eth_getBlockReceipts',['0x'+height.toString(16)]);
  const {transactions,withdrawals,uncles,totalDifficulty,size,...previous}=
    await read('eth_getBlockByHash',[block.parentHash,false]);
  const proof=hash=>read('eth_getProof',[address,[],hashArgs(hash)]);
  const saved=historical?get(historical,'proof'):null;
  const data={chainId,ring:history,previous,before:historical?saved.before:await proof(block.parentHash),
    after:historical?saved.after:await proof(hash),final:await proof(tip.hash),balance:await read('eth_getBalance',[address,selector]),
    nonce:await read('eth_getTransactionCount',[address,selector])};
  await checkFunds(tip,data,block,receipts);
  save(dir,'block',block);save(dir,'receipts',receipts);save(dir,'proof',data);
}

// Never accept a 'verified' JSON summary as a trust input. Repeat first.mjs,
// including the independently pinned checkpoint, both committee readers and
// previously recorded policy. An offline bundle says nothing about freshness.
export async function accountHead({dir,periods,digest,slot,root},live=false){
  const {report}=await verify({configFile,configSha256,tlsPin,dir,periods,digest,slot,root});
  const header=get(dir,'sources/source').tip;
  return {tip:accountTip(report,header,live),report,header};
}
export async function checkedHead(input,live=false){
  const {report,header}=await accountHead(input,live);
  return {tip:tipFor(report,header,live),report,header};
}

export async function verifyFunding({dir,periods,digest,slot,root,proof,provider,historical}){
  const live=provider!==undefined;
  const {tip,report,header}=await checkedHead({dir,periods,digest,slot,root},live);
  need(!historical||live,'history needs explicit source');
  if(live)await acquire(tip,proof,provider,historical);
  const data=get(proof,'proof');
  const results=await checkFunds(tip,data,get(proof,'block'),get(proof,'receipts'));
  if(live)tipFor(report,header,true);
  return {result:'PASS_WITHIN_SCOPE',scope:'SEPOLIA_FINALIZED_SNAPSHOT',chainId:chain,address,
    block:tip.number,hash:tip.hash,stateRoot:tip.stateRoot,timestamp:tip.timestamp,
    baseFeeWei:String(quantity(header.baseFeePerGas)),checkpoint:{slot:report.checkpoint,root:report.beacon,digest,
      rotations:report.committeeRotations,participants:report.descendant.participants,
      minimumParticipants:report.minimumParticipants,observedAt:report.observedAt},
    proofSha256:sha(snapshot(join(proof,'proof.json'))),...results,
    independentOperatorProven:false,trustlessBootstrap:false,publicFundedCaw:false,
    signingEnabled:false,broadcastEnabled:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,dir,periods,digest,slot,root,proof,provider,historical,...rest]=process.argv.slice(2);
  need(proof&&((mode==='--online'&&provider&&!historical)||(mode==='--recover-online'&&provider&&historical)||(mode==='verify'&&!provider&&!historical))&&!rest.length,'arguments');
  const r=await verifyFunding({dir,periods,digest,slot,root,proof,provider,historical});
  console.log(JSON.stringify(r,null,2));
}
