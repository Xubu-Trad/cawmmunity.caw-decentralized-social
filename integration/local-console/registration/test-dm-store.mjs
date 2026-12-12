import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, existsSync, mkdtempSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDmStore } from './dm-store.mjs';

const root=mkdtempSync(join(tmpdir(),'community-caw-dm-'));
const directory=join(root,'private');
const path=join(directory,'dm-history.sqlite');
const hash=n=>'0x'+n.toString(16).padStart(64,'0');
const record={id:hash(1),from:'a123',to:'b234',anchor:hash(789),packet:'{"sealed":"c0ffee"}'};
let store;
try{
  assert.throws(()=>openDmStore('.',hash(1)));
  assert.throws(()=>openDmStore(directory,'other'));
  store=openDmStore(directory,hash(1));
  // Only a signed revision based on the current snapshot can replace it.
  store.backup(hash(8),hash(0),hash(10),'sealed-a');
  assert.throws(()=>store.backup(hash(8),hash(0),hash(11),'stale'));
  store.backup(hash(8),hash(10),hash(11),'sealed-b');
  assert.throws(()=>store.backup(hash(8),hash(10),hash(12),'stale'));
  assert.throws(()=>store.backup(hash(8),hash(11),hash(12),'x'.repeat(36865)));
  assert.equal(store.findBackup(hash(8)).packet,'sealed-b');
  assert.equal(store.findBackup(hash(9)),undefined);
  const first=store.append(record);
  assert(Number.isSafeInteger(first));
  assert.throws(()=>store.append(record),/UNIQUE/);
  const [sent]=store.list(record.from);
  assert.deepEqual(sent,{...record,cursor:first,storedAt:sent.storedAt});
  assert(Number.isSafeInteger(sent.storedAt) && sent.storedAt>0);
  assert.deepEqual(store.list(record.to),[sent]);
  assert.deepEqual(store.list('c345'),[]);
  const target=hash(11),grant='{"wrapped":"c0ffee"}';
  assert.deepEqual(store.get(record.id),record);
  assert.equal(store.get(hash(2)),undefined);
  assert.throws(()=>store.get(''));
  assert.throws(()=>store.grant(hash(2),target,grant),/FOREIGN KEY/);
  assert.throws(()=>store.grant(record.id,'bad',grant));
  for(const packet of [undefined,'','\0','x'.repeat(16385)])
    assert.throws(()=>store.grant(record.id,target,packet));
  store.grant(record.id,target,grant);
  store.grant(record.id,target,'{"wrapped":"different"}');
  assert.equal(store.findGrant(record.id,target),grant);
  assert.equal(store.findGrant(record.id,hash(12)),undefined);
  for(const change of [{id:'bad'},{from:'A'},{from:record.to},{to:''},{to:'z'.repeat(1025)},
    {anchor:null},{packet:7},{packet:''},{packet:'x'.repeat(16385)},{packet:'\0'},{extra:1}])
    assert.throws(()=>store.append({...record,id:hash(2),...change}),/DM record/);
  for(const invalid of [0,-1,1.5,'2',Number.MAX_SAFE_INTEGER+1,null])
    assert.throws(()=>store.list(record.to,invalid));
  assert.throws(()=>store.list(''));
  store.close();
  store=null;

  if(process.platform!=='win32'){
    assert.equal(statSync(directory).mode & 0o777,0o700);
    assert.equal(statSync(path).mode & 0o777,0o600);
    chmodSync(directory,0o750);
    assert.throws(()=>openDmStore(directory,hash(1)),/private/);
    chmodSync(directory,0o700);
    chmodSync(path,0o644);
    assert.throws(()=>openDmStore(directory,hash(1)),/private/);
    chmodSync(path,0o600);
  }
  store=openDmStore(directory,hash(2));
  assert.deepEqual(store.list(record.to),[]);
  store.append({...record,packet:'x'.repeat(16384)});
  assert.equal(store.findGrant(record.id,target),undefined);
  store.close();
  store=openDmStore(directory,hash(1));
  assert.deepEqual(store.list(record.to),[sent]);
  assert.equal(store.findGrant(record.id,target),grant);
  const cursors=[first];
  for(let i=2;i<=107;i++){
    const direction=i%2?{}:{from:record.to,to:record.from};
    cursors.push(store.append({...record,...direction,id:hash(i)}));
  }
  const page1=store.list(record.from);
  const page2=store.list(record.from,page1.at(-1).cursor);
  const page3=store.list(record.from,page2.at(-1).cursor);
  assert.deepEqual([page1.length,page2.length,page3.length],[50,50,7]);
  assert.deepEqual([...page1,...page2,...page3].map(r=>r.cursor),cursors.reverse());
  assert.deepEqual(store.list(record.to,first),[]);

  const raw=new DatabaseSync(path);
  try{raw.prepare('UPDATE messages SET anchor=? WHERE cursor=?').run('bad',first);}
  finally{raw.close();}
  assert.throws(()=>store.list(record.to,first+1),/Invalid encrypted DM record/);
  console.log('PASS durable DM store, immutable per-device grants, deployment and name isolation, duplicate rejection, pagination and malformed rows');
}finally{
  store?.close();
  if(existsSync(path))unlinkSync(path);
  if(existsSync(directory))rmdirSync(directory);
  rmdirSync(root);
}
