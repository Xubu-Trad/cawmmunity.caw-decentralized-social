// Optional read-only check after common-prepare. Never receive an archive,
// address or participant identifier. Never issue a reusable success token.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync,fstatSync} from 'node:fs';
import {decode} from '../../independent/anchor.mjs';
import {stamp,clock,encode} from './collect.mjs';
import {preparePolicy,retainedFile} from './common-prepare.mjs';
import {isolate,only,strict,reopenLocal} from './common-private.mjs';
import {verifyReturn,chronology} from './common-reader.mjs';
import {sameHistory} from './direct-history.mjs';
import {recoverPrior} from './boundary-restore.mjs';
import {checkStart} from './direct-finality.mjs';

const inputs=['source.json','reference.json','prior.json','controls.json','policy.json'];
const outside=[[0,1024],[3,65],[4,512],[5,1048576],[6,1048576]];
const additional=['receipt.json','publicnode.json','lodestar.json'];
function read(joined,fromPair){
  const names=inputs.filter(n=>!fromPair||n!=='prior.json');
  if(joined)names.push(...additional);
  const descriptors=[...outside];
  if(joined)descriptors.push([7,65]);
  if(fromPair)descriptors.push([8,262144],[9,262144]);
  isolate();
  only(names);
  const files=names.map(strict);
  const seen=new Set();
  for(const [fd] of descriptors){
    const info=readFileSync('/proc/self/fdinfo/'+fd,'utf8');
    const flags=info.match(/^flags:\s+([0-7]+)$/m);
    assert(flags&&(parseInt(flags[1],8)&3)===0,'read-only records required');
    const {dev,ino}=fstatSync(fd,{bigint:true});
    const key=dev+'/'+ino;
    assert(!seen.has(key));seen.add(key);
  }
  const held=descriptors.map(([fd,cap])=>retainedFile(fd,cap));
  if(fromPair)files.splice(2,0,recoverPrior(held[0],held.at(-2),held.at(-1),clock()));
  return {files,held};
}
const packet=bytes=>{
  const value=decode(bytes);
  assert(encode(value).equals(bytes));
  return value;
};

// The separate pin binds the pre-return policy, bootstrap, observation
// and control groups. It is never generated from the returning packets.
function reopen(files,held,start){
  const encoded=held[5];
  assert(encoded.length===65&&encoded[64]===10);
  const saved=reopenLocal([files[4],files[2],files[1],files[3]],files[5],encoded.subarray(0,64).toString('utf8'));
  const mark=saved.receipt.mark;
  assert(mark<=start);
  const one=packet(files[6]),two=packet(files[7]);
  for(const [p,label] of [[one,'publicnode'],[two,'lodestar']]){
    assert(p.schema==='caw/sepolia/window-linked/1');
    chronology(p,label,saved.ref,mark,saved.policy.error,start,'outside');
  }
  return {mark,one,two};
}

function begin(joined,fromPair){
  process.umask(0o077);
  const {files,held}=read(joined,fromPair);
  const start=clock();
  const policy=preparePolicy(files.slice(0,4),held.slice(0,3),start);
  assert(policy.equals(files[4]));
  const [first,second]=held.slice(3,5).map(packet);
  const note=decode(held[2]),error=15;
  assert(note.observedAt+2*error<Math.min(first.began,second.began),'observation order');
  const {mark,one,two}=joined?reopen(files,held,start):{mark:start};
  const context={mode:'current',policy:decode(policy),older:decode(files[2]),
    reference:decode(files[1]),mark};
  const earlier=checkStart({...context,first,second});
  assert(earlier.checkedAt>=start);
  const finish=(checked,expires)=>{
    const again=read(joined,fromPair);
    assert(again.files.every((x,i)=>files[i].equals(x))&&again.held.every((x,i)=>held[i].equals(x)));
    const end=clock();
    assert(end>=checked&&end<expires&&end+error<stamp(note.slot)+1800);
    isolate();
  };
  return {earlier,finish,context,one,two};
}

export function checkLocalStart(fromPair=false){
  const {earlier,finish}=begin(false,fromPair);
  finish(earlier.checkedAt,earlier.expiresExclusive);
}
async function checkLocalReturn(fromPair){
  const {earlier,finish,context,one,two}=begin(true,fromPair);
  const later=await verifyReturn({...context,one,two});
  assert(later.checkedAt>=earlier.checkedAt);
  sameHistory(earlier,later,one,two);
  finish(later.checkedAt,Math.min(earlier.expiresExclusive,later.expiresExclusive));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    const joined=args[0]==='--return';
    if(joined)args.shift();
    const fromPair=args.length===1&&args[0]==='--from-pair';
    assert(args.length===0||fromPair);
    if(joined)await checkLocalReturn(fromPair);else checkLocalStart(fromPair);
    console.log(joined?
      'Earlier checkpoint and later history agree. Origin and custody remain unconfirmed.':
      'Earlier committee matches the observed checkpoint. Origin and custody remain unconfirmed.');
  }catch{
    console.error('INCOMPLETE. No checkpoint confirmed. Keep the records private.');
    process.exitCode=2;
  }
}
