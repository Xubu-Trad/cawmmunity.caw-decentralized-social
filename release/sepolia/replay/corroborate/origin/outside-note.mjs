// Private, offline observation log. No URLs, keys, signer or archive request.
// Retain all revisions independently, especially the pre-cutoff prefix.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {dirname,isAbsolute} from 'node:path';
import {lstatSync,realpathSync,openSync,closeSync,fsyncSync,constants} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {open,clock,store,digest,beacon} from './collect.mjs';
import {fingerprint,bytes,stamp} from './parent-line.mjs';
import {issue,receive,reopen} from './outside-ledger.mjs';

const limit=65536;
function write(path,book,at){
  const raw=bytes(book),dir=dirname(path),stat=lstatSync(dir);
  assert(isAbsolute(path)&&realpathSync(dir)===dir&&stat.isDirectory()&&
    stat.uid===process.getuid()&&(stat.mode&0o077)===0&&raw.length<=limit,'private directory');
  const fd=openSync(dir,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  let pin;
  try{pin=store(path,raw);fsyncSync(fd)}finally{closeSync(fd)}
  assert.equal(pin,fingerprint(raw));
  assert.deepEqual(open(path,pin,limit),book,'receipt changed');
  const end=clock();
  const rows=reopen(book,end).all;
  assert(at<=end&&end-at<=book.entry.error&&
    (!rows.length||end+book.entry.error<stamp(rows.at(-1).slot)+1800),'late receipt');
  return {scope:'PRIVATE_OUTSIDE_RECORD_ONLY',sha256:pin,rows:rows.length,
    recorded:at,identityVerified:false,initialTrustEstablished:false,independentCustody:false,
    signingEnabled:false,publicTransactions:false,release:false};
}
export function note([step,...args]){
  process.umask(0o077);
  assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal),
    'isolated Linux machine');
  const path=args.pop();
  if(step==='begin'){
    const [method,error,origin,channel,...controls]=args;
    assert(/^[1-9][0-9]?$/.test(error),'UTC error');
    const at=clock();
    return write(path,issue(method,controls,origin,channel,at,Number(error)),at);
  }
  const [file,pin,raw,hash,statement,slot,root,state]=args;
  assert(step==='keep'&&args.length===8&&isAbsolute(file)&&isAbsolute(raw)&&
    new Set([file,raw,path]).size===3&&[pin,hash,statement].every(digest)&&
    new Set([pin,hash,statement]).size===3&&/^[1-9][0-9]{6,8}$/.test(slot)&&
    beacon(root)&&beacon(state),'previous record and separate complete readback');
  const before=open(file,pin,limit);
  assert.equal(fingerprint(bytes(before)),pin,'previous record encoding');
  const header=open(raw,hash,4096),at=clock();
  return write(path,receive(before,header,statement,{slot:Number(slot),root,state},at),at);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(note(process.argv.slice(2)),null,2))}
  catch{
    console.error('INCOMPLETE. Keep the original readback and disagreement. Check route, UTC, pins and previous record.');
    process.exitCode=2;
  }
}
