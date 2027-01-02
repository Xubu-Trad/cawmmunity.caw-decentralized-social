import assert from 'node:assert/strict';
import {refusedByReader} from '../reader-failure.mjs';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {direct,second,projected,replay,timing,run} from './cold-holder.mjs';
import {hash,encode,stamp,open} from './collect.mjs';
import {selection} from './holder-window.mjs';
const f=p=>fileURLToPath(new URL(p,import.meta.url));
const read=p=>JSON.parse(readFileSync(f(p)));
const pin='0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81';
const file=f('corroboration/other-holder.json'),peer=open(file,pin,1024);
const packet=f('holder-check/short-path.json'),p='a6b5b98830606aa4eb86fc995d55e61da8c2f8b87ccf4b0edacc104a804dd1ae';
const proof=f('holder-check/earlier-store.json'),q='520a5bddcac41b9e5ad4b3bb4da2cff91e4a7abf287302c4992b458115b31621';
const bundle=open(packet,p),row=open(proof,q);
const {bootstrap,early,current,transitions}=bundle,received=1797824934;
const same=(a,b)=>assert.deepEqual(a,b);

test('start directly from a different reader, without a historical committee store',async()=>{
  const record=await run(['historical',file,pin,String(received),'15',packet,p,proof,q]);
  same(record,read('holder-check/direct-historical.json'));
  assert.equal(record.periodFiles,0);
  assert.equal(record.result.slot,11843488);
  assert.equal(record.result.height,12382887);
  assert.equal(record.checkedAt,null);
  assert.equal(record.initialTrustEstablished,false);
  assert.equal(record.independentCustody,false);
  same(bundle,projected(read('peer-cycle/outside.json'),read('corroboration/later.json'),
    read('holder-check/thirteen/checkpoint/witness.json'),[]));
});

test('the same two readers require a real prior transition, including the outgoing proof',()=>{
  const start=read('../reference-continued/step/choice.json');
  const raw=read('../reference-continued/step/checkpoint/witness.json');
  const frame={at:raw.time,tip:raw.tip,execution:raw.execution};
  const js=direct(start,raw.start,frame,raw.steps);
  assert.equal(js.rotations,1);
  assert.equal(js.signatureSlot,11838498);
  second(start,raw.start,frame,raw.steps,js,15);
  for(const bad of [[],[...raw.steps,...raw.steps]]){
    assert.throws(()=>direct(start,raw.start,frame,bad));
    assert.throws(()=>second(start,raw.start,frame,bad,js,15),refusedByReader);
  }
  const altered=structuredClone(raw.steps);
  altered[0].update.data.next_sync_committee_branch[0]='0x'+'11'.repeat(32);
  assert.throws(()=>direct(start,raw.start,frame,altered));
  assert.throws(()=>second(start,raw.start,frame,altered,js,15),refusedByReader);
});

test('neither reader accepts a different retained origin, signature, or execution claim',()=>{
  const js=direct(peer,bootstrap,current,transitions);
  for(const edit of [
    z=>{z.peer.root=z.peer.signedRoot},
    z=>{z.bootstrap.data.current_sync_committee_branch[0]='0x'+'a1'.repeat(32)},
    z=>{z.current.tip.data.sync_aggregate.sync_committee_signature='0x'+'aa'.repeat(96)},
    z=>{z.current.tip.data.finality_branch[0]='0x'+'43'.repeat(32)},
    z=>{z.current.tip.data.finalized_header.execution_branch[0]='0x'+'87'.repeat(32)},
    z=>{z.current.execution.stateRoot='0x'+'99'.repeat(32)}
  ]){
    const z=structuredClone({peer,bootstrap,current});edit(z);
    assert.throws(()=>direct(z.peer,z.bootstrap,z.current,[]));
    assert.throws(()=>second(z.peer,z.bootstrap,z.current,[],js,15),refusedByReader);
  }
});

test('refuse mislabeled independent observations, swapped proofs and a hidden summary',async()=>{
  await assert.rejects(run(['historical',file,pin,String(received),'15',packet,q,proof,p]));
  await assert.rejects(replay(peer,received,15,{...bundle,summary:{}},row,false));
  await assert.rejects(replay(peer,received,15,{...bundle,early:current,current:early},row,false));
  const p2={...peer,hash:'0x'+'bd'.repeat(32)};
  await assert.rejects(replay(p2,received,15,bundle,{...row,holder:hash(encode(p2))},false));
  await assert.rejects(replay(peer,received,15,{...bundle,current:{...current,at:early.at}},row,false));
});

test('no acceptance after expiry, simultaneous samples, late anchor or overlapping clocks',()=>{
  const s=selection(peer,current.execution,row.header,row.at);
  const testAt=(b,t,now)=>timing(peer,t,15,b,row,s,now,true);
  testAt(bundle,received,s.expires-16);
  assert.throws(()=>testAt(bundle,received,s.expires-15));
  assert.throws(()=>testAt(bundle,early.at+30,row.at));
  assert.throws(()=>testAt({...bundle,current:{...current,at:row.at-30}},received,row.at));
  assert.throws(()=>testAt({...bundle,early:{...early,at:stamp(peer.slot)+3585}},received,row.at));
});
