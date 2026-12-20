import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,writeFileSync,symlinkSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {inspect,gather,supply} from './second-source.mjs';
import {combine,reopen} from './stitch.mjs';

const bytes=x=>Buffer.from(JSON.stringify(x));
const hash=b=>createHash('sha256').update(b).digest('hex');
const base=bytes({data:{header:{beacon:{slot:'9032384'}}}});
const root={file:'base.json'};
const item={file:'1432.json'};
const keys={pubkeys:Array(512).fill('0x'+'11'.repeat(48)),aggregate_pubkey:'0x'+'22'.repeat(48)};
const row=(p,k=0,key=false)=>({data:{signature_slot:String(p*8192+k),...(key?{next_sync_committee:keys}:{})}});
const make=(at,count=10)=>Array.from({length:count},(_,i)=>row(at+i));
const ready=(folder,f,data)=>writeFileSync(join(folder,f),data,{flag:'wx'});
const temp=()=>mkdtempDisposableSync(join(tmpdir(),'caw-rotation-tests-'));

test('reports an entirely empty success and a hole inside a successful batch',()=>{
  assert.equal(inspect(bytes([]),item).missing.length,8);
  const check=inspect(bytes([row(1433),row(1435),row(1439)]),item);
  assert.deepEqual(check.missing,[1432,1434,1436,1437,1438]);
  assert.deepEqual(check.available,[1433,1435,1439]);
});
test('rejects a duplicate, reversed order, invalid slot, overflow or wrong period',()=>{
  for(const rows of [[row(1434),row(1434,5)],[row(1435),row(1434)],[row(1431)],[row(1440)],
    [{data:{signature_slot:11730944}}],[{data:{signature_slot:'000111'}}],make(1432,9)]){
    assert.throws(()=>inspect(bytes(rows),item));
  }
  assert.throws(()=>inspect(Buffer.alloc((1<<20)+1),item),/batch size/);
  assert.throws(()=>inspect(Buffer.from('[{"data":{},"data":{}}]'),item));
});
test('secondary bootstrap cannot be replaced or omitted',()=>{
  assert.equal(combine(root,base,null).data,base);
  assert.throws(()=>combine(root,null,base));
  assert.throws(()=>inspect(bytes({data:{header:{beacon:{slot:'9032385'}}}}),root));
});
test('the final batch is eight periods and full records keep their exact bytes',()=>{
  const all=bytes(make(1432,8));
  assert.equal(inspect(all,item).missing.length,0);
  assert.equal(combine(item,all,null).data,all);
});
test('uses only named missing periods, retains a different signature slot',()=>{
  const all=bytes(Array.from({length:8},(_,i)=>row(1432+i,0,true)));
  const file={...item,expected:hash(all)};
  const result=combine(file,bytes([row(1433,1,true),row(1435,0,true)]),all);
  assert.deepEqual(result.substituted,[1432,1434,1436,1437,1438,1439]);
  assert.deepEqual(result.different,[1433]);
  assert.equal(JSON.parse(result.data)[1].data.signature_slot,String(1433*8192+1));
  assert.deepEqual(combine(file,null,all).substituted,[1432,1433,1434,1435,1436,1437,1438,1439]);
});
test('refuses absent, altered or nonmatching evidence even with a usable substitute',()=>{
  const all=bytes(Array.from({length:8},(_,i)=>row(1432+i,0,true)));
  const file={...item,expected:hash(all)};
  assert.throws(()=>combine(file,null,null),/supplement/);
  assert.throws(()=>combine(file,null,Buffer.concat([all,Buffer.from(' ')])),/supplement/);
  assert.throws(()=>combine(file,bytes([row(1429)]),all),/period order/);
  const diff=row(1435,1,true);
  diff.data.next_sync_committee={...keys,aggregate_pubkey:'0x'+'44'.repeat(48)};
  assert.throws(()=>combine(file,bytes([diff]),all),/committee disagreement/);
});
test('explicit outside pin required, no accidental alternate selection',()=>{
  assert.equal(reopen('/var/example'),null);
  for(const x of ['a:dir','0'.repeat(64)+':local','0'.repeat(64)+':/dir/..','']){
    assert.throws(()=>reopen('rotations-v1:'+x),/outside/);
  }
});
test('collection never marks a partial history as verified, and resumes only missing files',async()=>{
  const dir=temp();
  try{
    await assert.rejects(gather(dir.path,false));
    const fn=async({file})=>file==='base.json'?base:file==='1132.json'?null:
      bytes(make(Number(file.slice(0,4)),file==='1432.json'?8:10));
    const r=await gather(dir.path,true,fn,async()=>{});
    assert.equal(r.entries.length,35);
    assert.equal(r.available,328);
    assert.deepEqual(r.missing,Array.from({length:10},(_,i)=>1132+i));
    assert.equal(r.accepted,false);
    const calls=[];
    const resumed=await gather(dir.path,true,async x=>{calls.push(x.file);return bytes(make(1132))},async()=>{});
    assert.deepEqual(calls,['1132.json']);
    assert.equal(resumed.available,338);
    assert.equal(resumed.finalityChecked,false);
    const b=join(dir.path,'tail');
    const empty=await supply(dir.path,b,async()=>assert.fail('unnecessary network'));
    assert.equal(empty.covers,0);
  }finally{dir.remove()}
});
test('no symlinked files or caller-selected alternate bootstrap source',async()=>{
  const dir=temp();
  try{
    const target=join(dir.path,'supplement');
    await assert.rejects(supply(dir.path,target,async()=>assert.fail('network')),/bootstrap/);
    ready(dir.path,'pretend.json',base);
    symlinkSync(join(dir.path,'pretend.json'),join(dir.path,'base.json'));
    await assert.rejects(gather(dir.path,true,async()=>assert.fail('network')),/ELOOP/);
  }finally{dir.remove()}
});
test('unlocked bytes cannot supply a missing period and cannot leave a saved batch',async()=>{
  const dir=temp();
  try{
    ready(dir.path,'base.json',base);
    const target=join(dir.path,'supplement'),calls=[];
    await assert.rejects(supply(dir.path,target,async(x,locked)=>{
      calls.push([x.file,locked]);return bytes(make(1102));
    }),/different supplement/);
    assert.deepEqual(calls,[['1102.json',true]]);
    assert.equal(readdirSync(target).length,0);
  }finally{dir.remove()}
});
