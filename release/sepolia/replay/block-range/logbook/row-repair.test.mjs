import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempDisposableSync,mkdirSync,realpathSync,readdirSync,readFileSync} from 'node:fs';
import {rebuild,openParts,one,names,bytes,encode,put} from './range-reader.mjs';
import {reversed} from './photo-setup.mjs';
import {photoExample} from './photo-example.mjs';
import {run} from './row-repair.mjs';

const {held,settings,round,reference}=photoExample();
function setup(work,flip){
  let seq=0;
  const folder=()=>{const p=join(work,'part-'+(++seq));mkdirSync(p,{mode:0o700});return p};
  const write=raw=>{const p=join(work,'outside-'+(++seq));put(p,raw);return p};
  const hash=raw=>write(Buffer.from(bytes(raw)+'\n'));
  const original=flip?reversed(held):held;
  const expected=rebuild(original,settings,round,reference);
  const receipt=encode(expected.receipt);
  const full=folder(),archive=folder(),reserve=folder(),missing=folder(),changed=folder();
  const head=[write(receipt),hash(receipt)];
  const inventory=join(work,'index-'+(++seq));
  for(const [i,label] of names.entries()){
    put(join(full,label),original[i]);
    const rows=held[i].toString().trimEnd().split('\n');
    const left=rows.filter((_,j)=>j%2===0),right=rows.filter((_,j)=>j%2!==0);
    put(join(archive,label),Buffer.from(left.join('\n')+'\n'));
    if(!right.length)continue;
    const other=right.map((s,id)=>encode({jsonrpc:'2.0',id,result:JSON.parse(s)})).reverse();
    put(join(reserve,label),Buffer.concat(other));
    if(i!==2)put(join(missing,label),Buffer.concat(other));
    put(join(changed,label),Buffer.concat(i===2?[encode({foreign:true}),...other.slice(1)]:other));
  }
  const plan=['keep',...head,full,inventory];
  assert.equal(run(plan).files,5);
  assert.throws(()=>run(plan));
  const keep=[...head,inventory,hash(one(inventory,1<<20))];
  const pair=[...keep,archive,reserve];
  const report=run(['check',...pair]);
  assert.equal(report.written,0);assert.equal(report.expected,38);assert(report.complete);
  for(const bad of [missing,changed]){
    const folderOut=folder();
    const refused=run(['restore',...keep,archive,bad,folderOut]);
    assert(!refused.complete&&refused.written===0);
    assert(refused.missing>0);assert.equal(refused.unmatched,bad===changed?1:0);
    assert.deepEqual(readdirSync(folderOut),[]);
  }
  assert.throws(()=>run(['check',...keep,archive,archive]));
  assert.throws(()=>run(['check',...keep.with(3,head[1]),archive,reserve]));
  assert.throws(()=>run(['check',...keep.with(0,keep[2]),archive,reserve]));
  assert.throws(()=>run(['check',...pair,'name']));
  assert.throws(()=>run(['restore',...pair,archive]));
  assert.throws(()=>run(['restore',...pair,full]));
  for(let i=0;i<names.length;i++){
    // Model each incomplete point, including a torn last write. No resume
    // overwrites previously preserved partial evidence.
    const interrupted=folder();
    for(let j=0;j<=i;j++)put(join(interrupted,names[j]),j===i?original[j].subarray(0,3):original[j]);
    assert.throws(()=>run(['restore',...pair,interrupted]));
    assert.equal(one(join(interrupted,names[i]),100).length,3);
    assert.equal(readdirSync(interrupted).length,i+1);
  }
  const destination=folder(),response=run(['restore',...pair,destination]);
  assert(response.complete&&response.written===5&&!response.semanticReplay);
  assert.throws(()=>run(['restore',...pair,destination]));
  const files=openParts(destination);
  assert.deepEqual(files,original);
  assert.deepEqual(openParts(full),original);
  const actual=rebuild(files,settings,round,reference);
  assert.deepEqual(actual.receipt,expected.receipt);
  assert.deepEqual(actual.book,expected.book);
  for(const spelling of ['mist','fern'])assert.deepEqual(actual.byName(spelling),expected.byName(spelling));
  assert(readFileSync(head[0]).equals(receipt));
  return actual.book;
}

test('private CLI handles two original encodings and refuses each interrupted destination',()=>{
  const work=mkdtempDisposableSync(join(realpathSync(tmpdir()),'ordinary-repair-'));
  try{
    const pair=['first','second'].map((n,i)=>{
      const dst=join(work.path,n);mkdirSync(dst,{mode:0o700});return setup(dst,i===1);
    });
    assert.deepEqual(pair[0],pair[1]);
  }finally{work.remove()}
});
