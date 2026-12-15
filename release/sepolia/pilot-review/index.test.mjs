import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {assemble,catalog,identity,tie} from './coverage.mjs';
import {render} from './review.mjs';

const bytes=readFileSync(new URL('checked-peer.json',import.meta.url));
const {raw}=catalog();
const table=assemble();
const file=JSON.stringify(table,null,2)+'\n';
test('frozen report tree, report path bytes, regenerated index and reading copy',()=>{
  identity(process.env.CAW_REPORT_CLONE||fileURLToPath(new URL('../../../',import.meta.url)),Object.values(table.artifacts).filter(row=>row.path));
  assert.equal(createHash('sha256').update(file).digest('hex'),'ec95b69e72f788138982d1c8078d45ccc7bd39c56b9ebdaa1b02660df28d3e9a');
  assert.equal(readFileSync(new URL('REVIEW.md',import.meta.url),'utf8'),render(table));
});
test('coverage follows the actual stage evaluator with zero accepted evidence',()=>{
  assert.equal(table.stage.stage,'PREPARATION');
  assert.deepEqual(table.stage.outstanding,table.coverage.map(r=>r.id));
  assert.equal(table.coverage.length,7);
  assert.equal(table.stage.statementSha256,null);
  for(const row of table.coverage){
    assert.equal(row.status,'INCOMPLETE');
    assert.equal(row.acceptedArtifactSha256,null);
    assert.equal(row.packageSha256,table.stage.packageSha256);
    assert.equal(row.head,table.report);
    assert.ok(row.open && row.independent && row.reviewers && row.next);
  }
  for(const field of ['signingEnabled','broadcastEnabled','walletEnabled','deploymentEnabled'])assert.equal(table.stage[field],false);
  assert.equal(table.claims.approvedWei,'0');
  assert.equal(table.publicAcceptance.filter(r=>r.publicStatus==='NOT_RUN').length,12);
});
test('every open choice keeps the primary passage, effects and scoped evidence',()=>{
  assert.deepEqual(table.choices.map(r=>r.id),Array.from({length:14},(_,i)=>String(i+1).padStart(2,'0')));
  for(const r of table.choices){
    for(const k of ['primary','source','current','economics','alternative','authority','objection','recommendation'])assert.ok(r[k]?.trim(),r.id+' '+k);
    assert.equal(r.application,'LOCAL_TRIAL_ONLY');
    assert.equal(r.disposition,'OPEN');
    assert.equal(r.accepted,false);
  }
  for(const r of [...table.coverage,...table.choices]){
    assert.ok(r.evidence.length>=3);
    assert.equal(new Set(r.evidence.map(f=>f.id)).size,r.evidence.length);
    for(const f of r.evidence)assert.equal(f.sha256,table.artifacts[f.id].sha256);
  }
});
test('earlier observations, different gas results and skipped work stay visible',()=>{
  assert.equal(table.comparisonOnly.difference,10632);
  assert.equal(table.comparisonOnly.reviewerPrerequisiteFailure,1);
  assert.equal(table.comparisonOnly.reviewerSkipped,8);
  assert.equal(table.comparisonOnly.earlierBuilderObservations,16);
  assert.deepEqual(JSON.parse(bytes).archive.supplementalOpenIn82,{'12332195':'executionGas','12333044':'stateGas'});
});
test('unrelated report, edited primary text or reviewer content and changed outcomes are refused',()=>{
  assert.throws(()=>identity(process.env.CAW_REPORT_CLONE||fileURLToPath(new URL('../../../',import.meta.url)),[{...table.artifacts.plan,blob:table.artifacts.stage.blob}]),/not in reviewed tree/);
  assert.throws(()=>tie(raw,Buffer.concat([bytes,Buffer.from(' ')])),assert.AssertionError);
  for(const id of ['manifest','contract','funded','wallet','manifesto','r2','handoff']){
    const changed=Buffer.concat([raw[id],Buffer.from(' ')]);
    assert.throws(()=>tie({...raw,[id]:changed},bytes),assert.AssertionError,id);
  }
  for(const [item,path,value] of [['recheck','allAbsent',false],['budget','maximumApprovedWei','1'],['asset','ruleAccepted',true]]){
    const changed=Buffer.from(JSON.stringify({...JSON.parse(raw[item]),[path]:value}));
    assert.throws(()=>tie({...raw,[item]:changed},bytes),assert.AssertionError,item);
  }
});
