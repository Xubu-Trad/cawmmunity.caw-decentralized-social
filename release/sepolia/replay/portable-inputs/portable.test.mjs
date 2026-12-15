import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {census,addresses} from './prestate.mjs';
import {parseIntents,unique,request,fromBlock,describeFailure} from './search.mjs';
import {blocks,bindTarget,links} from './ancestry.mjs';
import {plan} from './plan.mjs';
import {pathKeys,needed} from './branches.mjs';
import {serialize} from './serialize.mjs';

const {keccak256,encodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const addr='0x'+'12'.repeat(20);
const sign='0x'+'ff'.repeat(32);
const intent={sender:addr,signingHash:sign,kind:'transaction'};
const row=[addr,[['0x02',[]]],['0x03'],[],[],[]];
const visit=values=>{const data=encodeRlp(values);return addresses(data,keccak256(data))};

test('canonical keys retain both a write and a read',()=>{
  assert.deepEqual(visit([row]),[{address:addr,keys:[2,3].map(n=>'0x'+String(n).padStart(64,'0'))}]);
  assert.deepEqual(visit([[addr,[],[],[],[],[]]]),[{address:addr,keys:[]}]);
});
test('uncommitted bytes, empty data, malformed and repeated accounts stop',()=>{
  assert.throws(()=>addresses(encodeRlp([row]),sign));
  for(const bad of [[],[row,row],[[...row,[]]],[[addr,[],[],[]]],[['0x11',[],[],[],[],[]]]]){
    assert.throws(()=>visit(bad));
  }
});
test('repeated or oversized keys cannot silently discard state',()=>{
  for(const keys of [['0x02'],['0x02','0x0002'],['0x01','0x0001'],['0x'+'00'.repeat(33)]]){
    assert.throws(()=>visit([[addr,row[1],keys,[],[],[]]]));
  }
  const many=Array.from({length:257},(_,i)=>'0x'+(i+10).toString(16).padStart(4,'0'));
  assert.throws(()=>visit([[addr,[],many,[],[],[]]]));
});
test('no arbitrary endpoint, unsupported height or missing source',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-empty-'));
  try{
    await assert.rejects(census(12333044,'unlisted',dir,true),/unsupported/);
    await assert.rejects(census(12332195,'files',dir,true),/unsupported/);
    await assert.rejects(census(1,'panda',dir,true),/unsupported/);
    await assert.rejects(census(12332195,'panda',dir),{code:'ENOENT'});
    await assert.rejects(links(dir),{code:'ENOENT'});
  }finally{rmSync(dir,{recursive:true,force:true})}
});
test('the request contains the original sender and signing digest only',()=>{
  assert.deepEqual(request(intent),{sender:addr,signingHash:sign});
  for(const extra of [{kind:'funded'},{hash:sign},{index:0},{sender:sign},{signingHash:addr},{sender:0}]){
    assert.throws(()=>request({...intent,...extra}));
  }
  assert.throws(()=>parseIntents([]));
  assert.throws(()=>parseIntents([intent,intent]));
  assert.throws(()=>parseIntents(Array(5).fill(intent)));
});
test('a missing or ambiguous transaction is unresolved',()=>{
  const a={request:0,status:'REVERTED'}, b={request:1,status:'SUCCESS'};
  const rows=[{found:[b]},{found:[a]}];
  assert.equal(unique(rows,0),a);
  assert.throws(()=>unique(rows,2),/unresolved/);
  assert.throws(()=>unique([...rows,{found:[a]}],0),/ambiguous/);
});
test('neither a substituted descendant nor a different height is accepted',()=>{
  const [a,b]=blocks;
  assert.throws(()=>bindTarget(a,{[a.number]:a.hash,[a.number+2]:b.childHash}));
  assert.throws(()=>bindTarget({...a,number:b.number},{}));
  assert.throws(()=>serialize({header:{number:'0x01'}},{data:{message:{}}}));
});

test('the offline inventory needs no host, sender or selector',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-files-'));
  try{
    const r=await plan(12333044,dir);
    assert.equal(r.status,'INCOMPLETE');
    assert.equal(r.network,false);
    assert.deepEqual(r.requests.map(x=>x.name),['chain.json','header.json','payload.json']);
    assert.ok(!JSON.stringify(r).includes('https:'));
    await assert.rejects(plan(99,dir),/unsupported/);
  }finally{rmSync(dir,{recursive:true,force:true})}
});
test('storage collapse selects only the sole unresolved child',()=>{
  const children=Array(16).fill('0x');
  children[5]=keccak256('0x55');
  children[9]=keccak256('0x1234');
  const records=new Map([['test',{address:addr,prefix:'2',unset:new Set([5]),children}]]);
  const result=pathKeys(needed(records,new Set()),new Map([['29',0]]));
  assert.equal(result.length,1);
  assert.equal(result[0].path,'29');
  assert.ok(keccak256(result[0].key).startsWith('0x29'));
  assert.equal(needed(records,new Set(['0x1234'])).length,0);
  children[7]=keccak256('0x11');
  assert.equal(needed(records,new Set()).length,0);
  assert.throws(()=>pathKeys([{path:'fffffa'}]));
});

test('supplemental requests are limited to verified public directions',()=>{
  const plan=['6c','a3','ffa','ad0','a59d','f2410','966b8'].map(path=>({path}));
  const selected=pathKeys(plan);
  assert.equal(selected.length,7);
  for(const {path,key} of selected)assert.ok(keccak256(key).slice(2).startsWith(path));
  assert.throws(()=>pathKeys([{path:'29'}],new Map()),/unavailable/);
  assert.throws(()=>pathKeys([{path:'29'}],new Map([['29',1]])),/wrong query direction/);
  assert.throws(()=>pathKeys(Array(33).fill(plan[0])));
});

test('first missing phase is observable without exposing the operator path',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-offline-'));
  const phases=[];
  try{
    await assert.rejects(fromBlock(dir,'files',blocks[0],[],p=>phases.push(p)));
    assert.deepEqual(phases,['payload and parent state']);
    assert.deepEqual(describeFailure(Object.assign(Error(dir),{attempts:[dir]})),[]);
  }finally{rmSync(dir,{recursive:true,force:true})}
});
