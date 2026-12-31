// Optional read-only check after common-prepare. Never receive an archive,
// address or participant identifier. Never issue a reusable success token.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync,fstatSync} from 'node:fs';
import {decode} from '../../independent/anchor.mjs';
import {stamp,clock,encode} from './collect.mjs';
import {preparePolicy,retainedFile} from './common-prepare.mjs';
import {isolate,only,strict} from './common-private.mjs';
import {checkStart} from './direct-finality.mjs';

const inputs=['source.json','reference.json','prior.json','controls.json','policy.json'];
const outside=[[0,1024],[3,65],[4,512],[5,1048576],[6,1048576]];
function read(){
  isolate();
  only(inputs);
  const files=inputs.map(strict);
  const seen=new Set();
  for(const [fd] of outside){
    const info=readFileSync('/proc/self/fdinfo/'+fd,'utf8');
    const flags=info.match(/^flags:\s+([0-7]+)$/m);
    assert(flags&&(parseInt(flags[1],8)&3)===0,'read-only records required');
    const {dev,ino}=fstatSync(fd,{bigint:true});
    const key=dev+'/'+ino;
    assert(!seen.has(key));seen.add(key);
  }
  return {files,held:outside.map(([fd,cap])=>retainedFile(fd,cap))};
}
const packet=bytes=>{
  const value=decode(bytes);
  assert(encode(value).equals(bytes));
  return value;
};

export function checkLocalStart(){
  process.umask(0o077);
  const {files,held}=read();
  const start=clock();
  const policy=preparePolicy(files.slice(0,4),held.slice(0,3),start);
  assert(policy.equals(files[4]));
  const [first,second]=held.slice(3).map(packet);
  const note=decode(held[2]),error=15;
  assert(note.observedAt+2*error<Math.min(first.began,second.began),'observation order');
  const result=checkStart({mode:'current',policy:decode(policy),older:decode(files[2]),
    reference:decode(files[1]),mark:start,first,second});
  const again=read();
  assert(again.files.every((x,i)=>files[i].equals(x))&&again.held.every((x,i)=>held[i].equals(x)));
  const end=clock();
  assert(end>=result.checkedAt&&end<result.expiresExclusive&&end+error<stamp(note.slot)+1800);
  isolate();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===2);
    checkLocalStart();
    console.log('Earlier committee matches the observed checkpoint. Origin and custody remain unconfirmed.');
  }catch{
    console.error('INCOMPLETE. No checkpoint confirmed. Keep the records private.');
    process.exitCode=2;
  }
}
