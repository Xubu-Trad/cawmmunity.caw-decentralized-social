import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ordinary} from '../state/pieces.mjs';
import {hash,data,rlp} from '../state/trie.mjs';
import {observe,recheck} from './watch-core.mjs';
import {unpack} from './recover.mjs';
import {fixture} from './splice-fixture.mjs';

import {past} from './archive-window.mjs';
import {rebuild} from './range-reader.mjs';
import {project} from './reading-model.mjs';
import {render} from './reading.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const {earlier,later}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

async function observer(fork=false){
  const {blocks,proofs}=unpack([later.held[1],later.held[3]],12);
  if(fork){
    let prev;
    for(const height of [11,12]){
      const row=blocks.get(height)[0],parts=ordinary(row);
      if(prev)parts[0]=row.parentHash=prev;
      parts[12]=row.extraData='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex');
      row.hash=prev=hash(rlp(parts.map(x=>data(x))));
    }
  }
  const {settings,round}=later,tip=blocks.get(12)[0].hash.slice(2);
  return observe({settings,round,tip},null,async (method,[who,keys])=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber')return blocks.get(Number(who))[0];
    assert.equal(method,'eth_getProof');assert.deepEqual(keys,[]);
    return proofs.find(row=>row.address===who);
  });
}
const open=(w,x=earlier,receipt=earlier.seal)=>past(x,receipt,w);
function trial(x){
  return rebuild(x.held,x.settings,x.round,x.reference);
}

test('the missing block transferred a funded name. No amount or current owner survives in past-only data',async()=>{
  const w=await observer(),first=open(w);
  assert.equal(w.reference,later.reference);
  assert.equal(first.report.scope,'PAST_ONLY_INCOMPLETE');
  assert.equal(first.report.missingBlocks,1);
  assert.equal(first.report.verifiedThrough,11);
  assert.equal(first.report.observedThrough,12);
  assert.equal(first.report.completeRecovery,false);
  assert.equal(first.report.eligibleForWitness,false);
  assert.deepEqual(Object.keys(first).sort(),['read','report']);
  const fresh=trial(later);
  const result=project(fresh.book,fresh.byName('mist'),later.settings.binding);
  const x=first.read('mist'),y=first.read('fern'),p=x.posts[0];
  assert.equal(x.periodAtBlock,'1');assert.equal(result.epoch,'2');
  assert.equal(x.ownerAtBlock,p.originalWriter);assert.equal(p.ownerAtBlock,p.originalWriter);
  assert.notEqual(result.owner,x.ownerAtBlock);
  assert.equal(result.posts[0].originalWriter,p.originalWriter);
  assert.equal(result.posts[0].bookmark,p.bookmark);
  assert(BigInt(result.credit)>0n&&BigInt(result.stake)>0n&&BigInt(result.pending)>0n);
  assert.equal(x.changes.length,0);assert.equal(result.changes.length,1);
  const other=y.actions.find(e=>e.kind==='like');
  assert.equal(other.recipientAtAction,p.originalWriter);
  assert.equal(other.recipientAtBlock,p.originalWriter);
  assert.notEqual(other.actorHolder,other.recipientAtAction);
  assert.equal(other.network,null);
  assert.equal(other.charge,(BigInt(other.direct)+BigInt(other.pool)).toString());
  for(const view of [x,y]){
    assert(!/"(currentHolder|currentPeriod|owner|epoch|recipientNow|credit|stake|rewards|pending)":/.test(JSON.stringify(view)));
    const html=render(view).toString();
    assert(html.includes('<title>Incomplete history')&&html.includes('Current holder and balance unknown.'));
    assert(html.includes("connect-src 'none'")&&!html.includes("unsafe-inline"));
    const raw=/<template id="view">([^<]+)<\/template>/.exec(html)[1];
    assert.deepEqual(JSON.parse(Buffer.from(raw,'base64')),view);
  }
  assert.throws(()=>first.read('notfound'));
});

test('reading earlier posts requires the entire earlier archive and a separately held, extending observer',async()=>{
  const w=await observer(),fork=await observer(true);
  recheck(fork);
  assert.throws(()=>open(fork),/different retained history/);
  assert.throws(()=>open(w,later,later.seal),/newer observation/);
  assert.throws(()=>open(w,earlier,later.seal));
  assert.throws(()=>open(w,earlier,earlier.seal.subarray(0,-1)));
  for(const key of ['seal','reference','round','tip','headers','programs']){
    const wrong=Buffer.isBuffer(w[key])?w[key].subarray(10):'3'.repeat(64);
    assert.throws(()=>open({...w,[key]:wrong}));
  }
  for(const key of ['round','reference'])assert.throws(()=>open(w,{...earlier,[key]:w[key]}));
  for(const key of ['origin','binding'])assert.throws(()=>open({...w,settings:{...w.settings,[key]:'3'.repeat(64)}}));
  for(let i=0;i<earlier.held.length;i++){
    const held=earlier.held.slice();
    held[i]=held[i].subarray(0,Math.floor(held[i].length/2));
    assert.throws(()=>open(w,{...earlier,held}));
  }
  // A cutoff anywhere in the newer history remains a refusal in the normal reader.
  for(const i of [1,2,3,4]){
    const held=later.held.slice();held[i]=earlier.held[i];
    assert.throws(()=>trial({...later,held}));
  }
});

test('a second copy of the same error in the index cannot change a role or hide an entry',()=>{
  const wrong='0x'+'55'.repeat(20);
  for(const change of [
    (x,s)=>{x.events.find(e=>e.kind==='like').recipientHolder=wrong;s.activity.incoming[0].recipientHolder=wrong},
    (x,s)=>{x.events.find(e=>e.kind==='like').recipientEpoch='2';s.activity.incoming[0].recipientEpoch='2'},
    (x,s)=>{x.events.find(e=>e.kind==='like').actorHolder=wrong;s.activity.incoming[0].actorHolder=wrong},
    (x,s)=>{x.changes[0].from=wrong;s.changes[0].from=wrong},
    (x,s)=>{x.changes[0].height=8;s.changes[0].height=8},
    (x,s)=>{x.changes=[];s.changes=[]},
    (x,s)=>{s.activity.posts[0].Writer=s.account.owner},
    (x,s)=>{s.activity.posts[0].holderAtView=wrong},
    (x,s)=>{s.activity.posts[0].likes++}
  ]){
    const r=trial(later),x=structuredClone(r.book),s=structuredClone(r.byName('mist'));
    change(x,s);assert.throws(()=>project(x,s,later.settings.binding));
  }
  const r=trial(later),s=r.byName('fern');
  assert.equal(s.activity.posts.length,2);s.activity.posts[1]=s.activity.posts[0];
  assert.throws(()=>project(r.book,s,later.settings.binding));
});
