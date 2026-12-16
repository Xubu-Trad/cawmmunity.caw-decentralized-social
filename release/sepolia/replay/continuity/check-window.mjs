// The caller supplies only local, public data. Check the input reader in
// isolation so malformed or incomplete cases cannot reach the engines.
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {requireObserver} from '../portable-inputs/measure.mjs';
import {readWindow} from './window.mjs';

const [observer,dir,...args]=process.argv.slice(2);
assert.ok(observer && dir && !args.length,'Expected pinned observer and compact inputs');
const source=requireObserver(resolve(observer));
const known=JSON.parse(readFileSync(join(source,'result.json'))).blocks.slice(-4);
const {parent}=await import(pathToFileURL(join(source,'inputs.mjs')).href);
const scratch=mkdtempSync(join(tmpdir(),'caw-window-check-'));
try{
  const valid=readWindow(resolve(dir),parent,known);
  const attempt=()=>readWindow(scratch,parent,known);
  const header=join(scratch,'header.json');
  copyFileSync(join(resolve(dir),'header.json'),header);
  let n=0;
  for(const {block} of [...known].reverse()){
    const file=block+'.ssz';
    assert.throws(attempt,err=>err.code==='ENOENT' && err.path===join(scratch,file));
    copyFileSync(join(resolve(dir),file),join(scratch,file));
    n++;
  }
  assert.deepEqual(attempt(),valid);
  for(const {block} of known){
    const file=join(scratch,block+'.ssz');
    const raw=readFileSync(file);
    raw[raw.length-1]^=1;
    writeFileSync(file,raw);
    assert.throws(attempt,{name:'AssertionError',message:new RegExp('witness '+block)});
    raw[raw.length-1]^=1;
    writeFileSync(file,raw);
    n++;
  }
  writeFileSync(header,JSON.stringify(valid[2].header));
  assert.throws(attempt);
  n++;
  const end=valid[3].header;
  writeFileSync(header,JSON.stringify({...end,stateRoot:end.parentHash}));
  assert.throws(attempt);
  n++;
  assert.equal(n,10);
  console.log(JSON.stringify({scope:'compact input selection',accepted:1,refused:n,executionTest:false}));
}finally{rmSync(scratch,{recursive:true,force:true})}
