import assert from 'node:assert/strict';
import test from 'node:test';
import {options,contiguous,finish} from './resume-gap.mjs';
import {recentGroups} from './witness.mjs';
import {gapCheck} from './bridge.mjs';
import {checkedPrefix} from './continue.mjs';

const k=i=>i.toString(16).padStart(64,'0');
const old=['--','verify','8','tenderly','policy','rotation files','one',k(1),
  'two',k(2),'three',k(3),k(31),'four',k(4),k(41),'five',k(5),k(51),
  'six',k(6),'seven',k(7),k(71),'eight',k(8),k(81)];
const one=['nine',k(9),'ten',k(10),k(101)];
const v=['verify',...one,...old];

test('reopen exact paired prefix and require a separate post-gap pair',()=>{
  const a=options(['--gap','nine',...old]);
  assert.equal(a.previous,8);
  assert.equal(a.gap.fresh,true);
  assert.equal(a.pairs.length,0);
  assert.equal(options(['--pair','ten','nine',k(9),...old]).pairs[0].fresh,true);
  const b=options(v);
  assert.equal(b.pairs[0].fingerprint,k(10));
  assert.equal(b.gap.fingerprint,k(9));
  const c=options(['current',...one,'eleven',k(11),k(111),...old]);
  assert.equal(c.pairs[1].proof,k(111));
  for(const bad of [['current','nine',k(9),...old],v.slice(0,-1),v.with(8,'9'),
      v.with(7,'current'),v.with(0,'--online'),[...v,'--'],['--gap','unused',...one,...old],
      ['--pair','twelve',...one,'eleven',k(11),...old],
      ['--pair','fourteen',...one,'eleven',k(11),k(111),'twelve',k(12),k(121),
        'thirteen',k(13),k(131),...old]])assert.throws(()=>options(bad));
  assert.throws(()=>checkedPrefix(['--online']));assert.throws(()=>checkedPrefix(['current']));
});
test('reject path aliases, copied pins, malformed values and substituted inputs',()=>{
  for(const dir of ['one','two','three','four','five','six','seven','eight','ten'])
    assert.throws(()=>options(v.with(1,'a/../'+dir)));
  for(const pin of [k(1),k(31),k(6),k(71),k(8),k(81),k(10),k(101),'a'.repeat(63),'',k(255).toUpperCase()])
    assert.throws(()=>options(v.with(2,pin)));
  for(const dir of ['one','nine','./nine',''])
    assert.throws(()=>options(['--pair',dir,'nine',k(9),...old]));
});
test('added contiguous periods are bounded independently of the four-update limit',()=>{
  assert.deepEqual(recentGroups(1440),[]);
  assert.deepEqual(recentGroups(1449),[{start:1440,count:9}]);
  assert.deepEqual(recentGroups(1450),[{start:1440,count:10}]);
  assert.deepEqual(recentGroups(1451),[{start:1440,count:10},{start:1450,count:1}]);
  assert.deepEqual(recentGroups(1460),[{start:1440,count:10},{start:1450,count:10}]);
  for(const n of [1439,1461,NaN,1445.5,'1451'])assert.throws(()=>recentGroups(n));
});
const t=n=>1655733600+12*n;
const prior={signedSlot:11843488,signedRoot:k(9),observedAt:t(11843488)+1200,
  geth:{start:9032384,root:k(1),periods:343},signatureSlot:11843553};
const choice={slot:11843488,root:k(9),child:12382889};
const tip={prior:{slot:choice.slot,root:k(9)},signedSlot:11875552,signatureSlot:11875617,
  signedRoot:k(55),checkpoint:11875552,observedAt:1798241087,
  geth:{...prior.geth,periods:347},verifiedAncestry:true,signaturesAgree:true,
  execution:12412659,priorRoute:[12412659,12404468,12396277,12388086,12382889],
  rotations:[1445,1446,1447,1448].map(n=>({from:n,to:n+1}))};
test('separate historical routes, sender, clock, continuity and committee checks',()=>{
  const at=tip.observedAt+120;
  contiguous(prior,tip,at,true);gapCheck(prior,choice,tip);
  assert.throws(()=>contiguous(prior,tip,at,false));
  for(const delta of [{prior:{...tip.prior,root:k(77)}},{signatureSlot:tip.signatureSlot+10000},
    {geth:{...tip.geth,periods:346}},{geth:{...tip.geth,root:k(66)}},{signaturesAgree:false},
    {verifiedAncestry:false},{observedAt:at+1},{observedAt:t(tip.checkpoint)-1}])
    assert.throws(()=>contiguous(prior,{...tip,...delta},at,true));
  for(const delta of [{rotations:tip.rotations.slice(1)},{priorRoute:tip.priorRoute.toReversed()},
    {rotations:tip.rotations.toReversed()},{priorRoute:tip.priorRoute.with(2,12396278)}])
    assert.throws(()=>gapCheck(prior,choice,{...tip,...delta}));
  const late=t(prior.signedSlot+4*8192);
  assert.throws(()=>contiguous(prior,{...tip,observedAt:late},late,true));
});
test('no stale promotion, future observation, partial proof or unsupported trust scope',()=>{
  const result={proofs:4,readersAgree:true,slot:tip.signedSlot,observedAt:tip.observedAt+1,
    scope:'RECENT_RELATIVE_TO_CALLER_ROOT'};
  const limit=t(result.slot)+1800;
  finish(result,limit,true);
  assert.throws(()=>finish(result,limit+1,true));
  assert.throws(()=>finish(result,result.observedAt-1,true));
  for(const delta of [{proofs:2},{readersAgree:false},{slot:tip.signedSlot+8192},
    {scope:'HISTORICAL_ONLY'},{scope:'TRUSTED'}])
    assert.throws(()=>finish({...result,...delta},limit,true));
  finish({...result,scope:'HISTORICAL_ONLY'},limit+1,false);
});
