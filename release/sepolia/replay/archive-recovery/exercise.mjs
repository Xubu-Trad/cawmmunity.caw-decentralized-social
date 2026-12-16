// Offline retention exercise for the exact boundary reported on #96.
// Only write under a fresh output tree. Leave prior inputs unchanged.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {plan} from '../portable-inputs/plan.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {directory,persist,rebuild} from './rebuild.mjs';
import {supply} from './sibling.mjs';
import {child,separate} from './recover.mjs';
import {identify,sha,limits,json} from './references.mjs';
import {collect} from './collect.mjs';

const name='sibling-'+child+'.json';
const first='12332195',last='12333044';

function prior(dir,block){
  const entries=readdirSync(join(dir,block));
  const allowed=/^(?:(?:header|chain|parent|payload)|proof-\d+-\d+|(?:code|sibling)-0x[0-9a-f]{64})\.json$/;
  assert(entries.length<=750 && entries.every(key=>allowed.test(key)));
  return Object.fromEntries(entries.sort().map(key=>[key,sha(snapshot(join(dir,block,key)))]));
}

export async function exercise(source,target,earlier){
  [source,target]=separate(source,target,...(earlier?[earlier]:[]));
  if(earlier)directory(resolve(earlier));
  directory(source);
  assert(!existsSync(target));
  mkdirSync(target,{mode:0o700});
  const bodies=join(source,'blocks'),raw=join(source,'witness');
  const work=join(target,'reconstructed');
  const {report}=identify(bodies);
  assert.equal(report.status,'REFERENCES_ONLY');
  const out={references:report,observation:'local historical rehearsal',usedAlternateInputs:!!earlier,
    deliberatelyRetainedProofs:39,network:false,...limits};
  // Derive the exact request order, including any storage pagination.
  const local=join(target,'first-39');
  mkdirSync(local);
  for(const t of blocks){
    const folder=join(local,String(t.number));
    mkdirSync(folder);
    for(const base of ['header','chain','payload','parent']){
      const f=base+'.json';
      persist(join(folder,f),snapshot(join(bodies,String(t.number),f)));
    }
  }
  const initial=await plan(12332195,join(local,first));
  assert.equal(initial.stage,'parent and proof paths');
  const wanted=initial.requests.slice(0,39);
  assert.equal(wanted.length,39);
  assert.equal(wanted[0].name,'proof-0-0.json');
  if(earlier){
    for(const record of wanted){
      const bytes=snapshot(join(earlier,record.name));
      persist(join(local,first,record.name),bytes);
    }
    // Stop before the first new proof. Validate even the retained files.
    const partial=await rebuild(local,raw,localOutput(target),0);
    assert.equal(partial.firstUnavailable.kind,'interruption');
    assert.equal(partial.blocks[0].retained,43);
    assert.equal(partial.blocks[0].created,0);
  }else{
    const partial=await rebuild(local,raw,work,43);
    assert.equal(partial.firstUnavailable.kind,'interruption');
    assert.equal(partial.blocks[0].created,43);
    assert.equal(partial.blocks[0].proofs,39);
  }
  const before=prior(work,first);
  assert.equal(Object.keys(before).filter(k=>k.startsWith('proof-')).length,39);
  const next=await plan(12332195,join(work,first));
  assert.equal(next.requests[0].name,initial.requests[39].name);
  out.nextRequired=next.requests[0].name;
  out.retainedDigest=sha(json(before));
  const partial=await rebuild(bodies,raw,work);
  assert.equal(partial.status,'INCOMPLETE');
  assert.equal(partial.firstUnavailable.commitment,child);
  assert.equal(partial.firstUnavailable.record,last+'/'+name);
  assert.equal(partial.blocks[0].retained,43);
  const kept=[prior(work,first),prior(work,last)];
  assert.deepEqual(kept.map(x=>Object.keys(x).length),[538,640]);
  for(const [k,hash] of Object.entries(before))assert.equal(kept[0][k],hash);
  out.beforeSupplement=partial.firstUnavailable;
  // A valid but unrelated proof must not fill this specific hole.
  const invalid=await supply(12333044,work,'--file',join(work,last,'proof-0-0.json'));
  assert.equal(invalid.status,'INCOMPLETE');
  assert(!existsSync(join(work,last,name)));
  out.unrelatedProofRejected=true;
  const patch=await supply(12333044,work,'--file',join(source,'supplement.json'));
  assert.equal(patch.status,'SUPPLEMENT_VERIFIED');
  assert.equal(patch.requiredChild,child);
  const after=await rebuild(bodies,raw,work,0);
  assert.equal(after.status,'INPUTS_ONLY');
  for(const [i,b] of [first,last].entries()){
    const inventory=prior(work,b);
    if(i===1)delete inventory[name];
    assert.deepEqual(inventory,kept[i]);
  }
  out.unchanged=kept.map(x=>Object.keys(x).length);
  out.blocks=after.blocks;
  out.patched=patch.fileSha256;

  const fault=join(target,'changed');
  mkdirSync(fault);
  mkdirSync(join(fault,first));
  const p='proof-0-0.json';
  const proof=decode(snapshot(join(work,first,p)));
  proof.balance=proof.balance==='0x1'?'0x0':'0x1';
  persist(join(fault,first,p),json(proof));
  const changed=await rebuild(bodies,raw,fault);
  assert.equal(changed.status,'INCOMPLETE');
  assert.equal(changed.firstUnavailable.record,first+'/'+p);
  assert.equal(changed.firstUnavailable.kind,'rejected');
  out.retainedTamper=changed.firstUnavailable;
  // The first-proof collector must never skip validation because a path
  // already exists. Its injected reader must never be reached in this case.
  let calls=0;
  const refused=await collect('first-proof',fault,()=>{calls++;throw Error();});
  assert.equal(calls,0);
  assert.equal(refused.status,'INCOMPLETE');
  assert.equal(refused.firstUnavailable,first+'/proof-0-0');
  out.changedProofNotRefetched=true;
  out.result='INPUT_RECOVERY_ONLY';
  return out;

  function localOutput(base){
    const dir=join(base,'reconstructed');
    mkdirSync(dir);
    mkdirSync(join(dir,first));
    for(const key of readdirSync(join(local,first))){
      assert(/^(?:chain|header|payload|parent|proof-\d+-\d+)\.json$/.test(key));
      persist(join(dir,first,key),snapshot(join(local,first,key)));
    }
    return dir;
  }
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [store,work,earlier,...rest]=process.argv.slice(2);
  assert(store && work && !rest.length);
  try{console.log(JSON.stringify(await exercise(store,work,earlier),null,2));}
  catch(err){
    const line=err.stack?.match(/exercise\.mjs:(\d+):/);
    console.error('INCOMPLETE retention test at',line?line[1]:'precondition');
    process.exitCode=2;
  }
}
