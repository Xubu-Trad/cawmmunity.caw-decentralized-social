import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from './standing-fixture.mjs';
import {simulated,id} from './advance-test-data.mjs';
import {stamp} from './parent-line.mjs';
import {readHead,target,extract} from './standing-fetch.mjs';
import {split,finish} from './peer-continuity.mjs';

const {input,now}=example();
const {current,origin,after,complete}=input;
const {tip,point}=current,t=stamp(tip.slot);

test('local capture asks only for chain, sync and the current finalized public header',async()=>{
  const actual=[];
  const head=await readHead(async(method,params)=>{
    actual.push([method,params]);
    return ['0xaa36a7',false,{...after.frame.execution,transactions:[],withdrawals:[],size:'0xa'}][actual.length-1];
  });
  assert.deepEqual(actual,[['eth_chainId',[]],['eth_syncing',[]],['eth_getBlockByNumber',['finalized',false]]]);
  assert.deepEqual(head,after.frame.execution);
  await assert.rejects(()=>readHead(async()=>'0x1'));
  await assert.rejects(()=>readHead(async method=>method==='eth_chainId'?'0xaa36a7':{}));
});

test('observer binds the public header to its own two retained rows and never refreshes a stale result',()=>{
  const {peer,next}=simulated(),p=target(peer,complete,after.frame.execution,t+863);
  assert.equal(p.root,point.root);
  assert.equal(p.signedRoot,tip.root);
  assert.deepEqual(extract(peer,p,next),{frame:after.frame,transitions:[]});
  assert.throws(()=>target(peer,complete,input.before.frame.execution,t+863));
  assert.throws(()=>target(peer,complete,after.frame.execution,t+804));
  assert.throws(()=>target(peer,complete,after.frame.execution,t+1798));
  assert.throws(()=>extract(peer,{...p,state:peer.hash},next));
  assert.throws(()=>extract(peer,{...p,signedRoot:peer.signedRoot},next));
  assert.throws(()=>extract(peer,p,{...next,start:origin.prior.bootstrap}));
});

test('27 distinct pre-archive files, two later segments and a fixed terminal root',()=>{
  const records=Array.from({length:27},(_,i)=>['path'+i,id('proof'+i)]).flat();
  const args=['current','standing-starts','2',...records,'earlier','peer',id('A'),'1797824934',
    'old',id('B'),'ref',id('C'),'later','path1',id('D'),'gap','path2',id('E'),id('F'),
    'until',String(tip.slot),tip.root];
  assert.deepEqual(split(args).data,records);
  const broken=args.slice();
  broken[56]=broken[4];
  assert.throws(()=>split(broken));
  assert.throws(()=>split(args.filter((_,i)=>i!==55&&i!==56)));
  assert.throws(()=>split(args.map(x=>x==='standing-starts'?'outside-starts':x)));
});

test('separate archive update and observation must follow the third signed confirmation',()=>{
  const prior={signedSlot:tip.slot,signedRoot:tip.root,execution:tip.height,parentHash:tip.hash,
    stateRoot:tip.stateRoot,fingerprint:id(1),signatureSlot:tip.slot+87,observedAt:t+1030,signedAt:t+1048};
  const latest={proofs:4,readersAgree:true,checkpoint:id(1),observedAt:t+1065,
    slot:tip.slot,header:tip.hash,stateRoot:tip.stateRoot,height:tip.height};
  const expected={slot:tip.slot,root:tip.root};
  const standingLine={...tip,signatureSlot:tip.slot+73,at:after.received,
    scope:'HELD_ORIGIN_REPLAY_ONLY',readersAgree:true,commitment:id(4),expiresExclusive:t+1240};
  const early={...current,standingLine,outsideLine:{entries:6},
    parentLine:{retainedPoints:6,oldest:tip.slot-480,newest:tip.slot,headers:481,skipped:0,
      line:id(2),boundaries:0,at:t+1015},
    executionLine:{retained:3,high:tip.height,low:tip.height-470,blocks:471,withoutPayload:3,
      commitment:id(3),at:t+1018}};
  const run=(line,p=prior,end=now)=>finish(p,latest,{...early,standingLine:line},now,end,true,2,expected);
  assert.equal(run(standingLine),t+1240);
  assert.throws(()=>run(standingLine,prior,t+1240));
  assert.throws(()=>run(standingLine,{...prior,signatureSlot:standingLine.signatureSlot}));
  for(const changes of [{stateRoot:tip.hash},{signatureSlot:tip.signatureSlot},
    {at:prior.observedAt-4},{expiresExclusive:point.expires+1},{readersAgree:false}]){
    assert.throws(()=>run({...standingLine,...changes}));
  }
});
