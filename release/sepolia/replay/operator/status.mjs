// A consistency check for the disclosed gaps. Deliberately accepts no approvals.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {evaluateStage,requirements} from '../../review/stage-gate.mjs';

const digest=data=>createHash('sha256').update(data).digest('hex');
const read=name=>readFileSync(new URL(name,import.meta.url));
const pilotBytes=read('../../pilot/manifest.json');
const reviewBytes=read('../../review/manifest.json');
const candidate=JSON.parse(read('../../candidate.json'));
const pilot=JSON.parse(pilotBytes),review=JSON.parse(reviewBytes);
assert.equal(digest(pilotBytes),'0ad68d951098761d927c2e2199b5ec70d46592c5e9f72b322f8788073585618b');
assert.equal(candidate.status,'BLOCKED');
assert.equal(candidate.chainId,'0xaa36a7');
assert.equal(pilot.chainId,11155111);
assert.equal(review.chainId,11155111);
assert.equal(pilot.publicAcceptance,'0/12 NOT_RUN');
assert.equal(pilot.decisions,'14_OPEN');
assert.equal(pilot.checks.maxApprovedWei,'0');
assert.equal(pilot.independentReview,'PENDING');
assert.equal(review.independentReview,'PENDING');
assert.equal(review.publicDeployment,'BLOCKED');
assert.equal(pilot.checks.handoff.bindingTermsEnforced,false);
for(const k of ['publication','deploy','signatureRequested','broadcast'])assert.equal(pilot[k],false);
for(const k of ['deploymentEnabled','walletEnabled','signingEnabled','broadcastEnabled']){
  assert.equal(candidate[k],false);
  assert.equal(review[k],false);
}
assert.deepEqual(candidate.rpcUrls,[]);
assert.deepEqual(candidate.blockers,[
  'CANDIDATE_REVIEW_PENDING','PUBLIC_CLIENT_AND_CHECKPOINT_PENDING','INDEPENDENT_REPLAY_PENDING',
  'PUBLIC_DECISIONS_PENDING','PUBLIC_DEPLOYMENT_MISSING'
]);
const record=evaluateStage(digest(reviewBytes));
assert.equal(record.stage,'PREPARATION');
assert.equal(record.nextStage,'REVIEWED_CANDIDATE');
assert.equal(record.outstanding.length,7);
assert.deepEqual(record.outstanding,requirements.REVIEWED_CANDIDATE);
const body=read('EVIDENCE.md').toString('utf8');
const ids=[...body.matchAll(/^\| (\d\d) \|/gm)].map(x=>x[1]);
assert.deepEqual(ids,Array.from({length:14},(_,i)=>String(i+1).padStart(2,'0')));
const rows=[...body.matchAll(/^\| ([a-zA-Z]+) \| (.+)$/gm)].filter(m=>m[0].split('|').length===8&&m[1]!=='Requirement');
assert.deepEqual(rows.map(m=>m[1]),record.outstanding);
const seen=new Set();
const requires=rows.map(([,requirement,content])=>{
  const cells=content.slice(0,-1).split('|').map(s=>s.trim());
  assert.equal(cells.length,5);
  assert.ok(cells.every(x=>x.length>10));
  const artifacts={};
  for(const [,target] of content.matchAll(/\]\(([a-zA-Z0-9.\-_/]+)\)/g)){
    const path=new URL(target,import.meta.url);
    assert.ok(path.href.startsWith(new URL('../../../../',import.meta.url).href));
    artifacts[target]=digest(readFileSync(path));
    seen.add(target);
  }
  assert.ok(Object.keys(artifacts).length>0);
  return {requirement,reviewer:cells[2],status:'OPEN',artifacts};
});
console.log(JSON.stringify({...record,pilotManifestSha256:digest(pilotBytes),chainId:pilot.chainId,
  blockers:candidate.blockers,independentReview:review.independentReview,
  currentCandidateSha256:digest(read('../../candidate.json')),evidenceTableSha256:digest(body),
  decisions:ids.length,decisionStatus:pilot.decisions,checkedReferences:seen.size,
  publicExercises:pilot.publicAcceptance,approvedExpenditureWei:pilot.checks.maxApprovedWei,
  historicalExercisesCounted:0,requires},null,2));
