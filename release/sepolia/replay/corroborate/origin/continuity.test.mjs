import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {continuity,advance,anchors,freshness,throughPrevious} from './continuity.mjs';
import {encode,open,store,stamp} from './collect.mjs';
import {record,snapshot} from './operator-fixture.mjs';

const here=k=>fileURLToPath(new URL(k,import.meta.url));
const base=here('corroboration');
const result=open(join(base,'historical.json'),'2016fbf98ac2b50b411ab5689ca6ef9e40161063178f02146fc01a9cf2379c20');
const p=result.inputs;
const args=['15',here('origins.json'),p.policyPin,here('header-source.json'),p.headerPin,
  here('renewal'),p.prior,base,p.observation,p.header,p.beaconProof,p.parents,'-',p.anchor];
const src=open(join(base,'origin.json'),p.observation);
const early=open(join(base,'short.json'),p.beaconProof);
const evidence=open(join(base,'carry.json'),p.anchor);
const {previous,point,head}=result;
const signed={finalizedSlot:head.signedSlot,finalizedBeaconRoot:head.signedRoot,
  signatureSlot:head.signatureSlot,executionBlock:head.height,executionHash:head.head,stateRoot:point.stateRoot};
const old=open(here('renewal/when-recent.json'),p.prior);
const previousProof=open(here('renewal/later.json'),old.beaconProof);

test('reopen both signed paths, not the claimed receipt, under the exact prior pins',async()=>{
  const x=await continuity(['sample','historical',...args]);
  assert.deepEqual(x,result);
  assert.deepEqual(x.observers,[]);
  assert(x.verifiedByEarlierCommitteePath&&x.earlierBeaconAndExecutionProved&&
    !x.independentCustody&&!x.initialTrustEstablished&&!x.signingEnabled);
  assert.equal(x.path.headers,60);
  assert.equal(x.path.skippedSlots,5);
  assert.equal(x.head.height-x.previous.height,603);
  assert.equal(x.scope,'HISTORICAL_ONLY');
  assert(!Object.hasOwn(x,'secondsRemainingWithMargin'));
});

test('separate policy, earlier receipt and observer requirements cannot silently disappear',async()=>{
  for(const i of [2,4,6]){
    const bad=[...args];bad[i]='cc'.repeat(32);
    await assert.rejects(continuity(['sample','historical',...bad]));
  }
  await assert.rejects(continuity(['observers','historical',...args]));
  await assert.rejects(continuity(['--collect','historical',...args]));
  await assert.rejects(continuity(['sample','historical',...args,'ignored']));
  await assert.rejects(continuity(['sample','historical','-1',...args.slice(1)]));
});

test('earliest expiry includes the operator margin, clock rollback and old collection fail closed',()=>{
  const check=(now,e,at=evidence.at)=>freshness(point,early.at,at,now,e);
  assert.equal(check(point.expires-15,15),0);
  assert.throws(()=>check(point.expires-14,15));
  assert.throws(()=>check(point.expires+1,0));
  assert.throws(()=>check(evidence.at-1,0));
  assert.throws(()=>check(evidence.at,0,early.at-1));
  for(const margin of [-1,61,0.5,NaN])assert.throws(()=>check(evidence.at,margin));
});

test('reject rollback, competing execution, unsigned substitution and gaps beyond the two rings',()=>{
  const check=(before=previous,next=point,claim=signed)=>advance(before,next,claim,old.checkedAt);
  check();
  assert.throws(()=>check(previous,{...point,slot:previous.signedSlot}));
  assert.throws(()=>check(previous,{...point,at:old.checkedAt}));
  assert.throws(()=>check(previous,{...point,root:previous.signedRoot}));
  assert.throws(()=>check(previous,point,{...signed,executionHash:previous.head}));
  assert.throws(()=>check(previous,point,{...signed,stateRoot:point.hash}));
  assert.throws(()=>check({...previous,height:head.height-8192}));
  assert.throws(()=>check({...previous,signedSlot:head.signedSlot-8192}));
});

test('old and new committees independently derive the same head or refuse the update',()=>{
  const a={checkpoint:old.point,end:previousProof,receipt:old,head:previous};
  const b={checkpoint:point,head,end:early};
  assert.equal(throughPrevious(a,b,[]).signed.finalizedBeaconRoot,head.signedRoot);
  assert.throws(()=>throughPrevious(a,b,[{}]),/committee transition/);
  const firstNext=(Math.floor(old.point.slot/8192)+1)*8192;
  const next={...b,head:{...head,signatureSlot:firstNext}};
  assert.throws(()=>throughPrevious(a,next,[]),/committee transition/);
  assert.throws(()=>throughPrevious(a,next,[{update:early.tip,bridge:null}]));
  const forged=structuredClone(b);
  forged.end.tip.data.sync_aggregate.sync_committee_bits='0x'+'00'.repeat(64);
  assert.throws(()=>throughPrevious(a,forged,[]),/participation/);
  assert.throws(()=>throughPrevious(a,{...b,head:{...head,participants:512}},[]),/disagree/);
});

test('both ring proofs are mandatory and bound to the new historical state',async()=>{
  const check=(x,y=previous,z=signed)=>anchors(y,z,x,early.at,evidence.at);
  await check(evidence);
  await assert.rejects(check({...evidence,proof:evidence.proof.slice(1)}));
  await assert.rejects(check({...evidence,proof:[...evidence.proof].reverse()}));
  await assert.rejects(check({...evidence,at:evidence.at+1}));
  await assert.rejects(check(evidence,{...previous,signedRoot:head.signedRoot}));
  await assert.rejects(check(evidence,{...previous,head:head.head}));
  await assert.rejects(check(evidence,previous,{...signed,stateRoot:old.point.stateRoot}));
  for(const [i,j] of [[0,0],[0,1],[1,0]]){
    const x=structuredClone(evidence);
    x.proof[i].storageProof[j].value='0x1';
    await assert.rejects(check(x));
  }
});

test('two simulated clients are required in observer mode and ambiguous observation order is refused',async()=>{
  const dir=mkdtempDisposableSync(join(tmpdir(),'before-'));
  const captures=offset=>{
    const at=src.began-offset,tip=snapshot(early);
    const status={data:{...record.before.data,head_slot:String(Math.floor((at-stamp(0))/12))}};
    const test={...record,began:at,at,before:status,after:status,first:tip,last:tip,
      selected:open(join(base,'header.json'),p.header).body};
    const name=join(dir.path,'time-'+offset);
    return [name,store(name,encode(test))];
  };
  try{
    const one=captures(37),two=captures(39),later=captures(30);
    const check=(a,b)=>continuity(['observers','historical',...args,...a,...b]);
    const result=await check(one,two);
    assert.equal(result.observers.length,2);
    assert(!result.independentCustody&&!result.initialTrustEstablished);
    await assert.rejects(check(one,one));
    await assert.rejects(check(one,later),/overlapping/);
  }finally{dir.remove()}
});
