import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rights} from './rights.mjs';
const record=()=>JSON.parse(readFileSync(new URL('../review/contracts.json',import.meta.url)));

test('map all writes including both safe transfers and inherited wallet transfer',()=>{
  const a=rights();
  assert.deepEqual(Object.values(a.surface).map(x=>x.writes.length),[4,6,2,4]);
  assert.equal(a.surface.CawUsernameRegistration.writes.filter(w=>w.signature.startsWith('safeTransferFrom(')).length,2);
  assert.ok(a.surface.FundedWallet.writes.some(w=>w.signature.startsWith('transfer(')));
  assert.equal(a.runtimeChecked,false);
});
for(const [label,change] of [
  ['different dependencies',c=>c.FundedNames.dependsOn.pop()],
  ['wrong token binding',c=>c.FundedWallet.immutables.CAW.source='registry'],
  ['wrong constructor',c=>c.FundedNames.constructor.inputs[0].source='TestCaw.address'],
  ['new write',c=>c.TestCaw.abi.push({type:'function',name:'other',inputs:[],outputs:[],stateMutability:'nonpayable'})],
  ['absent inherited method',c=>c.FundedWallet.abi=c.FundedWallet.abi.filter(x=>x.name!=='transfer')],
  ['unexpected receiver',c=>c.FundedWallet.abi.push({type:'receive',stateMutability:'payable'})],
  ['changed mutability',c=>c.CawUsernameRegistration.abi.find(x=>x.name==='transferFrom').stateMutability='payable']
])test('review required for '+label,()=>{
  const v=record();
  change(v.contracts);
  assert.throws(()=>rights(v),assert.AssertionError);
});
