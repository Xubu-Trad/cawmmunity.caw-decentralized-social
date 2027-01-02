// Optional local preflight only. This has no remote peer, rehearsal role,
// archive access, trust store or signing authority. Never derive either of
// the external notes from this repository or from the local source export.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {fstatSync,readSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {decode} from '../../independent/anchor.mjs';
import {fields} from '../../beacon/header.mjs';
import {clock,encode,stamp} from './collect.mjs';
import {chain,age,uint} from './common-window.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {commitLocal,isolate,strict,only,save} from './common-private.mjs';
import {compareLocal} from './common-source.mjs';

const inputs=['source.json','reference.json','prior.json','controls.json'];
const output='policy.json';
const exact=(bytes,max)=>{
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=max);
  const item=decode(bytes);
  assert(encode(item).equals(bytes),'compact single record required');
  return item;
};

// The earlier receipt must already have been held separately. The recent
// outside note needs only a slot, root and time. Digests of the bootstrap
// and the complete reference are deliberately computed separately.
export function preparePolicy(files,notes,now){
  assert(files.length===4&&notes.length===3&&uint(now));
  const [source,reference,older,groups]=files;
  const [retained,apart,outside]=notes;
  const first=exact(retained,1024),other=exact(outside,512);
  assert(fields(first,'schema chain heldAt prior')&&first.chain===chain&&
    first.schema==='caw/sepolia/retained-boundary/1');
  assert(fields(other,'schema chain observedAt slot root')&&other.chain===chain&&
    other.schema==='caw/sepolia/outside-recent/1');
  const prior=bootstrapPin(exact(older,131072));
  assert.deepEqual(first.prior,prior,'earlier commitment differs');
  const sample=compareLocal(source,reference,apart,now,'current');
  const {recent,referencePin}=sample;
  const error=15;
  assert(other.slot===recent.slot&&other.root===recent.root&&other.observedAt<=now&&
    age(other.slot,other.observedAt,other.observedAt,error)&&now+error<stamp(other.slot)+1800&&uint(first.heldAt)&&
    first.heldAt+error<other.observedAt-error,'separate recent observation required');
  const dependencies=exact(groups,32768);
  // Under this optional path fresh includes both the local node's chain
  // of control and the outside reading. Unknown shared control means stop.
  assert(Array.isArray(dependencies.fresh)&&dependencies.fresh.length>=2);
  const policy=encode({method:'outside',error,heldAt:first.heldAt,prior,recent,referencePin});
  commitLocal([policy,older,reference,groups],now,randomBytes(32).toString('hex'));
  return policy;
}

// Inputs are bounded private regular files already opened read-only by the
// caller. Read by position, so every value can be compared again at exit.
export function retainedFile(fd,cap){
  const stat=()=>fstatSync(fd,{bigint:true});
  const a=stat();
  assert(a.isFile()&&a.nlink===1n&&a.uid===BigInt(process.getuid())&&
    (a.mode&0o077n)===0n&&a.size>0n&&a.size<=BigInt(cap));
  const data=Buffer.alloc(Number(a.size));
  for(let offset=0;offset<data.length;){
    const count=readSync(fd,data,offset,data.length-offset,offset);
    assert(count>0);
    offset+=count;
  }
  const b=stat();
  for(const k of ['dev','ino','size','mtimeNs','ctimeNs','mode','nlink'])assert.equal(a[k],b[k]);
  return data;
}

function readNotes(){
  return [retainedFile(0,1024),retainedFile(3,65),retainedFile(4,512)];
}
function prepare(){
  assert.equal(process.argv.length,2);
  process.umask(0o077);
  isolate();
  only(inputs);
  const notes=readNotes(),files=inputs.map(strict);
  const start=clock(),policy=preparePolicy(files,notes,start);
  const unchanged=()=>{
    isolate();
    const confirm=(bytes,i)=>assert(bytes.equals(files[i]));
    inputs.map(strict).forEach(confirm);
    readNotes().forEach((bytes,i)=>assert(bytes.equals(notes[i])));
    const finish=clock();
    assert(finish>=start&&finish+15<stamp(decode(policy).recent.slot)+1800);
  };
  only(inputs);
  unchanged();
  save(output,policy);
  only([...inputs,output]);
  assert(strict(output).equals(policy));
  unchanged();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    prepare();
    console.log('LOCAL POLICY ONLY. No independent trust or custody claim.');
  }catch{
    console.error('INCOMPLETE. Do not use this directory for a return.');
    process.exitCode=2;
  }
}
