import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {bindings,check,encode} from './contracts.mjs';

const bytes = readFileSync(new URL('./contracts.json',import.meta.url));
const review = JSON.parse(bytes);
const pins = JSON.parse(readFileSync(new URL('../funded-build.json',import.meta.url)));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('published review covers four linked contracts with the pinned ABI and runtime ranges', () => {
  assert.equal(check(review,bytes),sha(bytes));
  assert.equal(review.chainId,11155111);
  assert.equal(review.status,'BLOCKED');
  assert.equal(review.deploymentEnabled,false);
  assert.deepEqual(review.creationOrder,Object.keys(pins));
  assert.deepEqual(Object.keys(review.contracts),review.creationOrder);
  const earlier = new Set();
  for (const [name,c] of Object.entries(review.contracts)) {
    assert.ok(c.dependsOn.every(dep=>earlier.has(dep)));
    earlier.add(name);
    assert.equal(c.address,null);
    assert.equal(c.deployedRuntimeKeccak256,null);
    assert.equal(c.constructor.encodedBytes, {
      TestCaw:0,CawUsernameRegistration:32,FundedNames:32,FundedWallet:2080
    }[name]);
    assert.ok(c.constructor.inputs.every(input=>input.value===null));
    assert.equal(sha(JSON.stringify(c.abi)),c.abiSha256);
    const immutableReferences = Object.values(c.immutables).flatMap(v=>v.ranges).sort((a,b)=>a.start-b.start);
    const {creationSha256,templateSha256,abiSha256} = c;
    assert.deepEqual({creationSha256,templateSha256,abiSha256,immutableReferences},pins[name]);
  }
});

test('drift in compiler, dependencies, source, ABI, constructor, runtime or gates is rejected', () => {
  for (const alter of [
    m=>m.compiler.soljsonSha256='',
    m=>m.profiles.funded.settings.viaIR=false,
    m=>delete m.sourcesSha256['FundedWallet.sol'],
    m=>m.contracts.FundedWallet.dependsOn.pop(),
    m=>m.contracts.FundedWallet.abi.pop(),
    m=>m.contracts.FundedWallet.constructor.inputs.reverse(),
    m=>m.contracts.FundedWallet.immutables.keyHash.source='domain',
    m=>m.contracts.FundedNames.templateKeccak256='',
    m=>m.contracts.FundedNames.creationSha256='',
    m=>m.contracts.TestCaw.address='0x00',
    m=>m.deploymentEnabled=true
  ]) {
    const changed = structuredClone(review);
    alter(changed);
    assert.throws(()=>check(review,encode(changed)),/drift/);
  }
  assert.throws(()=>check(review,Buffer.concat([bytes,Buffer.from(' ')])),/drift/);
});

test('compiler immutable declarations must be complete, unique and known', () => {
  const vars = new Map([['1',{name:'registry'}],['2',{name:'token'}],['3',{name:'registry'}]]);
  const refs = {1:[{start:666,length:32}],2:[{start:236,length:32}]};
  assert.equal(bindings('FundedNames',refs,vars).token.source,'TestCaw.address');
  assert.throws(()=>bindings('FundedNames',{1:refs[1]},vars),/declarations/);
  assert.throws(()=>bindings('FundedNames',{...refs,3:refs[1]},vars),/declarations/);
  assert.throws(()=>bindings('FundedNames',{...refs,4:refs[2]},vars),/unknown immutable/);
});
