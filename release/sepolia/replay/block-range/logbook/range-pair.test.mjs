import test from 'node:test';
import assert from 'node:assert/strict';
import {context,attend,reopen,stage,recordPin,audit,answer,reveal} from './range-pair.mjs';

import {bootDigest} from './range-session.mjs';

test('reopening needs a complete nonzero guest boot record',()=>{
  const a='1'.repeat(8)+'-aaaa-bbbb-cccc-123456789012\n';
  assert.match(bootDigest(a),/^[a-f0-9]{64}$/);
  assert.notEqual(bootDigest(a.replace('a','f')),bootDigest(a));
  for(const x of ['',a.trim(),a+'\n',a.replace(/[a-f0-9]/g,'0'),a.replace('a','z'),null])
    assert.throws(()=>bootDigest(x));
});

const h=x=>x.toString(16).padStart(64,'0');
const plan=context('reopened','a'.repeat(40),20,h(1),h(2));
const t=1800000000000;
const arr=(who,i)=>[plan,who,h(i+3),h(i+5),h(i+7)];
const pair=['a','b'].map(arr);
const ready=pair.map((v,i)=>reopen(...v,h(21+i),'reopened'));
const arrivals=pair.map(v=>attend(...v));
const add=(log,data,at=t+1000*log.length)=>stage(log,plan,at,50,data);
const rows=[];
for(const data of [arrivals,ready,h(9),h(10)])rows.push(add(rows,data));
const report={terminalValuesCompared:true,completeReceiptHistoryCompared:true,
  positiveFiveComponentTransfers:1};
const account={tokenId:'7',owner:'other',posts:[{Block:8,Writer:'writer'}],
  Credit:'100',Stake:'90',Direct:'80',Rewards:'70',Pending:'60'};
const changes=[{token:'7',funded:true,writerAtPriorEpoch:true,from:'writer',height:18,
  credit:'100',stake:'90',direct:'80',rewards:'70',pending:'60'}];
const activity={token:'7',holderAtView:'other',credit:'100',stake:'90',earnedDirect:'80',
  rewards:'70',pending:'60'};
const view={account,activity,report,changes};
const book={report,accounts:[account],changes};
const held=ready.map((r,i)=>answer(rows,r,book,view,h(11+i)));
const answers=held.map(o=>o.held);
const frozen=[...rows,add(rows,answers)];
const openings=held.map((o,i)=>reveal(frozen,ready[i],o));
const verified=[...frozen,add(frozen,openings)];
const check=log=>audit(log,plan,recordPin(verified[5]),'compare');
test('both holders keep book, spelling and activity out of the evidence packets',()=>{
  assert.equal(check(verified),verified);
  assert.doesNotMatch(JSON.stringify(verified),/other|writer|tokenId|Credit|Pending|height/);
  assert.notEqual(answers[0].seal,answers[1].seal);
  assert.deepEqual(openings[0].result,openings[1].result);
});
test('wrong reference, repeat side, same boot and change after arrival are refused',()=>{
  assert.notEqual(plan,context('practice','a'.repeat(40),20,h(1),h(2)));
  assert.notEqual(plan,context('reopened','a'.repeat(40),20,h(1),h(101)));
  assert.throws(()=>reopen(...pair[0],h(7),'reopened'));
  assert.throws(()=>add([],[arrivals[1],arrivals[0]]));
  assert.throws(()=>add([],[arrivals[0],arrivals[0]]));
  assert.throws(()=>add(rows.slice(0,1),[reopen(...pair[0].with(2,h(99)),h(21),'reopened'),ready[1]]));
  assert.throws(()=>add(rows.slice(0,1),[ready[0],{...ready[1],name:'private'}]));
});
test('time boundaries, challenge reuse, missing links and rollback are refused',()=>{
  assert.throws(()=>add(rows.slice(0,1),ready,t+100));
  assert.doesNotThrow(()=>add(rows.slice(0,1),ready,t+101));
  assert.throws(()=>add(rows.slice(0,3),h(9)));
  assert.throws(()=>check(verified.slice(0,-1)));
  assert.throws(()=>check(verified.with(3,{...verified[3],data:h(999)})));
  assert.throws(()=>audit(verified,plan,h(101),'compare'));
  assert.throws(()=>check([...verified,verified[5]]));
  assert.throws(()=>check(verified.with(2,{...verified[2],extra:true})));
});
test('never accept stale balances, unrelated transfer or missing original writer',()=>{
  for(const key of ['Credit','Direct','Stake','Rewards','Pending','owner','tokenId','posts']){
    const a={...account,[key]:key==='posts'?[]:'broken'};
    assert.throws(()=>answer(rows,ready[0],{...book,accounts:[a]},{...view,account:a},h(11)));
  }
  const c=[{...changes[0],pending:'0'}];
  assert.throws(()=>answer(rows,ready[0],{...book,changes:c},{...view,changes:c},h(11)));
});
test('reject early release, substitutions, alternate result and swapped openings',()=>{
  assert.throws(()=>reveal(rows,ready[1],held[1]));
  assert.throws(()=>reveal(frozen,ready[0],held[1]));
  assert.throws(()=>add(rows,[answers[0],answers[0]]));
  assert.throws(()=>add(frozen,openings.toReversed()));
  assert.throws(()=>add(frozen,[{...openings[0],mask:h(156)},openings[1]]));
  const other=answer(rows,ready[1],{...book,otherHistory:true},view,h(112));
  const bad=[...rows,add(rows,[answers[0],other.held])];
  assert.throws(()=>add(bad,[openings[0],reveal(bad,ready[1],other)]));
});
