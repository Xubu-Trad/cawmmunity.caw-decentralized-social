// Structural checks only. The service authenticates parcels and signatures.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {closeSync,mkdtempSync,openSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDmStore} from './dm-store.mjs';

const directory=mkdtempSync(join(tmpdir(),'caw-confirm-'));
const path=join(directory,'dm-history.sqlite');
const hash=n=>'0x'+n.toString(16).padStart(64,'0');
const source=hash(11),other=hash(12),code=hash(13),target=hash(14),id=hash(15);
const first='0x'+'11'.repeat(65),second='0x'+'22'.repeat(65);
const packet=JSON.stringify({code}),deliveryCode=value=>JSON.parse(value).code;
const open=deployment=>openDmStore(directory,deployment,deliveryCode);
let store;
try{
  // Start with a prior v3 archive, no outstanding invitation, no receipt table.
  closeSync(openSync(path,'wx',0o600));
  const old=new DatabaseSync(path);
  try{
    old.exec(`CREATE TABLE inheritances (
      deployment TEXT NOT NULL,target TEXT NOT NULL,packet TEXT NOT NULL,
      PRIMARY KEY(deployment,target)
    ) STRICT`);
    old.prepare('INSERT INTO inheritances VALUES (?,?,?)').run(source,target,packet);
  }finally{old.close();}

  store=open(source);
  assert.equal(store.findInvitation(code),undefined);
  assert.equal(store.findInheritance(target),packet);
  assert.deepEqual({...store.receipt(code)},{target,packet,id:null,signature:null});
  assert.equal(store.receipt(hash(20)),undefined);
  assert.throws(()=>store.receipt('bad'));
  assert.throws(()=>store.confirm(hash(20),id,first));
  assert.throws(()=>store.confirm(code,'bad',first));
  assert.throws(()=>store.confirm(code,id,'invalid'));
  assert.equal(store.receipt(code).signature,null);

  assert.equal(store.confirm(code,id,first),first);
  assert.equal(store.confirm(code,id,first),first);
  assert.equal(store.confirm(code,id,second),first);
  assert.throws(()=>store.confirm(code,hash(21),second));
  store.deliver(target,packet);
  assert.throws(()=>store.deliver(hash(16),packet),/Conflicting/);
  assert.equal(store.findInheritance(hash(16)),undefined);
  store.close();

  store=open(other);
  assert.equal(store.receipt(code),undefined);
  store.deliver(target,packet);
  assert.equal(store.receipt(code).signature,null);
  assert.equal(store.confirm(code,id,second),second);
  store.close();
  store=open(source);
  assert.deepEqual({...store.receipt(code)},{target,packet,id,signature:first});
  assert.equal(store.findInheritance(target),packet);
  console.log('PASS receipt storage, v3 upgrade, pending lookup, immutable retries, rollback, deployment isolation and restart.');
}finally{
  store?.close();
  rmSync(directory,{recursive:true,force:true});
}
