import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evidence,reconcileFunding,handoff} from './package.mjs';
import {evaluateStage} from '../review/stage-gate.mjs';
import {inventory} from './inventory.mjs';
const read=f=>JSON.parse(readFileSync(new URL('./results/'+f+'.json',import.meta.url)));

test('source inventory includes the retained primary material, browser and protocol',()=>{
  const x=inventory();
  assert.equal(x.groups.sources.files,7);
  assert.ok(x.groups.sites.files>=153 && x.groups.release.files>360 && x.files>=3472);
  assert.match(x.tree,/^[a-f0-9]{40}$/);
  const stage=evaluateStage(x.sha256);
  assert.equal(stage.stage,'PREPARATION');
  assert.equal(stage.outstanding.length,7);
  assert.equal(stage.deploymentEnabled,false);
});
test('budget, receipts and account projections reconcile, no money approved',()=>{
  const checks=evidence();
  assert.equal(checks.gasCeiling,36156000);
  assert.equal(checks.maxApprovedWei,'0');
  assert.equal(checks.funding.receiptCount,162);
});
for(const [label,edit] of [
  ['nonmatching state',x=>x.delta.after.nonce='1'],
  ['incorrect transaction',x=>x.deposit.index++],
  ['misattributed receipts',x=>x.receiptEngines.push('Ethrex')],
  ['different history',x=>x.receipts.orderedSha256='a'.repeat(64)],
  ['invented independence',x=>x.independentOperatorProven=true],
  ['repeated head',(_,o)=>o.reports[2]=o.reports[1]]
])test('reject '+label,()=>{
  const o=read('offline'),x=read('execution');
  edit(x,o);
  assert.throws(()=>reconcileFunding(o,x));
});

test('same signed transfer keeps six cases and identifies two equal-total composition changes',()=>{
  const terms=handoff(read('handoff'));
  assert.equal(terms.compositionChangedAtEqualTotal,2);
  assert.equal(terms.observations,6);
});

test('do not upgrade a preference to an enforced guarantee or hide changed income',()=>{
  for(const edit of [x=>x.bindingTermsEnforced=true,x=>x.outcomes.pop(),
    x=>x.outcomes[3].bothComponents=true,x=>x.outcomes[5].actual.earned='0',
    x=>x.outcomes[1].withdrawn=x.outcomes[0].withdrawn]){
    const x=read('handoff');edit(x);
    assert.throws(()=>handoff(x));
  }
});
