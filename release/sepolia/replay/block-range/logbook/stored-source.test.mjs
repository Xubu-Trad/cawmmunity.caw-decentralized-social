// Fabricated records, no node or network. Deliberately make each holder
// collect all data from the finite view before the original is discarded.
import test from 'node:test';
import assert from 'node:assert/strict';
import {successive} from './photo-example.mjs';
import {storedWindow} from './stored-source.mjs';
import {prepareWindow} from './source-window.mjs';
import {bytes,encode,anchor,walk,rebuild,digest} from './range-reader.mjs';
import {observation,prepare} from './transfer-boundaries.mjs';
import {collectRange} from './acquire.mjs';
import {recoverRange} from './recover.mjs';

const read=raw=>raw.toString().trim().split('\n').map(s=>JSON.parse(s));
const pack=rows=>Buffer.concat(rows.map(encode));
const earlier=[11,12,15,16],fixtures=earlier.map(n=>successive(n)),last=successive(17);
const headers=read(last.held[1]);
const opts={parent:last.settings.origin.slice(2),roles:last.settings.roles,first:11,
  earlier:headers[10].hash,end:17,tip:headers.at(-1).hash};
function fresh(){
  return {raw:last.held.map(b=>Buffer.from(b)),
    side:new Map(fixtures.map((s,i)=>[earlier[i],Buffer.from(s.held[4])]))};
}
function point({settings,round,reference,held}){
  const [,headers,,programs]=held;
  return {settings,round,reference,headers,programs,tip:read(headers).at(-1).hash.slice(2),
    seal:digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)])};
}
const card=observation(point(fixtures[0]),point(last));
const request=(method,params)=>Buffer.from(JSON.stringify({jsonrpc:'2.0',method,params,id:1}));
const collect=async view=>{
  const asked=[];
  const get=async(m,p)=>{
    asked.push(request(m,p).toString());
    return JSON.parse(view.lookup(request(m,p))).result;
  };
  const {files}=await collectRange([get],{...last.settings,tip:opts.tip});
  const history=recoverRange(files,anchor(last.settings,files[0],files[2]));
  async function keep(state){
    const out=[];
    for(let stage=0;stage<=2;stage++){
      const next=walk(state,out);
      if(next.complete)return pack(out);
      for(const q of next.ask)out.push(await get(q.method,q.params));
    }
    assert.fail('incomplete');
  }
  const ordinary=[encode(await get('eth_chainId',[])),...files,await keep(history)];
  const original=encode(rebuild(ordinary,last.settings,last.round,last.reference).receipt);
  const inputs={ordinary,original,retained:bytes(original),card,outside:bytes(card)};
  const plan=prepare(inputs),held=new Map();
  for(const n of plan.required)held.set(n,await keep(plan.state(n)));
  const receipt=plan.inventory(held),pin=bytes(receipt);
  return {inputs,receipt,pin,held,asked};
};
const reopen=a=>prepare(a.inputs).restore(a.held,a.receipt,a.pin);

test('two readers can collect before loss and return from their own evidence without selecting a name',async()=>{
  const {raw,side}=fresh();
  let source=await storedWindow(opts,raw,side);
  assert.equal(source.summary.liveNodeRequired,false);
  assert.equal(source.summary.requests,68);
  assert.equal(source.summary.priorCustodyProved,false);
  assert.equal(source.summary.eligibleForWitness,false);
  for(const b of [...raw,...side.values()])b.fill(0);
  const a=await collect(source),b=await collect(source);
  source=null;
  assert.equal(a.asked.some(q=>q.includes('mist')),false);
  const one=reopen(a),two=reopen(b);
  assert.equal(one.summary.independentCustody,false);
  assert.equal(one.summary.posts,3);
  assert.deepEqual(one.summary.checkedSlots,[36,36,39,39,39]);
  assert.deepEqual(one.page(()=>'mist'),two.page(()=>'mist'));
  b.held.delete(12);
  assert.throws(()=>reopen(b));
  assert.deepEqual(reopen(a).summary,one.summary);
});

test('different proof ordering and grouping gives the same limited reads',async()=>{
  const {raw,side}=fresh();
  const split=bytes=>pack(read(bytes).flatMap(p=>p.storageProof.map(path=>({
    jsonrpc:'2.0',id:54,result:{...p,storageProof:[path]}
  }))).reverse());
  raw[4]=split(raw[4]);
  for(const [n,b] of side)side.set(n,split(b));
  const view=await storedWindow(opts,raw,side);
  const result=await prepareWindow(opts,async(m,p)=>JSON.parse(view.lookup(request(m,p))).result);
  assert.equal(result.summary.requests,68);
  assert.equal(result.summary.transfers,2);
  assert.throws(()=>view.lookup(request('eth_getBlockByNumber',['latest',false])));
  assert.throws(()=>view.lookup(request('eth_getBalance',['mist','latest'])));
});

test('unknown data in a wrapper stays inside the source',async()=>{
  const {raw,side}=fresh();
  const stuff=b=>pack(read(b).map(p=>({...p,comment:'do-not-export'})));
  raw[3]=stuff(raw[3]);
  for(const [n,b] of side)side.set(n,stuff(b));
  const v=await storedWindow(opts,raw,side);
  const a=await collect(v);
  for(const part of [...a.inputs.ordinary,...a.held.values()])assert.equal(part.includes('do-not-export'),false);
});

for(const [label,change] of [
  ['overlong group list',raw=>raw[4]=Buffer.from('[]\n'.repeat(97))],
  ['extra program proof',raw=>raw[3]=Buffer.concat([raw[3],encode(read(raw[3])[0])])],
  ['missing historical group',(_,s)=>s.delete(12)],
  ['same name under another point',(_,s)=>s.set(12,s.get(11))],
  ['unused height',(_,s)=>s.set(13,s.get(11))],
  ['missing prior slot',(_,s)=>s.set(12,pack(read(s.get(12)).slice(1)))],
  ['duplicated key',(_,s)=>s.set(11,Buffer.concat([s.get(11),encode(read(s.get(11))[0])]))],
  ['different source chain',raw=>raw[0]=encode('0x1')],
  ['repeated receipt group',raw=>raw[2]=Buffer.concat([raw[2],encode(read(raw[2])[0])])],
  ['duplicate header',raw=>raw[1]=pack([headers[0],...headers.slice(0,-1)])],
  ['broken terminal proof',raw=>raw[4]=Buffer.from('{"jsonrpc":"2.0","result":null,"error":1}\n')],
  ['mixed parent',(_,s,o)=>o.parent='1'.repeat(64)],
  ['stale end',(_,s,o)=>o.tip=headers.at(-2).hash],
  ['extra terminal key',raw=>{
    const arr=read(raw[4]);
    arr[0].storageProof.push({...arr[0].storageProof[0],key:'0x'+'a'.repeat(64)});
    raw[4]=pack(arr);
  }],
  ['different account data within the same block',raw=>{
    const arr=read(raw[4]);
    const p=arr.find(x=>x.storageProof.length>1);
    arr.push({...p,nonce:'0x777',storageProof:[p.storageProof.pop()]});
    raw[4]=pack(arr);
  }]
])test(label+' returns no service',async()=>{
  const {raw,side}=fresh(),o=structuredClone(opts);
  change(raw,side,o);
  await assert.rejects(storedWindow(o,raw,side));
});
