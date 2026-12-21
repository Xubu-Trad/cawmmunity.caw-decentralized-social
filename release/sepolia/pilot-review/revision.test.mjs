import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {assemble} from './coverage.mjs';
import {collect,compare,gitReader,pins,verifyComment} from './revision-check.mjs';

const folder=process.env.CAW_REPORT_CLONE||fileURLToPath(new URL('../../../',import.meta.url));
const reader=gitReader(folder);
const frozen=readFileSync(new URL('./limits/grants.json',import.meta.url));
const evidence=assemble();
const study=collect(reader);
test('pinned seven comparisons and real evaluator',()=>{
  const {budgets,closingRecovery}=compare(evidence,study.data,frozen);
  assert.equal(Object.values(study.changes).reduce((s,n)=>s+n,0),63);
  assert.deepEqual(budgets.slice(-2),[
    ['50000000000','692200000000000000','1685200000000000000','1804900000000000000'],
    ['100000000000','-1115600000000000000','3370400000000000000','3609800000000000000']
  ]);
  assert.equal(closingRecovery,'111000000000000000000000');
  for(const k of ['signingEnabled','deploymentEnabled','broadcastEnabled','walletEnabled'])
    assert.equal(evidence.stage[k],false);
});
test('the review list and public comment are not replaceable',()=>{
  assert.throws(()=>pins(Buffer.from(JSON.stringify(pins()))),/comparison list changed/);
  const {comment,account}=pins().q10Response;
  assert.throws(()=>verifyComment({id:comment,user:{login:account},body:'changed'}),assert.AssertionError);
});
test('different parents, incomplete sets or changed source bytes are refused',()=>{
  for(const overrides of [
    {identify:rev=>reader.identify(rev).split(' ').slice(0,2).join(' ')},
    {changes:(a,b)=>reader.changes(a,b).slice(1)},
    {read:(rev,f)=>Buffer.concat([reader.read(rev,f),Buffer.of(1)])}
  ])assert.throws(()=>collect({...reader,...overrides}),assert.AssertionError);
});
test('the accounting exercise and original baseline stay bound to exact bytes',()=>{
  assert.throws(()=>compare({...evidence,source:'updated'},study.data,frozen),/unchanged #82/);
  assert.throws(()=>compare(evidence,study.data,Buffer.concat([frozen,Buffer.of(10)])),assert.AssertionError);
});
for(const [title,change]of [
  ['wrong contract input',d=>{d[83]['results.json'].fourSha256='replacement'}],
  ['unreviewed consent transfer',d=>{d[89]['expected.json'].observations.pop()}],
  ['conflating prior payment approval with cancellation',d=>{d[89]['expected.json'].clearance[0].allowanceSurvivedCancellation=false}],
  ['conditional finality called independent',d=>{d[87]['history.json'].initialTrustEstablished=true}],
  ['synthetic results called actual public sends',d=>{d[87]['expected.json'].publicTransactions=1}],
  ['incorrect budget',d=>{d[87]['expected.json'].costModel.cases[1].separatelyAvailablePerSponsorWei='1'}],
  ['extra linked edge',d=>{d[85]['result.json'].carriedTransitions++}],
  ['earlier gas result called reviewed',d=>{d[86]['checked-peer.json'].archive.externalReviewOfNewGasCheck=true}],
  ['silent repeat after a missing response',d=>{d[88]['expected.json'].stages.before.earlierSearch.resend=true}],
  ['historical earnings counted as credit',d=>{d[88]['expected.json'].stages.after.snapshots.at(-1).credit='13400000000000000000000'}],
  ['calling a sink transfer a supply reduction',d=>{d[90]['expected.json'].result.names.tiers[0].supplyChange='-1'}]
])test(title,()=>{
  const copy=structuredClone(study.data);
  change(copy);
  assert.throws(()=>compare(evidence,copy,frozen),assert.AssertionError);
});
