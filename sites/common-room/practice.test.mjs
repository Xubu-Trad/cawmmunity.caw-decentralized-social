import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
const src=readFileSync(new URL('./practice.js',import.meta.url),'utf8');
const context={TextEncoder};
runInNewContext(src,context);
const {start,replay,quote,cost,validText,unit,encode,decode,cap,maxBytes}=context.CAWPractice;
const u=n=>String(BigInt(n)*unit);
const seeds=[['A','nightjar'],['B','rookhand'],['C','veilwing']];
const fund=()=>seeds.flatMap(([who,n])=>[
  ['register',who,n,0,null],['deposit',who,n,1,u(80000)],['stake',who,n,1,u(100)]
]);
const posts=()=>seeds.map(([a,n])=>['publish',a,n,1,'Paper lanterns. 影']);
const publish=['publish','A','nightjar',1,'The house on the hill.'];
const stages=[
  [fund(),[79900,79900,79900],300,240000],
  [posts(),[79900,79900,79900],300,240000],
  [[['follow','A','nightjar',1,['rookhand',1]]],[49900,106900,82900],300,240000],
  [[['like','A','nightjar',1,[2,1]]],[47900,108700,83100],300,240000],
  [[['recaw','A','nightjar',1,[2,1]]],[43900,111700,84100],300,240000],
  [[['transfer','B','rookhand',1,'C']],[43900,111700,84100],300,240000],
  [[publish],[38900,114200,86600],300,240000],
  [[['unstake','C','rookhand',2,u(100)]],[38900,114300,86600],200,240000],
  [[['withdraw','C','rookhand',2,u(114300)]],[38900,0,86600],200,125700]
];
test('nine public rehearsal states, including an independent restore at every boundary',()=>{
  const actions=[];let s;
  for(const [extra,credits,total,vault] of stages){
    actions.push(...extra);
    s=replay(decode(encode(actions)));
    assert.deepEqual(Array.from(s.accounts,a=>String(a.credit)),credits.map(u));
    assert.equal(s.accounts.reduce((n,a)=>n+a.stake,0n),BigInt(u(total)));
    assert.equal(String(s.vault),u(vault));
    assert.equal(s.signing,false);assert.equal(s.verified,false);
    assert.equal(s.burnDestination,null);assert.equal(s.realFunds,false);
  }
  const b=s.accounts[1];
  assert.equal(b.owner,'C');assert.equal(b.epoch,2);assert.equal(s.posts[1].writer,'B');
  assert.equal(String(b.direct),u(27600));assert.equal(String(b.rewards),u(11700));
  assert.deepEqual(Object.values(s.balances).map(String),[1999998920000,1999998920000,1999999034300].map(u));
  assert.throws(()=>replay([...actions,['publish','B','rookhand',1,'lost access']]));
  const more=[...actions,['deposit','C','rookhand',2,u(10000)],['publish','C','rookhand',2,'New author']];
  assert.equal(replay(decode(encode(more))).posts.at(-1).writer,'C');
});
test('a stale actor or recipient, self-payment and double spending leave prior state alone',()=>{
  const base=stages.slice(0,6).flatMap(([rows])=>rows);
  const saved=encode(base);
  for(const event of [
    ['like','A','nightjar',1,[2,1]],['like','A','nightjar',1,[2,2]],['publish','B','rookhand',1,'wrong'],
    ['recaw','C','rookhand',2,[3,1]],['follow','C','veilwing',1,['rookhand',2]],
    ['withdraw','C','rookhand',2,u(111701)],['stake','A','nightjar',1,'0'],
    ['transfer','A','nightjar',1,'A'],['deposit','B','rookhand',1,'1'],
    ['register','A','nightjar',0,null],['withdraw','C','rookhand',2,'1e6']
  ]){
    assert.throws(()=>replay([...base,event]));
    assert.equal(encode(base),saved);
  }
  assert.throws(()=>replay([...fund().slice(0,3),publish]));
});
test('integer amounts, tier boundaries and text bounds including astral and malformed characters',()=>{
  for(const [i,v] of [1e12,24e10,6e10,6e9,2e8,2e7,1e7,1e6,1e6].entries())
    assert.equal(String(quote('a'.repeat(i+1))),u(v));
  for(const s of ['',1,'a\n','Ａ','A','a@','a'.repeat(65)])assert.throws(()=>quote(s));
  assert(validText('🌕'.repeat(420)));
  for(const bad of ['🌕'.repeat(421),'\ud800','a\0b','  ',null])assert(!validText(bad));
  const v=replay([...start(),['register','A','you',0,null],['deposit','A','you',1,'1']]);
  assert.equal(v.accounts.at(-1).credit,1n);
  assert.equal(cost('follow').direct,24000n*unit);
});
test('recovery accepts only bounded action arrays and never imports a balance or markup instruction',()=>{
  const text=encode(start());
  for(const input of ['[]','{"balances":{"A":1000}}',text+' ',text.replace('/1','/2'),
    '0'.repeat(maxBytes+1),JSON.stringify(['caw.practice.actions/1',[['admin','A','key',0,null]]]),
    JSON.stringify(['caw.practice.actions/1',[['register','A','<svg>',0,null]]]),
    '["caw.practice.actions/1",[["register","A","hello",0,null,1]]]'])
    assert.throws(()=>decode(input));
  assert.throws(()=>replay(Array(cap+1).fill(publish)));
  assert(!/\b(?:fetch|WebSocket|XMLHttpRequest|ethereum|sendBeacon|localStorage|sessionStorage|eval|innerHTML)\b/.test(src));
});
test('42 names, indivisible shares, selective unstaking and holder exclusion preserve vault totals',()=>{
  const stream=[];
  for(let i=0;i<42;i++){
    const who=i%3===0?'A':i%3===1?'B':'C', n='mist'+i;
    stream.push(['register',who,n,0,null],['deposit',who,n,1,u(80000)],['stake',who,n,1,String(BigInt(i+1))]);
  }
  for(let i=0;i<5;i++)stream.push(['publish','A','mist0',1,'One '+i]);
  stream.push(['unstake','B','mist1',1,'2'],['transfer','B','mist4',1,'C']);
  const state=replay(decode(encode(stream)));
  assert.equal(state.accounts.length,42);
  assert(state.accounts.filter(p=>p.owner==='A').every(p=>p.rewards===0n));
  assert.equal(state.accounts.reduce((n,p)=>n+p.rewards,0n),25000n*unit);
  assert.equal(state.vault,42n*80000n*unit);
  assert(state.accounts[4].rewards>0n);
});
