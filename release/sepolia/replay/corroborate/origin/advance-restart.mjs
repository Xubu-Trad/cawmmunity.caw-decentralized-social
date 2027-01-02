// Reopen only the *last* checkpoint recorded separately by this holder.
// The caller must independently retain both pins. A directory supplied
// by an archive cannot tell us which retention was the latest.
import assert from 'node:assert/strict';
import {mkdirSync,openSync,closeSync,fsyncSync,realpathSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fields} from '../../beacon/header.mjs';
import {clock,stamp,encode,hash,digest,open,store} from './collect.mjs';
import {reference} from './holder-window.mjs';
import {direct,second} from './cold-holder.mjs';

const positive=x=>Number.isSafeInteger(x)&&x>0;
function sync(path){
  const fd=openSync(path,'r');
  try{fsyncSync(fd)}finally{closeSync(fd)}
}

export function resume(record,priorPin,endPin,received,error,localTime,live){
  assert(fields(record,'previous at error subsequent packet')&&
    [priorPin,endPin].every(digest)&&priorPin!==endPin&&record.previous===priorPin,
    'wrong predecessor');
  const {subsequent,packet,at}=record;
  reference(subsequent);
  assert(hash(encode(subsequent))===endPin&&fields(packet,'bootstrap early transitions')&&
    hash(encode(packet))===subsequent.checkpoint,'outside reference or checkpoint mismatch');
  const {early}=packet;
  const expires=stamp(subsequent.slot)+86400-error;
  assert(typeof live==='boolean'&&[at,received,error,localTime,early.at].every(positive)&&
    at===received&&record.error===error&&error<=60&&early.at-error>=stamp(subsequent.finalized)&&
    early.at+error<received-error&&received+error<stamp(subsequent.slot)+3600&&
    received<=localTime&&(!live||localTime<expires),'receipt date, ordering or age');
  return {expires,subsequent,packet};
}

export function restart(args){
  const [mode,file,pin,priorPin,endPin,date,margin,destination]=args;
  const live=mode==='current';
  assert((live?args.length===8:mode==='historical'&&args.length===7)&&
    /^[1-9][0-9]{9}$/.test(date)&&/^[1-9][0-9]?$/.test(margin)&&
    [pin,priorPin,endPin].every(digest)&&new Set([pin,priorPin,endPin]).size===3,
    'mode, distinct pins and dates required');
  const started=clock(),record=open(file,pin,1048576);
  const inspect=now=>resume(record,priorPin,endPin,+date,+margin,now,live);
  const {subsequent:s,packet,expires}=inspect(started);
  const {bootstrap,early,transitions}=packet;
  const reading=direct(s,bootstrap,early,transitions);
  assert(reading.root===s.signedRoot&&reading.slot===s.finalized&&reading.hash===s.hash&&
    reading.height===s.height,'changed execution or beacon history');
  second(s,bootstrap,early,transitions,reading,+margin);
  const checkedAt=clock();
  assert(checkedAt>=started,'clock moved back');
  inspect(checkedAt);
  if(live){
    const dir=resolve(destination);
    assert(realpathSync(dirname(dir))===dirname(dir),'choose a real parent');
    mkdirSync(dir,{mode:0o700});
    assert.equal(store(join(dir,'proof.json'),encode(packet)),s.checkpoint);
    assert.equal(store(join(dir,'reference.json'),encode(s)),endPin);
    sync(dir);sync(dirname(dir));
    const end=clock();
    assert(end>=checkedAt,'clock moved back');
    inspect(end);
  }
  return {scope:live?'RESUMED_RELATIVE_TO_SEPARATELY_HELD_PINS':'HISTORICAL_NO_OUTPUT',
    reference:endPin,proof:s.checkpoint,received:+date,error:+margin,expiresExclusive:expires,
    slot:s.slot,finalized:s.finalized,height:s.height,hash:s.hash,
    localClockVerified:false,independentCustody:false,initialTrustEstablished:false,
    signingEnabled:false,archiveRequests:0};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(restart(process.argv.slice(2)),null,2))}
  catch{
    console.error('INCOMPLETE. Require latest independently held digests, valid history and a fresh output directory.');
    process.exitCode=2;
  }
}
