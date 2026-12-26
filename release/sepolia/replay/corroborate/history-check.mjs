// Before the long rehearsal distinguish two real archives which differ in
// one out of 35 files. This check has no bearing on trust or finality.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';

const listed='9fa0cae359f3f066b277e2db4e0d7fb14799049a9458a4272eb1eb7745f9be05';
const onboarding='bfec9c879bc96098674faa572e4bf340090c25fd2efd719423aa61aa55766142';
const sha=b=>createHash('sha256').update(b).digest('hex');
export function manifest(){
  const raw=snapshot(fileURLToPath(new URL('../checkpoint-cases/periods.sha256',import.meta.url)),4096);
  assert.equal(sha(raw),listed,'check the reviewed manifest and line endings');
  const rows=raw.toString('utf8').trimEnd().split('\n');
  assert.equal(rows.length,35);
  return rows.map((line,i)=>{
    const [pin,name]=line.split('  ');
    assert.equal(name,(i===34?'base':1102+i*10)+'.json');
    assert.match(pin,/^[a-f0-9]{64}$/);
    return [name,pin];
  });
}
export function comparePeriods(digestOf){
  const missing=[],changed=[];
  let matches=0;
  for(const [name,pin] of manifest()){
    const value=digestOf(name);
    if(value===pin)matches++;
    else if(value===null)missing.push(name);
    else changed.push({name,observed:name==='1432.json'&&value===onboarding?
      'EARLIER_ONBOARDING_FILE':'OTHER_BYTES'});
  }
  return {scope:'CHECKPOINT_CASES_INPUTS_ONLY',matches,missingOrUnreadable:missing,changed,
    byteMatch:matches===35,initialTrustEstablished:false,independentCustody:false,release:false};
}
export function inventory(dir){
  assert(typeof dir==='string'&&dir&&lstatSync(dir).isDirectory()&&realpathSync(dir)===resolve(dir));
  return comparePeriods(name=>{
    try{return sha(snapshot(join(dir,name),2<<20))}
    catch{return null}
  });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,3);
    const r=inventory(process.argv[2]);
    if(r.byteMatch)console.log(JSON.stringify(r));
    else{
      console.error(JSON.stringify(r));
      console.error('INCOMPLETE. Check the checkpoint-cases inventory. Keep the earlier onboarding copy unchanged.');
      process.exitCode=2;
    }
  }catch{
    console.error('INCOMPLETE. Check the reviewed manifest and supply the real period directory.');
    process.exitCode=2;
  }
}
