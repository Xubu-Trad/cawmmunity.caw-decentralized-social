// Reconcile the published decision IDs with the existing independent arithmetic
// and all three local transcripts. Alternative rows are arithmetic only.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {U,prices,charges,predictions} from '../continuity/decisions/reconcile.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
const json=name=>JSON.parse(read('./results/'+name+'.json'));
const sources={
  '../../../sources/primary/manifesto-pinned.md':'066b14262bd29118a8f86d75bece0d5bde96c2b665b1a3b356c3867689094761',
  '../../../sources/primary/r2-message.txt':'2a77d034354b3ee698dd0266f93dfd5627e033cb8f79ec891498b80b7eab0e52',
  '../review/rules-v1.md':'2411566ff23fb657e1a229b1ad0eaa05b601198254e007e701307df25de86226',
  '../review/acceptance.md':'2bb56a65f8a380406ee8fe9c1dec0056a8f42edd52c21c9719f440fcfb76a0d2'
};
const whole=v=>{
  assert.equal(v%U,0n);
  assert.ok(v>=0n && v/U<=BigInt(Number.MAX_SAFE_INTEGER));
  return Number(v/U);
};
const numbers=[21,24,25,26,27,28,31,32,33];
export function checkThree(t) {
  const {rows,direct,rewards,received}=predictions();
  assert.equal(t.submittedPublicly,0);
  assert.equal(t.independentPeople,0);
  assert.equal(t.originalStoppedBeforeReplay,true);
  assert.equal(t.replicaSigners,0);
  assert.equal(t.publicAcceptance,'NOT_RUN');
  assert.deepEqual(t.wholeTestTokens,rows.map(([, ...values],i)=>[numbers[i],...values.map(whole)]));
  assert.deepEqual(t.B,{direct:whole(direct),staking:whole(rewards),paidToC:whole(received),remaining:0});
  assert.equal(t.verifiedTxAndReceiptRoots,33);
  assert.equal(t.matchingStateRoots,33);
  assert.equal(t.orderedEventsReexecutedByGeth,true);
  assert.equal(t.verifiedLogs,50);
  assert.equal(t.endAccountProofs,3);
  assert.equal(t.extraStorageWords,25);
  assert.deepEqual(t.recovered,{names:3,posts:4,links:3,rejections:[29,30],moves:1,missingTransfer:'REJECTED',
    missingStateProof:'REJECTED',otherAnchor:'REJECTED',repeatedFromReplica:true});
  assert.equal(t.quote.length,33);
  for (const [i,r] of t.quote.entries()){
    assert.equal(r.block,i+1);
    assert.equal(r.ok,![29,30].includes(r.block));
    assert.ok(r.charged>0 && r.peak>=r.charged && r.checkedLimit>=r.peak);
  }
  return t.wholeTestTokens;
}

// Hold registration, follow, stakes and order fixed. A reacts to B before
// the transfer. B and C each receive half the eligible pool. An external
// OP payout leaves custody immediately and cannot travel with the name.
export function modelReactions(likeFull,recawFull,toWriter=false) {
  assert.ok([likeFull,recawFull,toWriter].every(v=>typeof v==='boolean'));
  const like=charges.like,recaw=charges.recaw;
  const gross=whole(like.gross+recaw.gross);
  const direct=whole((likeFull?like.gross:like.direct)+(recawFull?recaw.gross:recaw.direct));
  const pool=gross-direct;
  const external=toWriter?direct:0;
  const stake=100,initial=80000;
  const posts=whole(charges.publish.gross);
  const follow=whole(charges.follow.gross);
  const followDirect=whole(charges.follow.direct);
  const share=(follow-followDirect+pool)/2;
  // The first three posts cancel between equal stakers.
  const a=initial-stake-follow-gross;
  const b=initial-stake+followDirect+direct-external+share;
  const c=initial-stake+share;
  assert.equal(a+b+c+3*stake+external,3*initial);
  const withdraw=b+posts/2+stake;
  const remaining=a-posts+c+posts/2+2*stake;
  assert.equal(remaining+withdraw+external,3*initial);
  return {likeFull,recawFull,toWriter,gross,direct,pool,external,
    creditAtHandoff:b,stakeAtHandoff:stake,otherNameAtHandoff:c,
    withdraw,remaining,modelOnly:likeFull||recawFull||toWriter};
}
export function decisions() {
  for(const [f,h] of Object.entries(sources))assert.equal(sha(read(f)),h,f);
  const decisions=read('../review/rules-v1.md').toString().split('\n')
    .map(x=>x.match(/^\| (\d{2}) · ([^|]+) \|/)).filter(Boolean)
    .map(([,id,reference])=>({id,reference,status:'OPEN'}));
  assert.deepEqual(decisions.map(x=>+x.id),Array.from({length:14},(_,i)=>i+1));
  const acceptance=read('../review/acceptance.md').toString().split('### Expected results')[0]
    .split('\n').map(x=>x.match(/^(\d+)\. \*\*([^.]+)\.\*\*/)).filter(Boolean)
    .map(([,id,label])=>({id:+id,label,publicStatus:'NOT_RUN'}));
  assert.deepEqual(acceptance.map(x=>x.id),Array.from({length:12},(_,i)=>i+1));
  const table=[1,2,3].map(i=>checkThree(json('three'+i)));
  const asset=json('asset');
  assert.deepEqual(asset.behavior.tiersCheckedWholeCAW,prices.map(whole));
  assert.equal(asset.behavior.supplyAfter,asset.facts.supply);
  assert.equal(asset.behavior.delegatedZeroRejected,true);
  const alternatives=[];
  for (const toWriter of [false,true])for(const r of [false,true])for(const l of [false,true])
    alternatives.push(modelReactions(l,r,toWriter));
  const trial=alternatives[0];
  for(const t of table){
    assert.equal(t[5][2],trial.creditAtHandoff);
    assert.equal(t[5][3],trial.otherNameAtHandoff);
    assert.equal(t[7][2],trial.withdraw);
    assert.equal(t[8][5],trial.remaining);
  }
  return {schema:'caw-review-questions/1',sources,decisions,acceptance,consensus:false,
    registration:'ZERO_REVERTS_FIXED_SUPPLY',units:'whole tCAW',localRuns:table.length,alternatives};
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(decisions(),null,2));
