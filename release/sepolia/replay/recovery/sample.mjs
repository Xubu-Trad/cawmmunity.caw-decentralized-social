// Reacquire a historical, non-CAW control from public archives. This never
// loads a URL from a proof and never sends a user's selector to an archive.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {verifyFinality} from '../../observer/finality.mjs';
import {recoverFromArchives} from './recover.mjs';

const read=relative=>parseBoundedJson(readFileSync(new URL(relative,import.meta.url),'utf8'));
const sample=read('sepolia.json');
const [mode,root,dir,...extra]=process.argv.slice(2);
function check(value){if(!value)throw Error('Invalid sample');}
async function acquire(){
  const previous=read('../../observer/previous-period.json');
  const {transitions}=read('../../observer/rotation.json');
  const {at,update,execution}=sample;
  const proof={bootstrap:previous.bootstrap,transitions:[previous.transition,...transitions],at,update,execution};
  const tip=verifyFinality(root,proof,at);
  check(tip.executionBlock===12333044 && tip.finalizedSlot===11790144);
  mkdirSync(dir,{mode:0o700});
  function save(name,value){
    const data=JSON.stringify(value);
    writeFileSync(join(dir,name+'.json'),data,{mode:0o600,flag:'wx'});
    const matches=createHash('sha256').update(data).digest('hex')===sample.sha256[name+'.json'];
    console.log(name,matches?'original capture bytes':'different transport bytes, replay required');
  }
  save('finality',proof);
  const node='https://ethereum-sepolia-rpc.publicnode.com';
  const witness='https://rpc.sepolia.ethpandaops.io';
  for(const [name,url,method,param,limit] of [
    ['block',node,'eth_getBlockByHash',[tip.executionHash,true],12],
    ['receipts',node,'eth_getBlockReceipts',[tip.executionHash],20],
    ['witness',witness,'debug_executionWitness',['0x'+tip.executionBlock.toString(16)],64]
  ]){
    const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
      headers:{'content-type':'application/json'},body:JSON.stringify({method,params:param,id:1,jsonrpc:'2.0'})});
    check(res.ok);
    let length=0;
    const chunks=[];
    for await(const chunk of res.body){
      length+=chunk.length;
      check(length<=limit*1048576);
      chunks.push(chunk);
    }
    const reply=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
    check(reply.id===1 && reply.jsonrpc==='2.0' && !('error' in reply) && reply.result);
    save(name,reply.result);
  }
  console.log('Acquisition only. Run verify separately.');
}
async function verify(){
  const outcomes=[];
  for(const {request,expected} of sample.samples){
    const result=await recoverFromArchives(root,request,[dir]);
    check(result.block===12333044 && result.transactionIndex===expected.index &&
      result.status===expected.status && result.transactionHash===expected.hash &&
      result.receiptsVerified===117 && result.blockHash===sample.execution.hash &&
      result.executionReplayed && !result.publicCawDeploymentVerified);
    outcomes.push(result);
  }
  check(outcomes.length===2);
  console.log(JSON.stringify(outcomes,null,2));
}

try{
  check(root && dir && !extra.length);
  if(mode==='acquire')await acquire();
  else if(mode==='verify')await verify();
  else throw Error();
}catch{
  console.error('INCOMPLETE. Use sample.mjs acquire|verify TRUSTED_ROOT DIRECTORY. Check archive coverage and dependencies.');
  process.exitCode=1;
}
