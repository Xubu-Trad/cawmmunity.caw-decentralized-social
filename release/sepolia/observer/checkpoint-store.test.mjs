import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {initialize,openStore} from './checkpoint-store.mjs';

const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const sample=load('rotation.json'), later=load('resumed-tip.json');
const root='0xdcc7abecc2a482371f05eb48370994a85ef8d8053f1789e6bbd676d2d7554b81';
const anchor={slot:11780096,child:12323565,at:sample.now,
  bootstrap:sample.bootstrap,witnesses:sample.witnesses};
const fresh={...later,transitions:[]};
function fixture(t) {
  const folder=mkdtempSync(join(tmpdir(),'caw-store-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const path=join(folder,'chain.db');
  initialize(path,root,anchor);
  return path;
}
function edit(path,sql) {
  const db=new DatabaseSync(path);
  try { db.exec(sql); } finally { db.close(); }
}
test('resume advances from captured rotation without downloading committee history',t=>{
  const path=fixture(t);
  const first=openStore(path,root,sample.now);
  assert.equal(first.period,1438);
  assert.equal(first.accept(sample,sample.now).rotations,1);
  first.close();
  const restored=openStore(path,root,later.at);
  assert.equal(restored.period,1439);
  assert.equal(restored.tip.finalizedSlot,11788639);
  assert.equal(restored.accept(fresh,later.at).generation,2);
  restored.close();
  const again=openStore(path,root,later.at);
  assert.equal(again.tip.finalizedSlot,11788768);
  assert.equal(again.accept(fresh,later.at).status,'unchanged');
  assert.equal(again.generation,2);
  assert.throws(()=>again.accept({...sample,transitions:[]},later.at),/Rollback/);
  assert.throws(()=>again.accept(fresh,later.at-1),/clock/i);
  again.close();
});
test('no accidental creation, replacement, or changed trust root',t=>{
  const path=fixture(t);
  assert.throws(()=>openStore(path+'.missing',root,sample.now),/ENOENT/);
  assert.throws(()=>initialize(path,root,anchor),/EEXIST/);
  assert.throws(()=>openStore(path,'0x'+'11'.repeat(32),sample.now));
  assert.throws(()=>openStore(path,root,sample.now-1));
});
test('partial write is rolled back and stale reader cannot overwrite',t=>{
  const path=fixture(t);
  const first=openStore(path,root,sample.now), other=openStore(path,root,sample.now);
  edit(path,"CREATE TRIGGER fail BEFORE INSERT ON evidence WHEN NEW.id=0 BEGIN SELECT RAISE(ABORT,'interrupted'); END");
  assert.throws(()=>first.accept(sample,sample.now),/interrupted/);
  assert.equal(first.period,1438);
  edit(path,'DROP TRIGGER fail');
  assert.equal(first.accept(sample,sample.now).generation,1);
  assert.throws(()=>other.accept(sample,sample.now),/Concurrent writer/);
  first.close(); other.close();
  edit(path,"UPDATE evidence SET body='{}' WHERE id=1438");
  assert.throws(()=>openStore(path,root,sample.now),/Damaged/);
});
test('abrupt process exit during an uncommitted SQLite write keeps last signed tip',t=>{
  const path=fixture(t);
  const store=openStore(path,root,sample.now);
  store.accept(sample,sample.now);
  store.close();
  const result=spawnSync(process.execPath,['--input-type=module','-e',`
    import {DatabaseSync} from 'node:sqlite';
    const db=new DatabaseSync(process.argv[1]);
    db.exec("BEGIN IMMEDIATE; DELETE FROM evidence; UPDATE state SET generation=999");
    process.exit(42);
  `,path]);
  assert.equal(result.status,42);
  const restored=openStore(path,root,later.at);
  assert.equal(restored.tip.finalizedSlot,11788639);
  assert.equal(restored.generation,1);
  restored.close();
  edit(path,'DELETE FROM evidence WHERE id=0');
  assert.throws(()=>openStore(path,root,later.at),/Damaged/);
});

test('two rotations, restart, live update, second restart',t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-resume-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'resume.db');
  const original='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
  const p=load('previous-period.json'), advanced=load('advanced-tip.json');
  initialize(path,original,{slot:11771904,child:12315964,at:p.now,bootstrap:p.bootstrap,witnesses:p.witnesses});
  const first=openStore(path,original,later.at);
  const result=first.accept({...later,transitions:[p.transition,...sample.transitions]},later.at);
  assert.equal(result.rotations,2);
  assert.equal(result.executionBlock,12331729);
  first.close();
  const next=openStore(path,original,advanced.at);
  assert.equal(next.tip.finalizedBeaconRoot,result.finalizedBeaconRoot);
  assert.equal(next.accept({...advanced,transitions:[]},advanced.at).rotations,0);
  next.close();
  const end=openStore(path,original,advanced.at);
  assert.equal(end.period,1439);
  assert.equal(end.generation,2);
  assert.equal(end.tip.finalizedSlot,11788800);
  assert.equal(end.tip.executionBlock,12331761);
  assert.equal(end.tip.finalizedBeaconRoot,'0xb1d52471e3e0ce15c6724c90c60d917f72a288a60bf49ea9f0125c8016de2416');
  end.close();
});
