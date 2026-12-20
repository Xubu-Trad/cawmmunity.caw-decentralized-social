import assert from 'node:assert/strict';
import test from 'node:test';
import {inputs,mayCollect,gapCheck,pairCheck,bridge} from './bridge.mjs';

const genesis=1655733600;
const time=s=>genesis+12*s;
const id=n=>n.toString(16).padStart(64,'0');
const args=['externally-chosen','history','one',id(1),'two',id(2),'three',id(3),id(13),
  'four',id(4),id(14),'five',id(5),id(15)];
const tail=['six',id(6),'seven',id(7),id(17)];
const read=['verify','panda',...args,...tail];
const slot=11811872, later=11833568;
const base={observedAt:time(slot)+812,signedSlot:slot,signatureSlot:slot+65};
const choice={slot,root:'0x'+id(40),child:12353431};
const first={prior:{root:choice.root,slot},execution:12373644,
  priorRoute:[12373644,12365453,12357262,12353431],verifiedAncestry:true,
  observedAt:time(later)+820,signaturesAgree:true,checkpoint:later,signedSlot:later,
  signedRoot:'0x'+id(41),signatureSlot:later+65,
  rotations:[1441,1442,1443].map(from=>({from,to:from+1}))};
const s=later+32;
const pair={earlierSlot:later,earlierRoot:first.signedRoot,slot:s,observedAt:time(s)+830,
  proofs:4,readersAgree:true,scope:'RECENT_RELATIVE_TO_CALLER_ROOT'};

test('require the entire prefix and exactly one independently pinned recovery pair',()=>{
  assert.equal(inputs(read).digests.length,11);
  for(let i=0;i<read.length;i++)assert.throws(()=>inputs(read.toSpliced(i,1)));
  assert.throws(()=>inputs([...read,'ignored']));
  for(const i of [3,5,7,8,10,11,13,14])assert.throws(()=>inputs(read.with(-1,args[i])));
  assert.throws(()=>inputs(read.with(-3,'five')));
  assert.throws(()=>inputs(read.with(-2,id(6))));
  assert.throws(()=>inputs(read.with(-1,'X'.repeat(64))));
});

test('offline calls cannot specify a fallback URL or an implicit next directory',async()=>{
  assert.equal(inputs(read.with(0,'current')).online,false);
  await assert.rejects(bridge(read.with(1,'https://provider.invalid')));
  await assert.rejects(bridge(read.with(0,'--online')));
  assert.equal(inputs(['--gap','panda','new',...args]).online,true);
  assert.throws(()=>inputs(['--gap','tenderly','new',...args]));
  assert.throws(()=>inputs(['--follow','panda','one',...args,'six',id(6)]));
  assert.equal(inputs(['--follow','tenderly','new',...args,'six',id(6)]).fresh,'new');
});

test('offline time and live collection have different rules',()=>{
  mayCollect(slot,base.observedAt,time(slot+4*8192)-1);
  assert.throws(()=>mayCollect(slot,base.observedAt,time(slot+4*8192)));
  assert.throws(()=>mayCollect(slot,base.observedAt,base.observedAt-1));
  assert.throws(()=>mayCollect(slot,time(slot)-1,time(slot)));
});

test('an outage must be covered by each expected intermediate header',()=>{
  gapCheck(base,choice,first);
  for(const priorRoute of [[],[12373644,12353431],[12373644,12357262,12353431],
    [12373644,12365452,12357262,12353431],[12373644,12365453,12357262,12353432],
    [...first.priorRoute,choice.child]]){
    assert.throws(()=>gapCheck(base,choice,{...first,priorRoute}));
  }
});

test('late signatures, retimed observations and committee discontinuities cannot patch a missing link',()=>{
  for(const edits of [{rotations:first.rotations.slice(1)},
    {rotations:first.rotations.toReversed()},{observedAt:time(later)+3601},
    {observedAt:time(later)-1},{signatureSlot:first.signedSlot},{prior:{...first.prior,slot:slot+32}},
    {prior:{...first.prior,root:first.signedRoot}},{verifiedAncestry:false},{signaturesAgree:false}]){
    assert.throws(()=>gapCheck(base,choice,{...first,...edits}));
  }
});

test('two sources must corroborate the exact earlier signed root at a later point',()=>{
  pairCheck(first,pair,'current',time(s)+3600);
  for(const edits of [{proofs:2},{earlierRoot:choice.root},{earlierSlot:slot},{readersAgree:false},
    {observedAt:first.observedAt},{slot:later},{observedAt:time(s)+3601}]){
    assert.throws(()=>pairCheck(first,{...pair,...edits},'current',time(s)+3600));
  }
});

test('a historical success cannot become current after a restart or one second beyond the limit',()=>{
  const old={...pair,scope:'HISTORICAL_ONLY'};
  pairCheck(first,old,'verify',time(s)+7200);
  assert.throws(()=>pairCheck(first,old,'current',time(s)+900));
  assert.throws(()=>pairCheck(first,pair,'current',time(s)+3601));
  assert.throws(()=>pairCheck(first,pair,'verify',time(s)+900));
  assert.throws(()=>pairCheck(first,pair,'--follow',pair.observedAt-1));
});
