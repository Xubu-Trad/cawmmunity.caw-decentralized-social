// Offline historical recovery. Supply the trust anchor and saved intent
// separately. No file in a capture can select an executable or an endpoint.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {closeSync,constants,openSync,fstatSync,readSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {descriptor,signedCandidate} from '../../browser/continuity/match.mjs';

const {getAddress,keccak256}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const mib=1048576;
const hash=h=>typeof h==='string' && /^0x[0-9a-f]{64}$/.test(h);
const decode=data=>parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(data));
const exact=(item,...fields)=>item && Object.keys(item).sort().join(',')===fields.sort().join(',');
function check(ok){if(!ok)throw Error('Incomplete evidence');}
const digest=data=>createHash('sha256').update(data).digest('hex');
const local=name=>fileURLToPath(new URL(name,import.meta.url));

// Read through one descriptor, bounded even when a path changes during import.
function read(path,limit){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stat=fstatSync(fd);
    check(stat.isFile() && stat.size>0 && stat.size<=limit);
    const data=Buffer.alloc(stat.size);
    let n=0;
    while(n<data.length){
      const count=readSync(fd,data,n,data.length-n);
      check(count>0);
      n+=count;
    }
    check(readSync(fd,Buffer.alloc(1))===0);
    return data;
  }finally{closeSync(fd);}
}
async function stdin(){
  const chunks=[];
  let length=0;
  for await(const chunk of process.stdin){
    length+=chunk.length;
    check(length<=1024);
    chunks.push(chunk);
  }
  return decode(Buffer.concat(chunks));
}
function lookup(request,deployment){
  if(request.kind==='transaction'){
    check(!deployment && exact(request,'kind','sender','signingHash') &&
      hash(request.signingHash) && /^0x[0-9a-fA-F]{40}$/.test(request.sender));
    return {sender:getAddress(request.sender),signingHash:request.signingHash};
  }
  check(request.kind==='funded' && exact(request,'kind','digest','deploymentSha256') &&
    hash(request.digest) && typeof deployment==='string');
  const data=read(deployment,32768);
  check(digest(data)===request.deploymentSha256);
  return {record:descriptor(decode(data)),digest:request.digest};
}
function invoke(program,args,input){
  // Both programs come from the local reviewed checkout. Go must use its
  // installed toolchain and module cache, including for the nested driver.
  const env={...process.env,CGO_ENABLED:'0',GOWORK:'off',GOTOOLCHAIN:'local',GOPROXY:'off',GOFLAGS:''};
  const result=execFileSync(program,args,{cwd:local('../geth/'),env,input,
    timeout:210000,maxBuffer:32*mib,stdio:[input?'pipe':'ignore','pipe','pipe']});
  return JSON.parse(result.toString('utf8'));
}

function select(block,request){
  const rows=invoke('go',['run','-mod=readonly','../recovery/index.go'],block);
  check(Array.isArray(rows) && rows.length<=4096);
  const wallet=request.record?.contracts.FundedWallet.address;
  let found;
  for(const [index,row] of rows.entries()){
    if(wallet){
      if(!row.To || getAddress(row.To)!==wallet)continue;
      if(!signedCandidate(row.Raw,request.record,request.digest))continue;
    }else if(row.SigningHash!==request.signingHash || getAddress(row.Sender)!==request.sender)continue;
    check(!found && hash(row.Hash) && keccak256(row.Raw)===row.Hash);
    found={...row,index};
  }
  check(found);
  return found;
}

// Only the local verifier can request records. The archive supplies ordered
// answers, never instructions, URLs, methods to dispatch, or an RPC client.
export async function consumeProofs(rows,verify){
  check(Array.isArray(rows) && rows.length>0 && rows.length<=512);
  let i=0;
  const result=await verify(async(method,params)=>{
    check(['eth_getProof','eth_getCode','eth_call'].includes(method));
    const row=rows[i++];
    check(exact(row,'request','response') &&
      JSON.stringify(row.request)===JSON.stringify([method,params]));
    return row.response;
  });
  check(i===rows.length);
  return result;
}

