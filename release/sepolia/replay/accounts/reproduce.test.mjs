// These are comparison controls on fixed outputs. Re-execution is a separate command.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcile} from './reproduce.mjs';

const read=base=>JSON.parse(readFileSync(new URL(base,import.meta.url),'utf8'));
const baseline=read('./verified.json');
const cases=read('./local-example.json').cases;
const sample={
  result:'PASS_WITHIN_SCOPE',scope:'HISTORICAL_SEPOLIA_PUBLIC_SAMPLE',currentBalance:false,
  publicFundedAccountVerified:false,signingEnabled:false,number:12337597,
  observationSha256:baseline.source.pin,hash:baseline.checkpoint.descendant.hash
};
const digest=baseline.blocks[0].binarySha256;
test('an independently measured native digest is distinct from execution results',()=>{
  const alt='11'.repeat(32), history=structuredClone(baseline);
  for(const block of history.blocks)block.binarySha256=alt;
  const checked=reconcile(history,baseline,alt,sample,cases);
  assert.equal(checked.ethrex,alt);
  assert.equal(checked.local.counts.matched,352);
  assert.equal(checked.publicFundedAccountVerified,false);
  assert.equal(baseline.blocks[0].binarySha256,digest);
});
for(const [field,edit] of [
  ['native digest',a=>a.history.blocks[1].binarySha256='a'.repeat(64)],
  ['transfer total',a=>a.local.at(-1).accounts[0].after.total='44000.0'],
  ['lost operation',a=>a.local.shift()],
  ['partial counts',a=>a.local[1].counts.slots--],
  ['old epoch',a=>a.local.at(-1).accounts[0].after.epoch='1'],
  ['public claim',a=>a.history.publicFundedAccountVerified=true],
  ['wrong anchor',a=>a.sample.hash=a.history.blocks[0].hash],
  ['wrong height',a=>a.sample.number--],
  ['expired presented as current',a=>a.sample.currentBalance=true],
  ['missing receipt',a=>a.history.blocks[0].receipts.matched--],
  ['ordered reads',a=>a.history.blocks[0].accounts.orderedSha256=digest],
  ['absent block',a=>a.history.blocks.pop()]
]) test('reject combined report with '+field,()=>{
  const a=structuredClone({history:baseline,local:cases,sample});
  edit(a);
  assert.throws(()=>reconcile(a.history,baseline,digest,a.sample,a.local),assert.AssertionError);
});
