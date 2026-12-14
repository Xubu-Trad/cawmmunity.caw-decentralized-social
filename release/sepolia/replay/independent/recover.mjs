// Offline only. The archive cannot select the pins, the level of evidence,
// the user's original intent, the deployment descriptor or another source.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {verifyFinality} from '../../observer/finality.mjs';
import {recoverFromArchives} from '../recovery/recover.mjs';
import {verifyLink,decode} from './anchor.mjs';
import {snapshot} from './acquire.mjs';

const {getAddress}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const check=ok=>{if(!ok)throw Error('Incomplete recovery');};
const hash=h=>typeof h==='string' && /^0x[a-f0-9]{64}$/.test(h);
const mib=1048576;

function checkIntent(mode,request,deployment){
  if(request.kind==='funded'){
    check(mode==='replay' && deployment && hash(request.digest) &&
      typeof request.deploymentSha256==='string' && /^[0-9a-f]{64}$/.test(request.deploymentSha256));
    return;
  }
  check(!deployment && request.kind==='transaction' &&
    Object.keys(request).sort().join(',')==='kind,sender,signingHash' &&
    hash(request.signingHash) && typeof request.sender==='string' &&
    /^0x[0-9a-fA-F]{40}$/.test(request.sender));
  getAddress(request.sender);
}

function inclusion(dir,tip,execution,request){
  const args=['run','-mod=readonly','../independent/roots.go',dir,tip.executionHash];
  const input=request.kind==='transaction'?request.signingHash+' '+request.sender:undefined;
  if(input)args.push('--intent');
  const body=decode(execFileSync('go',args,{
    cwd:fileURLToPath(new URL('../geth/',import.meta.url)),input,stdio:[input?'pipe':'ignore','pipe','pipe'],
    timeout:120000,maxBuffer:mib,
    env:{...process.env,CGO_ENABLED:'0',GOWORK:'off',GOFLAGS:'',GOTOOLCHAIN:'local',GOPROXY:'off'}
  }));
  check(body.Hash===tip.executionHash && body.Block===tip.executionBlock &&
    body.StateRoot===tip.stateRoot && body.ParentHash===execution.parentHash &&
    body.ReceiptsRoot===execution.receiptsRoot && body.TransactionsRoot===execution.transactionsRoot &&
    body.Successful+body.Reverted===body.Transactions && body.Transactions>0);
  if(request.kind==='transaction'){
    const s=body.Selected;
    check(hash(s.Hash) && [0,1].includes(s.Status) && getAddress(s.Sender)===getAddress(request.sender) &&
      [s.Index,s.Nonce,s.GasUsed,s.Logs].every(n=>Number.isSafeInteger(n) && n>=0) &&
      s.Index<body.Transactions && (s.Status===1 || s.Logs===0));
  }
  return body;
}

async function attempt(mode,link,request,source,deployment){
  const dir=mkdtempSync(join(tmpdir(),'caw-independent-'));
  try{
    const copy=(name,limit)=>{
      const data=snapshot(join(source,name+'.json'),limit*mib);
      writeFileSync(join(dir,name+'.json'),data,{mode:0o600,flag:'wx'});
      return data;
    };
    const proof=decode(copy('finality',1));
    check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
    const tip=verifyFinality(link.startingRoot,proof,proof.at);
    check(tip.bootstrapSlot===link.slot && tip.finalizedSlot<=link.checkpoint &&
      tip.executionHash===link.blocks[tip.executionBlock]);
    copy('block',12);
    copy('receipts',20);
    if(mode==='replay')copy('witness',64);
    if(deployment)copy('funded-reads',1);
    const body=inclusion(dir,tip,proof.execution,request);
    const s=body.Selected;
    const report={scope:link.scope,chainId:link.chainId,mode,checkpoint:link.checkpoint,
      trustedBeacon:link.beacon,trustedExecution:link.execution,route:link.route,
      startingRoot:link.startingRoot,startingSlot:link.slot,historicalLinkVerified:true,
      initialTrustEstablished:false,operatorIndependenceEstablished:false,
      observedAt:proof.at,finalizedSlot:tip.finalizedSlot,rotations:tip.rotations.length,
      lightClientFinalityRelativeToRoot:true,participants:tip.participants,committeeSize:tip.committeeSize,
      block:body.Block,blockHash:body.Hash,stateRoot:body.StateRoot,
      receiptsRoot:body.ReceiptsRoot,transactionsRoot:body.TransactionsRoot,
      receiptsVerified:body.Transactions,successful:body.Successful,reverted:body.Reverted,
      executionReplayed:false,publicCawDeploymentVerified:false,signingEnabled:false,deploymentEnabled:false};
    if(s)Object.assign(report,{transactionHash:s.Hash,transactionIndex:s.Index,sender:s.Sender,
      nonce:'0x'+s.Nonce.toString(16),status:s.Status===1?'SUCCESS':'REVERTED',gasUsed:'0x'+s.GasUsed.toString(16),logCount:s.Logs});
    if(mode==='inclusion')return report;
    // The stronger mode reruns the parent verifier on the same private snapshot.
    const replay=await recoverFromArchives(link.startingRoot,request,[dir],deployment);
    check(replay.executionReplayed && replay.blockHash===body.Hash && replay.stateRoot===body.StateRoot &&
      replay.receiptsVerified===body.Transactions && replay.finalizedSlot===tip.finalizedSlot);
    if(s)check(replay.transactionHash===s.Hash && replay.transactionIndex===s.Index &&
      replay.status===report.status && BigInt(replay.nonce)===BigInt(s.Nonce) && replay.logCount===s.Logs &&
      BigInt(replay.gasUsed)===BigInt(s.GasUsed) && getAddress(replay.sender)===getAddress(s.Sender));
    else check(replay.funded);
    return {...report,...replay};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export async function recover(mode,beacon,execution,file,request,archives,deployment){
  check(['inclusion','replay'].includes(mode) &&
    Array.isArray(archives) && archives.length>=1 && archives.length<=4);
  checkIntent(mode,request,deployment);
  const link=await verifyLink(beacon,execution,file);
  const attempts=[];
  for(const [index,source] of archives.entries()){
    try{
      const report=await attempt(mode,link,request,resolve(source),deployment);
      return {...report,attempts:[...attempts,{archive:index+1,result:'PASS_WITHIN_SCOPE'}]};
    }catch{attempts.push({archive:index+1,result:'INCOMPLETE'});}
  }
  throw Error('Unresolved delivery');
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,beacon,execution,file,...archives]=process.argv.slice(2);
    let deployment;
    if(archives[0]==='--deployment'){
      archives.shift();
      deployment=archives.shift();
      check(deployment);
    }
    let data=Buffer.alloc(0);
    for await(const chunk of process.stdin){
      check(data.length+chunk.length<=1024);
      data=Buffer.concat([data,chunk]);
    }
    const report=await recover(mode,beacon,execution,file,decode(data),archives,deployment);
    console.log(JSON.stringify(report,(_,v)=>typeof v==='bigint'?String(v):v,2));
  }catch{
    console.error('INCOMPLETE. No verified result at the requested level. Do not resend.');
    process.exitCode=1;
  }
}
