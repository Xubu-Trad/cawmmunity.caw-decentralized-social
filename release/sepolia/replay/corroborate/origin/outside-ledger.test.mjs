import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {tree,readHeader} from '../../beacon/header.mjs';
import {network,stamp,genesis,acceptLines,bytes,fingerprint} from './parent-line.mjs';
import {issue,receive,reopen,corroborate} from './outside-ledger.mjs';

const id=x=>fingerprint(bytes(x));
const word=x=>'0x'+id(x);
const e=5,start=1450*8192-352,end=start+384;
const t=n=>stamp(start+n),now=t(384)+960;
const offsets=[0,64,96,128,192,320,352,384];
const policy={network,purpose:'local',at:t(192)+870,excluded:[id(0),id(1)],
  a:{record:id(2),controls:[id(3)]},b:{record:id(4),controls:[id(5)]}};
const issueBefore=()=>issue('continuing-client',[id(6),id(7)],id(8),id(9),t(0)-90,e);
const chain=[],index=new Map();
let parent=word('parent');
for(let n=0;n<=384;n++){
  if(n===75||n===80||n===257)continue;
  const message={slot:String(start+n),proposer_index:'2',parent_root:parent,
    state_root:word(['state',n]),body_root:word(['body',n])};
  parent=tree(message);
  const h={execution_optimistic:false,finalized:true,data:{canonical:true,
    root:parent,header:{message,signature:'0x'+'00'.repeat(96)}}};
  index.set(n,h);
  chain.unshift(h);
}
const older=[0,128].map(n=>({slot:start+n,root:index.get(n).data.root,
  finalized:start+n+64,signedRoot:index.get(n+64).data.root,checkpoint:id(['checkpoint',n])}));
const current={mode:'cold-starts',error:e,cut:t(192)+1170,reserved:t(384)+842,
  at:now-40,comparedAt:[now-42,now-40],tip:{slot:end,root:parent},
  point:{slot:end-64,root:index.get(320).data.root,finalized:end,signedRoot:parent,expires:t(384)+1795}};
const lines=['a','b'].map((side,i)=>({schema:'caw/sepolia/parent-line/1',side,network,
  genesis:{data:genesis},began:now-20+i,at:now-12+i,headers:chain,last:chain[0]}));

function expected(h){
  const {slot,root,message}=readHeader(h);
  return {slot,root,state:message.state_root};
}
function trial(path=offsets,origin=issueBefore(),source=index){
  let first,complete=origin;
  for(const n of path){
    const h=source.get(n);
    complete=receive(complete,h,id(['received',n]),expected(h),t(n)+810);
    if(n===192)first=complete;
  }
  return {first,complete};
}
const sample=trial();
const run=({first,complete,prior=older,newest=current,copies=lines,base=policy,
  at=now,live=true}={})=>corroborate(base,prior,newest,copies,first??sample.first,
    complete??sample.complete,at,live);

