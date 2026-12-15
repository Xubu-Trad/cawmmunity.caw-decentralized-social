// Amsterdam 0x1501 transport, derived from ../independent/restore.mjs.
// No per-height fixture registry. The operator pins the raw input separately.
// Decode only the body and witness. The trusted header is supplied by finality,
// never by the input. All resulting roots have to match after re-execution.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyFinality} from '../../observer/finality.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {cwd,offline} from './source.mjs';
import {pinned} from './checkpoint.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete stateless input');};
const hex=b=>'0x'+b.toString('hex');
const quantity=(b,i)=>'0x'+b.readBigUInt64LE(i).toString(16);
const mib=1048576;
const sha=b=>createHash('sha256').update(b).digest('hex');

// SSZ offsets are relative to the start of each container or list.
function split(bytes,fixed,fields){
  const offsets=fields.map(i=>bytes.readUInt32LE(i));
  check(offsets[0]===fixed);
  offsets.push(bytes.length);
  return offsets.slice(0,-1).map((from,i)=>{
    check(from<=offsets[i+1] && offsets[i+1]<=bytes.length);
    return bytes.subarray(from,offsets[i+1]);
  });
}
function list(bytes,limit){
  if(!bytes.length)return [];
  const count=bytes.readUInt32LE()/4;
  check(Number.isInteger(count) && count>0 && count<=limit);
  return split(bytes,4*count,Array.from({length:count},(_,i)=>4*i)).map(item=>{check(item.length>0);return hex(item);});
}

export function unpack(input,header){
  check(input.length<=16*mib && input.readUInt16BE()===0x1501 && input.readBigUInt64LE(10)===11155111n);
  const [request,witness]=split(input.subarray(2),16,[0,4]);
  const [payload]=split(request,44,[0,4,40]);
  check(hex(request.subarray(8,40))===header.parentBeaconBlockRoot &&
    quantity(payload,404)===header.number && quantity(payload,428)===header.timestamp &&
    quantity(payload,532)===header.slotNumber && hex(payload.subarray(472,504))===header.hash);
  const [,transactions,withdrawals]=split(payload,540,[436,504,508,528]);
  check(withdrawals.length%44===0 && withdrawals.length<=44*16);
  const body={transactions:list(transactions,4096),withdrawals:[]};
  for(let i=0;i<withdrawals.length;i+=44){
    body.withdrawals.push({index:quantity(withdrawals,i),validatorIndex:quantity(withdrawals,i+8),
      address:hex(withdrawals.subarray(i+16,i+36)),amount:quantity(withdrawals,i+36)});
  }
  const [state,codes,headers]=split(witness,12,[0,4,8]);
  return {body,witness:{state:list(state,65536),codes:list(codes,8192),headers:list(headers,256)}};
}

async function reconstruct(link,finalityFile,inputFile,expected,destination){
  const finality=snapshot(finalityFile);
  const proof=decode(finality);
  check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000));
  const tip=verifyFinality(link.startingRoot,proof,proof.at);
  check(tip.bootstrapSlot===link.slot && tip.finalizedSlot<=link.checkpoint &&
    link.blocks[tip.executionBlock]===tip.executionHash);
  const bytes=snapshot(inputFile,16*mib);
  check(typeof expected==='string' && sha(bytes)===expected);
  const {body,witness}=unpack(bytes,proof.execution);
  const dir=mkdtempSync(join(tmpdir(),'caw-restore-'));
  try{
    const save=(path,bytes)=>writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
    for(const [key,value] of Object.entries({body,witness,header:proof.execution}))
      save(join(dir,key+'.json'),JSON.stringify(value));
    const go=name=>execFileSync('go',['run','-mod=readonly','../independent/'+name+'.go',dir,tip.executionHash],{
      cwd,timeout:180000,maxBuffer:mib,
      stdio:['ignore','pipe','pipe'],env:offline()});
    go('restore');
    const result=decode(go('roots'));
    check(result.Block===tip.executionBlock && result.Hash===tip.executionHash &&
      result.Transactions===body.transactions.length && result.StateRoot===tip.stateRoot &&
      result.ReceiptsRoot===proof.execution.receiptsRoot && result.TransactionsRoot===proof.execution.transactionsRoot);
    mkdirSync(destination,{mode:0o700});
    for(const file of ['block.json','receipts.json','witness.json'])
      save(join(destination,file),snapshot(join(dir,file),({'block.json':12,'receipts.json':20,'witness.json':64})[file]*mib));
    save(join(destination,'finality.json'),finality);
    return {scope:link.scope,chainId:link.chainId,checkpoint:link.checkpoint,startingRoot:link.startingRoot,
      block:result.Block,hash:result.Hash,stateRoot:result.StateRoot,receiptsRoot:result.ReceiptsRoot,
      transactionsRoot:result.TransactionsRoot,transactions:result.Transactions,
      successful:result.Successful,reverted:result.Reverted,inputSha256:expected,
      executionReplayed:true,receiptsReconstructed:true,initialTrustEstablished:false,
      operatorIndependenceEstablished:false,publicCawDeploymentVerified:false,signingEnabled:false};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export function materialize(file,receipt,fingerprint,proof,input,expected,destination){
  return pinned(file,receipt,fingerprint,link=>reconstruct(link,proof,input,expected,destination));
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    check(args.length===7);
    console.log(JSON.stringify(await materialize(...args),null,2));
  }catch{
    console.error('INCOMPLETE. Check the historical link, input digest, finality, execution and new output path.');
    process.exitCode=1;
  }
}
