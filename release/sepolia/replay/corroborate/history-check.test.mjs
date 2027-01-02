import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,writeFileSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {comparePeriods,manifest,inventory} from './history-check.mjs';

const pins=new Map(manifest());
test('check all 35 files before the full example without granting trust',()=>{
  const checked=[];
  const report=comparePeriods(f=>{checked.push(f);return pins.get(f)});
  assert.deepEqual(checked,[...pins.keys()]);
  assert.equal(report.matches,35);
  assert.equal(report.byteMatch,true);
  for(const k of ['initialTrustEstablished','independentCustody','release'])assert.equal(report[k],false);
});
test('distinguish the earlier seven-update file from missing or changed data',()=>{
  const earlier='bfec9c879bc96098674faa572e4bf340090c25fd2efd719423aa61aa55766142';
  const both=comparePeriods(f=>f==='1432.json'?earlier:pins.get(f));
  assert.equal(both.matches,34);
  assert.equal(both.byteMatch,false);
  assert.deepEqual(both.changed,[{name:'1432.json',observed:'EARLIER_ONBOARDING_FILE'}]);
  const other=comparePeriods(f=>f==='1102.json'?null:f==='base.json'?earlier:pins.get(f));
  assert.deepEqual(other.missingOrUnreadable,['1102.json']);
  assert.deepEqual(other.changed,[{name:'base.json',observed:'OTHER_BYTES'}]);
  assert.equal(other.byteMatch,false);
});
test('refuse a symlink, oversized copy or missing input without printing operator paths',()=>{
  const d=mkdtempDisposableSync(join(tmpdir(),'period-inventory-'));
  try{
    writeFileSync(join(d.path,'base.json'),'other');
    symlinkSync('base.json',join(d.path,'1102.json'));
    writeFileSync(join(d.path,'1112.json'),Buffer.alloc((2<<20)+1));
    const report=inventory(d.path);
    assert.equal(report.matches,0);
    assert.equal(report.missingOrUnreadable.length,34);
    assert.equal(report.changed[0].name,'base.json');
    assert.equal(JSON.stringify(report).includes(d.path),false);
  }finally{d.remove()}
});
