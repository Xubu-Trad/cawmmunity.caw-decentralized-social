// SQLite invariants only. The local EVM exercises approval, proof and decryption.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDmStore} from './dm-store.mjs';

const directory=mkdtempSync(join(tmpdir(),'caw-delivery-'));
const hash=n=>'0x'+n.toString(16).padStart(64,'0');
const source=hash(11),otherDeployment=hash(12),code=hash(13),target=hash(14);
const invitation='{"vault":"0xcafe"}',expires=Math.floor(Date.now()/1000)+900;
const entries=Array.from({length:250},(_,n)=>({id:hash(n),wrapped:'0x'+'ab'.repeat(384)}));
const packet=JSON.stringify({entries}),different=JSON.stringify({entries:entries.slice(1)});
assert(Buffer.byteLength(packet)>16384);
let store;
try{
  store=openDmStore(directory,source);
  assert.throws(()=>store.invite('bad',expires,invitation));
  assert.throws(()=>store.invite(code,0,invitation));
  assert.throws(()=>store.invite(code,expires,packet));
  assert.throws(()=>store.deliver(target,'x'.repeat(400*1024+1)));
  assert.throws(()=>store.deliver(target,'🪶'.repeat(120000)));
  assert.throws(()=>store.deliver('bad',packet));
  assert.throws(()=>store.findInheritance('bad'));

  store.invite(hash(15),1,invitation);
  store.invite(code,expires,invitation);
  assert.equal(store.findInvitation(hash(15)),undefined);
  assert.equal(store.findInvitation(code),invitation);
  store.invite(code,expires,invitation);
  assert.throws(()=>store.invite(code,expires,'{}'),/Conflicting/);
  store.deliver(target,packet);
  store.deliver(target,packet);
  assert.throws(()=>store.deliver(target,different),/Conflicting/);
  assert.equal(store.findInheritance(hash(16)),undefined);
  assert.equal(store.findInheritance(target),packet);
  store.close();
  store=openDmStore(directory,otherDeployment);
  assert.equal(store.findInvitation(code),undefined);
  assert.equal(store.findInheritance(target),undefined);
  store.deliver(target,different);
  store.close();
  store=openDmStore(directory,source);
  assert.equal(store.findInvitation(code),invitation);
  assert.equal(store.findInheritance(target),packet);
  console.log('PASS invitation and delivery storage, 250 envelopes, byte limits, retry, conflict rejection, deployment isolation and restart.');
}finally{
  store?.close();
  rmSync(directory,{recursive:true,force:true});
}
