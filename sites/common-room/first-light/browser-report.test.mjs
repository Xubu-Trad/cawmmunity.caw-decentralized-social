import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {browserReports} from './browser-report.mjs';

const one={rows:[{case:1,text:'返信'}]},both={rows:[...one.rows,{case:2,text:'پاسخ'}]};
function example(run){
  const dir=fs.mkdtempDisposableSync(join(tmpdir(),'report-example-'));
  try{
    const read=name=>JSON.parse(fs.readFileSync(join(dir.path,name),'utf8'));
    run(dir.path,read);
  }finally{dir.remove()}
}
const files=dir=>fs.readdirSync(dir).sort();

test('a started run has only a partial report until successful completion',()=>example((dir,read)=>{
  const record=browserReports(dir);
  assert.throws(()=>record.finish({rows:[]}),/No browser/);
  record.update(one);
  assert.deepEqual(files(dir),['browser.partial.json']);
  assert.deepEqual(read('browser.partial.json'),one);
  record.update(both);
  record.finish(both);
  assert.deepEqual(files(dir),['browser.json']);
  assert.deepEqual(read('browser.json'),both);
  assert.throws(()=>record.update(one),/closed/);
}));

test('a partial disk write, sync error or failed replacement leaves the earlier result intact',()=>{
  for(const fault of ['writeFileSync','fsyncSync','renameSync','linkSync'])example((dir,read)=>{
    let breakNow=false;
    const record=browserReports(dir,{...fs,[fault]:(...args)=>{
      if(!breakNow)return fs[fault](...args);
      if(fault==='writeFileSync')fs.writeSync(args[0],args[1].subarray(0,10));
      throw Object.assign(new Error('simulated disk full'),{code:'ENOSPC'});
    }});
    record.update(one);
    breakNow=true;
    assert.throws(()=>fault==='linkSync'?record.finish(both):record.update(both),{code:'ENOSPC'});
    assert.deepEqual(files(dir),['browser.partial.json']);
    assert.deepEqual(read('browser.partial.json'),one);
    breakNow=false;
    record.finish(both);
    assert.deepEqual(read('browser.json'),both);
  });
});

test('a short successful write or wrong readback cannot produce a completed report',()=>{
  for(const fault of ['short','read'])example((dir,read)=>{
    browserReports(dir).update(one);
    const io=fault==='short'?{...fs,writeFileSync:(fd,b)=>fs.writeSync(fd,b.subarray(0,5))}:
      {...fs,readFileSync:()=>Buffer.from('wrong')};
    assert.throws(()=>browserReports(dir,io).finish(both),/readback/);
    assert.deepEqual(files(dir),['browser.partial.json']);
    assert.deepEqual(read('browser.partial.json'),one);
  });
});

test('a completed report cannot be replaced by a different run',()=>example((dir,read)=>{
  browserReports(dir).finish(one);
  assert.throws(()=>browserReports(dir).finish(both),{code:'EEXIST'});
  assert.deepEqual(files(dir),['browser.json']);
  assert.deepEqual(read('browser.json'),one);
}));
