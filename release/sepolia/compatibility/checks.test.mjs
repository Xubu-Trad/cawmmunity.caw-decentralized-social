import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {localInputs,roles} from './rehearse.mjs';
import {advisory,unpack,headerPin} from './historical.mjs';
import {observations,usable} from './observe.mjs';
import {evaluate} from '../pilot/preflight.mjs';
import {accountTip} from '../pilot/funding.mjs';
const get=n=>JSON.parse(readFileSync(new URL(n,import.meta.url)));
const {b,report,header}=localInputs();
const expected=get('expected.json');

test('one historical header, a different advisory block, no present trust',()=>{
  assert.deepEqual(usable(header,report.checkTime),report.signed);
  assert.equal(header.hash,headerPin);
  assert.notEqual(advisory().hash,headerPin);
  assert.throws(()=>usable({...header,gasLimit:'0x10000000'},report.checkTime));
  assert.throws(()=>usable(header,report.signed.timestamp+2401));
  assert.throws(()=>usable(header,report.signed.timestamp-1));
  const old={descendant:{block:report.signed.block,hash:headerPin},
    completedAt:report.checkTime,observedAt:report.checkTime};
  assert.throws(()=>accountTip(old,header,true,report.checkTime+3601),/new checkpoint/);
});
test('header agreement is advisory even when successful',async()=>{
  const sample=get('headers.json');
  assert.deepEqual(advisory(sample),report.priorAdvisoryOnly);
  for(const mutate of [
    x=>x.aligned[0].header.stateRoot=header.stateRoot,
    x=>x.initial[1].id=x.initial[0].id,
    x=>x.aligned.pop(),
    x=>x.aligned[2].tag='latest',
    x=>x.authenticatedFinality=true,
    x=>x.authorizesDeployment=true,
    x=>x.approvedWei='1',
    x=>x.genesis=headerPin
  ]){
    const copy=structuredClone(sample);mutate(copy);
    assert.throws(()=>advisory(copy));
  }
  const lost=await observations(()=>async()=>{throw Error('unavailable')},()=>sample.initial[0].observedAt);
  assert.equal(lost.result,'INCOMPLETE');
  assert.equal(lost.authorizesDeployment,false);
  assert.equal(lost.initial.every(x=>x.unavailable),true);
});
test('lost provider and stale peer cannot be outvoted',async()=>{
  const {initial,genesis}=get('headers.json');
  for(const mode of ['lost','stale','other']){
    const result=await observations(id=>async(method,[tag])=>{
      if(method==='eth_chainId')return '0xaa36a7';
      if(tag==='0x0')return {number:'0x0',hash:genesis};
      if(id==='panda'){
        if(mode==='lost')throw Error('offline');
        if(mode==='stale')return {...header,timestamp:'0x0'};
        if(mode==='other')return header;
      }
      return initial[0].header;
    },()=>report.checkTime);
    assert.equal(result.result,'INCOMPLETE');
    assert.equal(result.independentOperators,false);
  }
});
test('archive integrity and exact account proofs for both reads',()=>{
  const data=unpack();
  const damaged=readFileSync(new URL('observation.b64',import.meta.url));
  damaged[10]^=1;
  assert.throws(()=>unpack(damaged));
  const tip={hash:headerPin,number:report.signed.block,stateRoot:header.stateRoot,timestamp:report.signed.timestamp};
  for(const id of ['panda','tenderly']){
    const original=JSON.parse(data[id+'.json']);
    const state=evaluate(tip,original);
    assert.equal(state.wei,report.knownAccountWei);
    assert.ok(state.allAbsent&&state.nonce==='0');
    for(const mutate of [
      x=>x.balance='0x1',x=>x.nonce='0x1',x=>x.block=advisory().hash,
      x=>x.proofs.pop(), x=>x.proofs[0].accountProof.shift(),
      x=>x.proofs[1].accountProof.pop(),x=>x.proofs.reverse(),
      x=>x.proofs[2].address=x.proofs[3].address
    ]){
      const row=structuredClone(original);mutate(row);
      assert.throws(()=>evaluate(tip,row));
    }
  }
});
test('budgets conserve 29 operations without counting an alternative sponsor twice',()=>{
  const costs=roles(b,report);
  assert.deepEqual(costs,expected.costModel);
  for(const c of costs.cases){
    const sum=c.roles.reduce((n,v)=>n+BigInt(v.maximumWei),0n);
    assert.equal(sum,BigInt(c.oneTrialOnlyWei));
    assert.equal(sum,115523000n*BigInt(c.assumedWeiPerGas));
    assert.equal(BigInt(c.bothSponsorsStandbyWei),2n*BigInt(c.separatelyAvailablePerSponsorWei));
    assert.equal(BigInt(report.knownAccountWei)-BigInt(c.roles[0].maximumWei),BigInt(c.coreReserveAfterWei));
  }
  assert.equal(costs.cases[2].separatelyAvailablePerSponsorWei,'1804900000000000000');
  assert.equal(costs.cases[3].coreReserveAfterWei,'-1115600000000000000');
  const changed=structuredClone(b);
  changed.costs.peer.limit++;
  assert.throws(()=>roles(changed,report));
});
test('two creations need post-Osaka gas separation at the proposed limits',()=>{
  const {creations,observedRules:r}=expected;
  assert.deepEqual(creations.map(c=>c.BeforeAmsterdam),[true,true,false,false]);
  assert.equal(r.forkActivation,1655733600+12*11296768);
  assert.ok(creations.every(c=>c.AfterAmsterdam&&c.InitBytes<=r.initCap&&c.RuntimeBytes<=r.runtimeCap));
  assert.equal(r.headerGasLimit-r.headerGasUsed,r.blockSlackLowerBound);
  assert.equal(r.blockSlackLowerBound-r.allFourReservation,676948);
  assert.ok(report.priorAdvisoryOnly.gasLimit-report.priorAdvisoryOnly.gasUsed<r.coreReservation);
  assert.equal(r.inclusionProven,false);
  assert.equal(r.testTokenOnFixture,'TEST_CHAIN_ONLY');
});