test('two prior pairs before cutoff, later observations before reservation, every occupied outside stop checked',()=>{
  const result=run();
  const p=acceptLines(older,current,lines,now,true);
  assert.deepEqual([p.headers,p.skipped,p.boundaries],[382,3,1]);
  assert.deepEqual([result.entries,result.preCutoff,result.extra,result.periodsCrossed],[8,5,2,1]);
  assert.deepEqual([result.first,result.last,result.oldestReceiptAgeSeconds,result.targetReceiptAgeSeconds],
    [start,end,810,810]);
  assert.equal(run({prior:older.toReversed()}).first,start);
  assert.equal(run(trial([0,64,128,192,320,384])).entries,6);
  for(const k of ['initialTrustEstablished','independentCustody','release','sourceIndependenceVerified',
    'channelAuthenticatedBySoftware','publicTransactions'])assert.equal(result[k],false);
  assert.doesNotMatch(JSON.stringify(result),/[a-f0-9]{64}|0x|statement|originEvidence/);
});
test('a replacement prefix, conflicting independently read extra slot or hidden shared route stops the comparison',()=>{
  for(const xs of [[id(0)],[id(1)],[id(3)],[id(5)],[id(2)],[id(4)],[older[0].checkpoint]]){
    const bad=issue('previously-held-client',xs,id(8),id(9),t(0)-90,e);
    assert.throws(()=>run(trial(offsets,bad)),/shared/);
  }
  for(const n of [0,64,96,128,192,320,352,384]){
    const header=structuredClone(index.get(n));
    const msg=header.data.header.message;
    msg.state_root=word('conflicting state');
    header.data.root=tree(msg);
    const other=trial(offsets,issueBefore(),new Map(index).set(n,header));
    assert.throws(()=>run(other),/outside observations|different independently/);
    if(n<=192)assert.throws(()=>run({first:other.first}),/history changed/);
    for(const i of [0,1]){
      const a=lines[i],headers=a.headers.filter(x=>x!==index.get(n));
      assert.throws(()=>run({copies:lines.with(i,{...a,headers})}),/missing outside/);
    }
  }
  for(const ns of [[0,64,96,192,320,384],[0,64,128,192,352,384],[0,64,128,192,320,352]])
    assert.throws(()=>run(trial(ns)),/six original/);
  assert.throws(()=>run({copies:lines.slice(1)}));
  assert.throws(()=>run({first:sample.complete}));
  assert.throws(()=>run({complete:sample.first}));
  assert.throws(()=>run({first:trial([0,64,128,192]).first}),/history changed/);
});
test('external readback, UTC margins, receipt integrity, refusal of backdating and expiry',()=>{
  const q=index.get(0),b=issueBefore(),pin=id(101),at=t(0)+810;
  const ext=expected(q);
  for(const change of [{state:word(33)},{root:word(34)},{slot:end},{extra:true}]){
    assert.throws(()=>receive(b,q,pin,{...ext,...change},at));
  }
  for(const delta of [-1,e,1800-e,1800,1801])assert.throws(()=>receive(b,q,pin,ext,t(0)+delta));
  for(const delta of [e+1,1799-e])assert.equal(receive(b,q,pin,ext,t(0)+delta).rows.length,1);
  for(const key of ['finalized','execution_optimistic'])assert.throws(()=>receive(b,{...q,[key]:!q[key]},pin,ext,at));
  for(const n of [0,1,2,3,4,5,6,7]){
    const complete=structuredClone(sample.complete);
    complete.rows[n].previous=id('different');
    assert.throws(()=>reopen(complete,now));
  }
  for(const change of [
    {method:'web-count'},{controls:[]},{originEvidence:id(7)},{method:'archive'},
    {error:0},{error:61},{network:1},{genesisRoot:word(77)},{began:t(0)-10}
  ])assert.throws(()=>receive({...b,entry:{...b.entry,...change}},q,pin,ext,at));
  assert.throws(()=>receive(sample.first,q,pin,ext,at));
  assert.throws(()=>receive(sample.first,index.get(320),id(['received',0]),expected(index.get(320)),t(320)+810));
  const last=sample.complete.rows.at(-1);
  const expiry=current.point.expires;
  assert.throws(()=>run({newest:{...current,reserved:last.received+2*e}}));
  assert.equal(run({newest:{...current,reserved:last.received+2*e+1}}).entries,8);
  assert.throws(()=>run({newest:{...current,error:e+1}}));
  assert.throws(()=>run({newest:{...current,cut:policy.at+2*e}}));
  assert.throws(()=>run({at:last.received-1}));
  assert.equal(run({at:expiry-1}).last,end);
  assert.throws(()=>run({at:expiry}));
  assert.deepEqual(run({at:expiry+86400,live:false}),run());
});
test('a public historical cross-check has a matching state and beacon root but an overlapping source',()=>{
  const raw=readFileSync(new URL('./holder-check/short-path.json',import.meta.url));
  assert.equal(fingerprint(raw),'a6b5b98830606aa4eb86fc995d55e61da8c2f8b87ccf4b0edacc104a804dd1ae');
  const header=JSON.parse(raw).current.tip.data.finalized_header.beacon;
  assert.equal(header.slot,'11843488');
  assert.equal(header.state_root,'0x6088136929e9385a21dc941ed078ffda9f331336cce7dd9e25f31068d8f94c86');
  assert.equal(tree(header),'0x983f68a79946b3ca9313760f83121f0df85c89a8d93e92f44f5424831f6b8768');
  const source=JSON.parse(readFileSync(new URL('./holder-check/thirteen/choice.json',import.meta.url)));
  assert.ok(source.authorities.some(a=>a.origin==='https://checkpoint-sync.sepolia.ethpandaops.io'));
  assert.ok(stamp(11843488)+1800<stamp(1450*8192));
});
