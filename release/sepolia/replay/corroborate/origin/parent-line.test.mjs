import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {tree,readHeader} from '../../beacon/header.mjs';
import {acceptLines,descend,stops,stamp,genesis,bytes,root} from './parent-line.mjs';
import {client,capture} from './parent-fetch.mjs';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const hash=d=>'0x'+d.repeat(64);
const when=1450*8192-96;
const tip=when+384;
const now=stamp(tip)+910;
const prefix='/eth/v1/beacon/headers/';
const last=prefix+'finalized';
const network='/eth/v1/beacon/genesis';

function example(start=when,span=384){
  const lines=[],byRoot=new Map(),bySlot=new Map();
  let parent=hash('c');
  for(let i=0;i<=span;++i){
    if([1,10,46].includes(i))continue;
    const slot=start+i;
    const message={slot:String(slot),proposer_index:'4',parent_root:parent,state_root:hash('a'),body_root:hash('b')};
    const data={canonical:true,root:tree(message),header:{message,signature:'0x'+'00'.repeat(96)}};
    const record={finalized:true,execution_optimistic:false,data};
    byRoot.set(data.root,record);bySlot.set(slot,data.root);
    lines.push(record);parent=data.root;
  }
  const get=p=>{
    if(p===network)return {data:{...genesis}};
    if(p===last)return lines[0];
    return byRoot.get(p.slice(prefix.length));
  };
  const older=[0,128].map(i=>({slot:start+i,root:bySlot.get(start+i),
    finalized:start+i+64,signedRoot:bySlot.get(start+i+64)}));
  const head=start+span;
  const point={slot:head-64,root:bySlot.get(head-64),finalized:head,signedRoot:parent,
    expires:stamp(head)+1795};
  const current={mode:'cold-starts',point,tip:{slot:head,root:parent},error:5,
    at:now-30,comparedAt:[now-32,now-30]};
  return {start,lines:lines.reverse(),older,current,get,parent};
}
const x=example();
const {older,current,lines,get,parent}=x;
const record=(side,fn=get,clock=()=>now)=>capture(fn,side,when,tip,parent,clock);

test('re-derive known public roots and reject an absent intermediate header',()=>{
  const early=read('../../beacon/record/first.json');
  const later=read('./reopened/sixteen/checkpoint/pki/external.json');
  const pins=[
    {slot:11795233,root:'0x3957c483a7d8d444ff56f6df0980612d51e72a1b8d401e2c99a72e0c668e8de5'},
    {slot:11795232,root:'0x5537b40071270bc94a9f4a340617aa4e02205eb33c22f256f8879d6940cae3fd'}
  ];
  const report=descend([early.child,early.checkpoint],pins);
  assert.equal(report.headers,2);
  assert.equal(report.skipped,0);
  assert.equal(readHeader(later.header).slot,11875744);
  assert.equal(readHeader(later.header).root,'0x5e247c378af4590888e40211f13f3c00fcad14e2feca872dc53c45616161e579');
  const top={slot:11795296,root:early.finalized.data.root};
  assert.throws(()=>descend([early.finalized,early.child,early.checkpoint],[top,...pins]),/missing parent/);
  assert.throws(()=>descend([early.child,early.checkpoint],pins.toReversed()));
});

test('multiple occupied checkpoints, a rotation and genuine skips inside a generated path',async()=>{
  const paths=[];
  const a=await record('a',p=>{paths.push(p);return get(p)});
  const b=await record('b',get,()=>now+1);
  const paired=acceptLines(older,current,[a,b],now+3,true);
  assert.deepEqual([paired.headers,paired.boundaries,paired.skipped,paired.retainedPoints,paired.at],[382,1,3,6,now+1]);
  assert.equal(paired.line,'109cf33f4222c473ed3afe52f465891b8a701027fa40cadc469dfa218a0cee3f');
  assert.equal(paths.length,384);
  assert.deepEqual(paths.slice(0,2),[network,last]);assert.equal(paths.at(-1),last);
  assert(paths.slice(2,-1).every((p,i)=>p===prefix+lines[i].data.header.message.parent_root));
  assert(bytes(a).length<1048576);
  assert.equal(acceptLines(older.toReversed(),current,[a,b],now+3,true).line,paired.line);
  const end=current.point.expires;
  assert.throws(()=>acceptLines(older,current,[a,b],end,true));
  assert.deepEqual(acceptLines(older,current,[a,b],end+100,false),paired);
  // Synthetic signatures differ. Neither is a new authenticated start.
  const alt=structuredClone(b);alt.headers[1].data.header.signature='0x'+'55'.repeat(96);
  assert.deepEqual(acceptLines(older,current,[a,alt],now+3,true),paired);
  const longest=example(when-384,768);
  const result=await capture(longest.get,'b',longest.start,tip,longest.parent,()=>now);
  assert(bytes(result).length<1048576);
  assert.equal(descend(result.headers,stops(longest.older,longest.current.point)).headers,766);
});

