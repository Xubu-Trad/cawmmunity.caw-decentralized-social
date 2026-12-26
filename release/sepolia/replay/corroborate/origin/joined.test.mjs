import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {combine,joined,confirmPrior} from './joined.mjs';
import {matchReport} from './public-values.mjs';
import {open,encode,store,stamp} from './collect.mjs';
import {record,origin} from './operator-fixture.mjs';

const here=f=>fileURLToPath(new URL(f,import.meta.url));
const retained=(k,d,size)=>open(here('corroboration/'+k+'.json'),d,size);
const ext='ae64dc72291ec3f21f266acbbe8bb361d5aeeddd707b64ca48cbb70e1aa57ea4';
const evidence=retained('extended',ext,131072);
const accepted=retained('eleven-recent','e9519758b845cb2a5a5dddb021ac7c81a6e6cfad56e93fcfbe7f1256ad2fe1b1');
const first=retained('when-recent','8b65d00fd585161c1681ad76d7124bd4718bea0bcbe10f84cdd21cc9ade48486');
const p=first.inputs,dir=here('renewal');
const previous=open(join(dir,'when-recent.json'),p.prior);
const t=accepted.checkedAt;
const second={schema:'caw/sepolia/external-renewal/1',network:11155111,
  scope:accepted.scope,accepted,currentChecks:true,previousReceipt:p.prior,
  previousCheckpoint:previous.latest.checkpoint,previousExpiredAtAcquisition:true};
const check=(x=first,y=second,seq=evidence,start=first.checkedAt,end=t)=>combine(x,y,seq,ext,start,end);

test('two actual captures meet under their recorded clocks and leave origin trust open',()=>{
  const x=check();
  assert.equal(x.remainingWithMargin,903);
  assert.equal(x.path.parentLinks,88);
  assert.equal(x.path.skippedSlots,8);
  for(const field of ['independentCustody','authenticatedIdentity','initialTrustEstablished',
    'publicTransactions','signingEnabled','fundedDeployment'])assert.equal(x[field],false);
});

test('an elapsed or reversed clock, missing ancestry or mixed scope vetoes the whole decision',()=>{
  assert.throws(()=>check(first,second,evidence,t+1));
  assert.throws(()=>check(first,second,evidence,first.checkedAt-1));
  assert.throws(()=>check(first,second,evidence,t,t+904));
  assert.throws(()=>check(first,second,{...evidence,headers:evidence.headers.slice(1)}));
  for(const patch of [{currentChecks:false},{previousReceipt:ext},{previousCheckpoint:ext},
    {accepted:{...accepted,headerPolicy:ext}},{accepted:{...accepted,point:previous.point}},
    {accepted:{...accepted,head:first.head}},{scope:'HISTORICAL_ONLY'}]){
    assert.throws(()=>check(first,{...second,...patch}));
  }
  for(const patch of [{scope:'HISTORICAL_ONLY'},{verifiedByEarlierCommitteePath:false},
    {earlierBeaconAndExecutionProved:false},{observers:[ext]}])assert.throws(()=>check({...first,...patch}));
});

test('public digest comparison is bounded to shared roots, never evidence of human custody',()=>{
  // A generated control at one of the middle slots, not an external claim.
  const peer={network:11155111,slot:11840320,
    root:'0x199adaecfb34c93cdb2dd1be2f07166cdc7e1395be0b7df13a13212ea57a4ca1',
    finalized:accepted.head.signedSlot,signedRoot:accepted.head.signedRoot,
    height:accepted.head.height,hash:accepted.head.head,checkpoint:'ae'.repeat(32)};
  const ok=matchReport(evidence,accepted,peer);
  assert(!ok.sameCheckpointDigest&&!ok.signaturesRechecked&&!ok.peerIdentityProved&&
    !ok.independentCustody&&!ok.remoteCheckpointReplayed&&ok.matchedExecutionHash);
  for(const wrong of [{network:1},{root:peer.signedRoot},{slot:11840319},{signedRoot:peer.root},
    {height:peer.height+1},{hash:peer.root},{finalized:peer.finalized+1},{extra:0},{checkpoint:'x'}]){
    assert.throws(()=>matchReport(evidence,accepted,{...peer,...wrong}));
  }
  assert.throws(()=>matchReport({...evidence,headers:evidence.headers.slice(1)},accepted,peer));
});

test('cannot omit a former observer policy or silently reuse the same observer',async()=>{
  const files=mkdtempDisposableSync(join(tmpdir(),'retained-'));
  const old={...previous,callerRootAlsoMatched:true};
  const next={...first,observers:['11'.repeat(32),'22'.repeat(32)]};
  const before=[here('origins.json'),p.policyPin,join(dir,'origin.json'),old.observation,
    here('header-source.json'),p.headerPin,join(dir,'header.json'),old.header];
  const sample=offset=>{
    const at=origin.began-offset;
    const status={data:{...record.before.data,head_slot:String(Math.floor((at-stamp(0))/12))}};
    const value={...record,began:at,at,before:status,after:status};
    const where=join(files.path,String(offset));
    return [where,store(where,encode(value))];
  };
  try{
    const left=sample(42),right=sample(43),late=sample(29);
    const prefix=['e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b',
      '91b2bdf466a0800649fa638ba45dde8d813fdcd31af71f9202cb499248cb0232'];
    const extras=[...prefix,...left,...right];
    const run=(extra,tip=next,prior=old)=>confirmPrior(extra,prior,tip,dir,before);
    const r=await run(extras);
    assert.equal(r.path.lastSlot,old.head.signedSlot);
    assert.equal(r.observations.length,2);
    assert.equal(await run([],first,previous),null);
    await assert.rejects(run([],first));
    await assert.rejects(run(extras,first));
    await assert.rejects(run(extras,next,previous));
    await assert.rejects(run([...prefix,...left,...left]));
    await assert.rejects(run([...prefix,...left,...late]),/overlap/);
    await assert.rejects(joined(['renew-observers',...extras,'sample']));
    await assert.rejects(joined(['observers','historical','--']));
  }finally{files.remove()}
});
