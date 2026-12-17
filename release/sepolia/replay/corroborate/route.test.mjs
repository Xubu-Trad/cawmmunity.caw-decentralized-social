// Exercise policy bindings offline. No network or profiles to recover.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {route,executionChoice,selector} from './route.mjs';
import {replaceRoute} from './replacement.mjs';

const policy=JSON.parse(readFileSync(new URL('source.json',import.meta.url)));
const alt='https://sepolia.gateway.tenderly.co';

test('no switch by default, even on the fifth checkpoint',()=>{
  for(let n=1;n<=5;n++){
    assert.equal(executionChoice(policy,n),policy);
    assert.equal(route(n).mode,'--window');
    assert.equal(route(n).schema,'caw/sepolia/two-rings/1');
    assert.deepEqual(route(n).providers,['publicnode','panda']);
    assert.equal(selector({selector:'0x100'},route(n)),'0x100');
  }
});

for (const from of [2,3,4,5])test('preserve all trust and time parameters at checkpoint '+from,()=>{
  const saved=structuredClone(policy);
  for(let n=1;n<=5;n++){
    const next=executionChoice(policy,n,from);
    assert.deepEqual(next,n<from?saved:{...saved,execution:alt});
    assert.deepEqual(policy,saved);
    const expected=route(n,from);
    if(n<from)assert.equal(expected,route(n));
    else{
      assert.deepEqual(expected.providers,['publicnode','tenderly']);
      assert.equal(expected.mode,'--window-tenderly');
      assert.notEqual(expected.schema,route(n).schema);
      const hash='0x'+'65'.repeat(32);
      const s={selector:'0xff',current:{parentHash:hash}};
      assert.deepEqual(selector(s,expected),{blockHash:hash,requireCanonical:true});
    }
  }
});

test('refuse misplaced ordinals, coerced schedule values and mutable provider lists',()=>{
  for(const invalid of [null,false,0,-1,1.2,6,'5',[],NaN,Infinity]){
    assert.throws(()=>route(invalid,5));
    assert.throws(()=>route(5,invalid));
  }
  assert.throws(()=>route(4,1));
  assert.throws(()=>{route(4).providers[1]='test'});
  assert.throws(()=>{route(5,3).byHash=false});
});
test('refuse unexpected route and duplicated archive or authority',()=>{
  for(const field of ['execution','archive','consensus'])
    assert.throws(()=>executionChoice({...policy,[field]:alt},5,5));
  const p=structuredClone(policy);
  p.authorities[1].origin=alt;
  assert.throws(()=>executionChoice(p,5,5));
});
test('bad operator choice must fail before any file or network access',async()=>{
  for(const first of ['0','1','6','5.0','05','+5',{},undefined])
    await assert.rejects(replaceRoute([first,'--online']),/first replacement/);
  await assert.rejects(replaceRoute(['5','retained---online']),/mode/);
  await assert.rejects(replaceRoute(['5','verify','1'.repeat(64),'policy','history','a','2'.repeat(64),'b','3'.repeat(64)]),/unused replacement/);
});
