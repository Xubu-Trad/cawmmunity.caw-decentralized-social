import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bracket,firstPost,handoff,unit,split,comparison} from './timing.mjs';

test('one adjacent block already meets a one block wait, delaying exit does not redistribute',()=>{
  const a=bracket();
  assert.equal(a.olderGets,'29850746268656716417');
  assert.equal(a.newerGets,'5970149253731343283583');
  assert.equal(bracket({left:'newer'}).newerGets,String(BigInt(a.newerGets)-1n));
  assert.equal(bracket({warm:1}).newerGets,a.newerGets);
  assert.equal(bracket({warm:1,enter:11}).newerGets,'0');
  assert.equal(bracket({warm:2}).newerGets,'0');
  assert.equal(bracket({warm:2,pay:12,exit:13}).newerGets,a.newerGets);
  const lock=bracket({hold:3});
  assert.equal(lock.newerGets,a.newerGets);
  assert.equal(lock.principalStillStaked,lock.newerStake);
  assert.equal(bracket({hold:3,exit:13}).principalStillStaked,'0');
});

test('two eligible stakes always conserve the charge, both leaf orders and all age boundaries',()=>{
  for(let pay=10;pay<=14;pay++)for(let exit=pay;exit<=15;exit++)
    for(let warm=0;warm<6;warm++)for(let hold=0;hold<6;hold++)
      for(const left of ['older','newer']){
        const r=bracket({pay,exit,hold,warm,left});
        assert.equal(r.exitAllowed,exit>=10+hold);
        assert.equal(r.eligible,pay>=10+warm);
        assert.equal(BigInt(r.olderGets)+BigInt(r.newerGets),6000n*unit);
        assert.equal(BigInt(r.charged)-BigInt(r.followedGets),6000n*unit);
        assert.equal(BigInt(r.principalStillStaked)+BigInt(r.principalReturned),20000n*unit);
      }
});

test('carried integer split equals a single distribution while weights remain the same',()=>{
  for(let a=1n;a<=20n;a++)for(let b=1n;b<=20n;b++){
    let left=0n,right=0n,carry=0n;
    for(const fee of [1n,5n,400n*unit,6000n*unit]){
      const next=split(fee,a,b,carry);
      left+=next.left;right+=next.right;carry=next.carry;
      assert.equal(next.left+next.right,fee);
      assert(carry>=0n&&carry<a+b);
    }
    assert.deepEqual({left,right,carry},split(6400n*unit+6n,a,b));
  }
});

test('deferred first post can leave an indefinite reserve or give the next controller everything',()=>{
  for(const rule of ['reject','defer'])for(const later of ['absent','same-owner','unrelated']){
    const x=firstPost(rule,later);
    assert.equal(x.published,rule==='defer');
    assert.equal(BigInt(x.charged),x.published?5000n*unit:0n);
    assert.equal(BigInt(x.nextGets)+BigInt(x.stillReserved),BigInt(x.charged));
    assert.equal(x.nextGets,later==='unrelated'?x.charged:'0');
    assert.equal(x.operatorGets,'0');
  }
});

test('the transfer shifts control once, an optional sale check compares credit AND stake at settlement',()=>{
  assert.equal(handoff().newControllerLiquid,String(74200n*unit));
  assert.equal(handoff({withdrawn:74200n*unit}).newControllerLiquid,'0');
  for(const stake of [0n,20n*unit])for(const withdrawn of [0n,1n,74200n*unit])
    for(const expectedStake of [0n,20n*unit])for(const expectedLiquid of [0n,74200n*unit]){
      const h=handoff({stake,withdrawn,expectedStake,expectedLiquid});
      assert.equal(h.accept,stake>=expectedStake&&74200n*unit-withdrawn>=expectedLiquid);
      assert.equal(BigInt(h.oldControllerRetains)+BigInt(h.newControllerLiquid)+BigInt(h.newControllerStaked),
        74200n*unit+stake);
    }
});

test('reject ill-defined examples, inconsistent quantities and arithmetic outside the model',()=>{
  for(const options of [{enter:-1},{exit:10},{warm:1.5},{pay:0},{old:0n},{recent:20},{left:'unknown'}])
    assert.throws(()=>bracket(options));
  assert.throws(()=>split(1n,0n,0n));
  assert.throws(()=>split(2n,1n,1n,2n));
  assert.throws(()=>split(2n,1n<<127n,1n<<127n));
  assert.throws(()=>handoff({withdrawn:74200n*unit+1n}));
  assert.throws(()=>firstPost('tip','absent'));
  assert.throws(()=>firstPost('defer','operator'));
});

test('checked in counterfactuals reproduce exactly without changing any decision',()=>{
  const report=comparison();
  assert.deepEqual(report,JSON.parse(readFileSync(new URL('timing.json',import.meta.url))));
  for(const k of ['executedOnChain','communityAgreementEstablished','marketplaceImplemented','releaseAuthorized'])
    assert.equal(report[k],false);
});