test('one dissent, unavailable parent, invalid commitment, reused start or changed finality stops both',async()=>{
  const a=await record('a'),b=await record('b');
  const check=(other=b,earlier=older,c=current,at=now)=>acceptLines(earlier,c,[a,other],at,true);
  for(const fn of [
    r=>r.headers.shift(),r=>r.headers.pop(),r=>r.headers.splice(89,1),r=>r.headers.splice(48,0,r.headers[48]),
    r=>r.headers.reverse(),r=>r.headers[5].data.root=hash('3'),r=>r.headers[7].data.header.message.parent_root=hash('7'),
    r=>r.headers[55].data.header.message.proposer_index='01',r=>r.headers[1].execution_optimistic=true,
    r=>r.headers[2].finalized=false,r=>r.headers[3].data.canonical=false,r=>r.headers[4].extra=true,
    r=>r.genesis.data.genesis_time='0',r=>r.genesis.data.genesis_fork_version='0x90000068',
    r=>r.side='a',r=>r.network=1,r=>r.last=r.headers[1],r=>r.schema='report',
    r=>r.began=now-20,r=>r.began++,r=>r.at++,r=>r.at--,r=>r.extra=true]){
    const y=structuredClone(b);fn(y);
    assert.throws(()=>check(y));
  }
  const pins=stops(older,current.point);
  for(const [i,p] of pins.entries()){
    assert.throws(()=>descend(lines,pins.with(i,{...p,root:hash('7')})));
  }
  assert.throws(()=>descend(lines,[pins[0],{slot:when+10,root:hash('8')},pins.at(-1)]),/retained slot missing/);
  assert.throws(()=>check(b,older.slice(1)));
  assert.throws(()=>check(b,[older[0],older[0]]));
  assert.throws(()=>check(b,older,{...current,mode:'control'}));
  assert.throws(()=>check(b,older,{...current,tip:{...current.tip,root:hash('0')}}));
  assert.throws(()=>check(b,older,{...current,comparedAt:[now-32,now-29]}));
  assert.throws(()=>check(b,older,{...current,error:16}));
  assert.throws(()=>check(b,older,{...current,point:{...current.point,expires:current.point.expires+1}}));
  assert.throws(()=>acceptLines(older,current,[a],now,true));
  assert.throws(()=>acceptLines(older,current,[b,a],now,true));
  assert.throws(()=>acceptLines(older,current,[a,{...b,at:now+121}],now+121,true));
});

test('local capture stops on changing tip, malformed ports, clock reversal and missing replies',async()=>{
  for(const port of ['0','80','443','01024','65536','-1','http://127.0.0.1:5052','5052/',' 5052',5052]){
    assert.throws(()=>client(port));
  }
  const n=client('5052');
  try{
    for(const path of ['/','//example.com','/eth/v1/beacon/headers/head',last+'?name=bad',prefix+hash('a')+'/x'])
      await assert.rejects(n.get(path),/header or genesis/);
  }finally{n.close()}
  let count=0;
  await assert.rejects(record('a',p=>p===last&&++count===2?lines[1]:get(p)),/finality changed/);
  await assert.rejects(record('a',p=>p===network?{data:{...genesis,genesis_time:'1'}}:get(p)),/wrong network/);
  await assert.rejects(record('a',p=>p===prefix+lines[8].data.root?lines[9]:get(p)),/different parent/);
  await assert.rejects(record('a',p=>p===prefix+lines[5].data.root?null:get(p)));
  await assert.rejects(record('a',get,()=>stamp(tip)+1800));
  await assert.rejects(record('a',get,()=>stamp(tip)-1));
  for(const step of [-1,121,1]){
    let i=0;
    await assert.rejects(record('b',get,()=>now+step*i++),/clock/);
  }
  let requests=0;
  for(const args of [['c',when,tip,parent],['a',when+160,tip,parent],['a',when-544,tip,parent],
      ['a',when,tip-1,parent],['a',when,tip,hash('0')],['a',when,tip,'0x1234']]){
    await assert.rejects(capture(()=>requests++,...args,()=>now),/target and age/);
  }
  assert.equal(requests,0);assert(!root(hash('0')));
});
