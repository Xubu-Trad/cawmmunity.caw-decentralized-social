import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempDisposableSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {store,encode,stamp,open} from './collect.mjs';
import {file,point,record,origin,short} from './operator-fixture.mjs';
import {initial} from './advance-first.mjs';
import {restart} from './advance-restart.mjs';

const outside=[
  file('origins.json'),'eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648',
  file('renewal/origin.json'),'be3e989de88dded8d61811916c5c214ab8a85073571f01061d1287921856558d',
  file('header-source.json'),'bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053',
  file('renewal/header.json'),'38098ba0ea7ceaaa2326ad89fb206c23871955bc10e184312ec0739d791cdd5f',
  file('renewal/short.json'),'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b'];

test('first recovery pin originates in two pre-recorded samples, then survives a fresh reader',async t=>{
  const w=mkdtempDisposableSync(join(tmpdir(),'caw-test-first-'));
  t.after(()=>w.remove());
  const file=name=>join(w.path,name);
  const second=structuredClone(record);
  second.at++;second.began++;
  const write=(n,v)=>[file(n),store(file(n),encode(v))];
  const a=write('left',record),b=write('right',second);
  const inputs=['1',...a,...b],path=file('hold');
  // Rewind only the test process to the original Sepolia capture.
  t.mock.timers.enable({apis:['Date'],now:(origin.began-3)*1000});
  await assert.rejects(initial(['prepare','1',...a,...a,path]));
  await assert.rejects(initial(['prepare','2',...a,...b,path]));
  const first=await initial(['prepare',...inputs,path]);
  assert.equal(first.initialTrustEstablished,false);
  assert.equal(first.slot,point.slot);
  assert.equal(first.root,point.root);
  const data=[...inputs,path,first.pin,...outside];
  t.mock.timers.setTime((short.at+5)*1000);
  const retain=file('private');
  await assert.rejects(initial(['current','1',...b,...a,...data.slice(5),retain]));
  await assert.rejects(initial(['current','2',...data.slice(1),retain]));
  const altered=open(path,first.pin);
  altered.at=origin.began-2;
  await assert.rejects(initial(['current',...inputs,...write('late',altered),...outside,retain]),
    /must precede/);
  assert(!existsSync(retain));
  const receipt=await initial(['current',...data,retain]);
  assert.equal(receipt.height,12379341);
  assert.equal(receipt.independentCustody,false);
  assert.equal(receipt.previous,first.pin);
  const replay=[retain,receipt.retained,receipt.previous,receipt.nextReference,
    String(receipt.received),'1'];
  const reopened=restart(['current',...replay,file('reopened')]);
  assert.equal(reopened.reference,receipt.nextReference);
  assert.equal(reopened.proof,receipt.nextProof);
  assert.equal(reopened.finalized,11839680);
  t.mock.timers.setTime((stamp(point.slot)+3600)*1000);
  await assert.rejects(initial(['current',...data,file('too-old')]));
  assert(!existsSync(file('too-old')));
  assert.equal((await initial(['historical',...data])).scope,'HISTORICAL_NO_OUTPUT');
  await assert.rejects(initial(['historical',...data,retain]));
});
