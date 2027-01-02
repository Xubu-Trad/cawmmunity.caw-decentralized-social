// Record the local receipt time when material arrives. The later comparison
// must still reopen and verify all three packets. No clock argument or fetch.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {dirname,isAbsolute} from 'node:path';
import {lstatSync,realpathSync,openSync,closeSync,fsyncSync,constants} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {open,clock,store,digest,beacon} from './collect.mjs';
import {fingerprint,bytes,stamp} from './parent-line.mjs';
import {retain,advance} from './standing-source.mjs';

const limit=1048576;
function write(path,book,at,error,expiry){
  const raw=bytes(book),dir=dirname(path),stat=lstatSync(dir);
  assert(isAbsolute(path)&&!path.split('/').some(x=>x==='.'||x==='..')&&realpathSync(dir)===dir&&stat.isDirectory()&&
    stat.uid===process.getuid()&&(stat.mode&0o077)===0&&raw.length<=limit,'private directory');
  const fd=openSync(dir,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  let pin;
  try{pin=store(path,raw);fsyncSync(fd)}finally{closeSync(fd)}
  assert.equal(pin,fingerprint(raw));
  assert.deepEqual(open(path,pin,limit),book,'receipt changed');
  const end=clock();
  assert(at<=end&&end-at<=error&&end<expiry,'late receipt');
  return {scope:'UNCHECKED_PRIVATE_INPUT',sha256:pin,received:at,
    readersAgree:false,initialTrustEstablished:false,release:false};
}
export function note([step,...args]){
  process.umask(0o077);
  assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal),
    'isolated Linux machine');
  const path=args.pop(),paths=new Set([path]),pins=new Set();
  const take=(max=limit)=>{
    const file=args.shift(),pin=args.shift();
    assert(isAbsolute(file)&&!paths.has(file)&&digest(pin)&&!pins.has(pin),'distinct inputs');
    paths.add(file);pins.add(pin);
    const v=open(file,pin,max);
    assert.equal(fingerprint(bytes(v)),pin,'exact canonical receipt');
    return v;
  };
  if(step==='begin'){
    const peer=take(1024),prior=take();
    const [uncertainty,s,root,state]=args;
    assert(args.length===4&&/^[1-9][0-9]?$/.test(uncertainty)&&
      /^[1-9][0-9]{6,8}$/.test(s)&&beacon(root)&&beacon(state),'external readback');
    const at=clock(),error=Number(uncertainty);
    const packet=retain(peer,prior,{slot:Number(s),root,state},at,error);
    return write(path,packet,at,error,Math.min(stamp(peer.slot)+3600,stamp(peer.finalized)+1800)-error);
  }
  assert(step==='before'||step==='after','receipt stage');
  const origin=take(),previous=step==='before'?null:take(),book=take(65536),proof=take();
  const history=previous?{left:take(524288),right:take(524288)}:null;
  assert(!args.length,'trailing inputs');
  const at=clock(),packet=advance(origin,previous,book,proof,at,history);
  const slot=Number(proof.frame.tip.data.finalized_header.beacon.slot);
  return write(path,packet,at,origin.error,Math.min(stamp(origin.peer.slot)+86400,stamp(slot)+1800)-origin.error);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(note(process.argv.slice(2)),null,2))}
  catch{
    console.error('INCOMPLETE. Preserve the original inputs and any partial receipt. Do not backdate or overwrite.');
    process.exitCode=2;
  }
}