async function attempt(source,root,request){
  const dir=mkdtempSync(join(tmpdir(),'caw-recovery-'));
  try{
    const copy=(name,limit)=>{
      const data=read(join(source,name+'.json'),limit*mib);
      writeFileSync(join(dir,name+'.json'),data,{flag:'wx',mode:0o600});
      return data;
    };
    const proof=decode(copy('finality',1));
    check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
    const tip=verifyFinality(root,proof,proof.at);
    const chosen=select(copy('block',12),request);
    copy('receipts',20);
    copy('witness',64);
    const replay=invoke(process.execPath,[local('../replay-finalized.mjs'),'verify',dir,root,chosen.Hash]);
    const execution=replay.execution,rc=execution.Selected;
    check(replay.mode==='verify' && replay.historical===true && replay.trustedRoot===root &&
      replay.executionReplayed===true && replay.allReceiptsVerified===true &&
      replay.lightClientFinalityRelativeToRoot===true && replay.chainId===11155111 &&
      replay.observedAt===proof.at && replay.finalizedSlot===tip.finalizedSlot &&
      execution.Block===tip.executionBlock && execution.Hash===tip.executionHash &&
      execution.StateRoot===tip.stateRoot && execution.TransactionsRoot===proof.execution.transactionsRoot &&
      execution.ReceiptsRoot===proof.execution.receiptsRoot && rc.transactionHash===chosen.Hash &&
      rc.blockHash===execution.Hash && BigInt(rc.blockNumber)===BigInt(execution.Block) &&
      BigInt(rc.transactionIndex)===BigInt(chosen.index) && ['0x0','0x1'].includes(rc.status) &&
      getAddress(execution.Sender.Address)===getAddress(chosen.Sender) &&
      Number.isSafeInteger(execution.Sender.NonceBefore) &&
      BigInt(execution.Sender.NonceBefore)===BigInt(chosen.Nonce));
    // Geth encodes a nil receipt log slice as JSON null. This is the
    // locally replayed receipt. A missing field still fails closed.
    check(rc.logs===null || Array.isArray(rc.logs));
    const logCount=rc.logs===null?0:rc.logs.length;
    check(rc.status!=='0x0' || logCount===0);
    let funded;
    if(request.record){
      check(rc.status==='0x1');
      const {bindFunded}=await import('./funded.mjs');
      const rows=decode(read(join(source,'funded-reads.json'),mib));
      funded=await consumeProofs(rows,rpc=>bindFunded({execution,rpc,raw:chosen.Raw,
        record:request.record,digest:request.digest,timestamp:tip.executionTime}));
      check(funded);
    }
    return {scope:'HISTORICAL_SEPOLIA',chainId:11155111,trustedRoot:root,initialTrustEstablished:false,
      observedAt:proof.at,finalizedSlot:tip.finalizedSlot,participants:tip.participants,
      committeeSize:tip.committeeSize,rotations:tip.rotations.length,executionReplayed:true,
      lightClientFinalityRelativeToRoot:true,receiptsVerified:execution.Transactions,
      block:execution.Block,blockHash:execution.Hash,stateRoot:execution.StateRoot,
      transactionIndex:chosen.index,transactionHash:chosen.Hash,sender:chosen.Sender,
      nonce:chosen.Nonce,status:rc.status==='0x1'?'SUCCESS':'REVERTED',
      gasUsed:rc.gasUsed,logCount,funded,
      publicCawDeploymentVerified:false,signingEnabled:false,deploymentEnabled:false};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export async function recoverFromArchives(root,request,dirs,deployment){
  check(hash(root) && Array.isArray(dirs) && dirs.length>=1 && dirs.length<=4);
  const wanted=lookup(request,deployment);
  const attempts=[];
  for(const [index,dir] of dirs.entries()){
    try{
      const report=await attempt(resolve(dir),root,wanted);
      return {...report,attempts:[...attempts,{archive:index+1,result:'PASS_WITHIN_SCOPE'}]};
    }catch{attempts.push({archive:index+1,result:'INCOMPLETE'});}
  }
  throw Error('Unresolved delivery');
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [root,...dirs]=process.argv.slice(2);
    let deployment;
    if(dirs[0]==='--deployment'){
      dirs.shift();
      deployment=dirs.shift();
      check(deployment);
    }
    const report=await recoverFromArchives(root,await stdin(),dirs,deployment);
    console.log(JSON.stringify(report,(_,v)=>typeof v==='bigint'?String(v):v,2));
  }catch{
    console.error('INCOMPLETE. No verified result. Check the original intent, root, evidence and tools. Do not resend.');
    process.exitCode=1;
  }
}
