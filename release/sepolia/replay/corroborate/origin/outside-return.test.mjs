import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startCommittee,verifyFinality} from '../../../observer/finality.mjs';
import {compare,periodStart,readPoint,timing,usable} from './outside-return.mjs';

const read=name=>readPoint(new URL(name,import.meta.url));
const get=name=>read('./outside-return/'+name+'.json');
const sha=data=>createHash('sha256').update(data).digest('hex');
const base=read('./rotation-five/eighteen/checkpoint/pki/link.json');
const prior=JSON.parse(base).bootstrap;
const firstBytes=get('first'),startBytes=get('first-start'),laterBytes=get('second');
const first=JSON.parse(firstBytes),later=JSON.parse(laterBytes);
const sample={
  mode:'historical',error:15,olderHeight:12417332,olderStart:base,
  olderRoot:'0xfe42cd84e74b49c4b98b94f3177506cf3b2dbd075c67aa2d264125ed778b1317',
  pin:'8d9733048c3248431e7340d0b7ba0288f3053c85c3397e6e06640737638ada90',announced:1798348778,
  expectedRoot:'0x684809ea414c5c50f04693b4fa24e8e4b32838a7e5f63bf3a7bc855f7aef3b0f',firstBytes,startBytes,laterBytes
};
const periodBytes=get('pre-rotation');
const saved=JSON.parse(periodBytes);
const change=(b,fn)=>{const c=JSON.parse(b);fn(c);return Buffer.from(JSON.stringify(c)+'\n')};
const alter=hex=>hex.slice(0,-1)+(hex.endsWith('0')?'1':'0');

test('published first sample predates the next signing slot and both histories bind',async()=>{
  assert.equal(sha(startBytes),'8d93b2356cee9f96ab381331b5f473d370c276b025075fd3be3f32ee4629c181');
  assert.equal(sha(laterBytes),'c24f837553f3460d0deafab36f48ddd14585e41e9c57cabf16b34fabe3851637');
  const report=await compare(sample);
  assert.equal(report.scope,'HISTORICAL_ONLY');
  assert.equal(report.checkedAt,null);
  assert.equal(report.secondsBeforeNextSignature,115);
  assert.equal(report.latestUseExclusive,1798349913);
  assert.deepEqual([report.first.height,report.later.height],[12421086,12421117]);
  assert.deepEqual([report.first.ageAtCapture,report.later.ageAtCapture],[984,817]);
  assert.equal(report.later.root,sample.expectedRoot);
  assert(report.reopenedAgainstPriorAndFirst&&report.historyContractsVerifiedAtBothStops);
  assert.equal(report.rotations.length,0);
  assert.equal(report.additionalIndependentConfirmations,0);
  assert(!report.timestampAuthenticated&&!report.independentCustody&&!report.initialTrustEstablished&&
    !report.offlineProofOfTLS&&!report.releaseEnabled);
});

test('only a strict, time-separated announcement qualifies',()=>{
  assert.doesNotThrow(()=>timing(first,later,first.end+31,15));
  assert.throws(()=>timing(first,later,first.end+30,15),/overlaps/);
  assert.throws(()=>timing(first,later,later.began-30,15),/overlaps/);
  assert.throws(()=>timing(first,later,later.began-31,15),/already started/);
  assert.throws(()=>timing(first,later,sample.announced,0),/clock bound/);
  assert.throws(()=>timing(first,later,sample.announced,25),/overlaps/);
  assert.throws(()=>timing(first,later,1798348778.5,15),/clock bound/);
});

test('use ends at the exclusive boundary even if a file is reread',()=>{
  const {until}=timing(first,later,sample.announced,15);
  assert.doesNotThrow(()=>usable(until-1,later.end,until));
  assert.throws(()=>usable(until,later.end,until),/expired/);
  assert.throws(()=>usable(later.end-1,later.end,until),/expired/);
  assert.throws(()=>timing(first,{...later,end:until},sample.announced,15),/too old/);
  const sig=1655733600+Number(later.update.data.signature_slot)*12;
  const point=d=>({...later,began:sig,marked:sig,records:later.records.map(r=>({...r,at:sig})),
    observed:sig+d,end:sig+d});
  assert.throws(()=>timing(first,point(14),sample.announced,15),/signature time/);
  assert.doesNotThrow(()=>timing(first,point(15),sample.announced,15));
});

test('one dissent or an unreadable origin stops the check before using any vote count',()=>{
  for(const fn of [
    p=>p.records.pop(),p=>p.records[0].value.data.finalized.root=sample.olderRoot,
    p=>p.records[1].value.data.finalized.epoch='371391',
    p=>p.records[2].value.execution_optimistic=true,p=>delete p.records[2].value.execution_optimistic,
    p=>p.records[0].pin=p.records[1].pin,p=>p.records[1]=p.records[0]
  ]){
    const replacement=JSON.parse(change(laterBytes,fn));
    assert.throws(()=>timing(first,replacement,sample.announced,15),/conflict|origin|optimistic/);
  }
});

test('substituted file, earlier start, wrong end and missing step all stop',async()=>{
  await assert.rejects(compare({...sample,pin:alter(sample.pin)}),/fingerprint/);
  await assert.rejects(compare({...sample,olderRoot:alter(sample.olderRoot)}),/trusted root/);
  await assert.rejects(compare({...sample,expectedRoot:alter(sample.expectedRoot)}),/unexpected end/);
  await assert.rejects(compare({...sample,stepBytes:Buffer.from('[]')}),/extra transition/);
  await assert.rejects(compare({...sample,firstBytes:laterBytes}),/fingerprint/);
  await assert.rejects(compare({...sample,laterBytes:Buffer.from('{"a":0,"a":1}')}),/rejected/);
});

test('a valid signed head still needs both exact public history proofs',async()=>{
  for(const k of ['blocks','roots']){
    await assert.rejects(compare({...sample,laterBytes:change(laterBytes,x=>x[k]=first[k])}));
    const row=change(firstBytes,x=>x[k]=later[k]);
    await assert.rejects(compare({...sample,firstBytes:row,pin:sha(row)}));
  }
  await assert.rejects(compare({...sample,olderHeight:sample.olderHeight-1}));
});

test('a trial cannot switch execution headers or substitute a bootstrap or signed update',async()=>{
  await assert.rejects(compare({...sample,startBytes:Buffer.from(JSON.stringify(prior))}),/trusted root/);
  await assert.rejects(compare({...sample,laterBytes:change(laterBytes,x=>x.execution=first.execution)}));
  await assert.rejects(compare({...sample,laterBytes:change(laterBytes,x=>{
    x.update.data.sync_aggregate.sync_committee_bits='0x'+'0'.repeat(128);
  })}),/insufficient participation/);
});

const signedFirst=()=>verifyFinality(sample.olderRoot,{bootstrap:prior,
  update:first.update,execution:first.execution},first.observed-15);
const staged=(packet=saved,before=1798349274)=>periodStart(packet,signedFirst(),prior,
  JSON.parse(startBytes),first.end,before,15);

test('a full update before both bootstraps is refused directly',()=>{
  assert.equal(sha(periodBytes),'94ee4b4d55723c87242ff0b81764cd01dd624a1f8c3c05affda5b1c6b79f0e84');
  for(const [root,boot] of [[sample.olderRoot,prior],[first.records[0].value.data.finalized.root,JSON.parse(startBytes)]]){
    assert.throws(()=>startCommittee(root,boot).advance(saved.step,saved.at-15),/transition checkpoint/);
  }
});

test('the older period start is proved from later signed storage before deriving the successor',async()=>{
  const result=await staged();
  assert.equal(result.slot,11878400);
  assert.equal(result.execution,12415308);
  assert.equal(result.root,'0xa19bbdd9a2918b8143dc2271ddff91a79bd304cc06588bf98385c01160a51cb7');
  assert.deepEqual([result.rotation.from,result.rotation.to,result.rotation.participants],[1450,1451,487]);
  assert.equal(result.rotation.signatureSlot,11878467);
});

test('a missing period proof, an unverified committee or late staging stops',async()=>{
  await assert.rejects(staged(saved,saved.end+30),/order or age/);
  for(const fn of [
    p=>p.blocks=first.blocks,p=>p.roots=later.roots,p=>p.execution=later.execution,
    p=>p.start.data.current_sync_committee.pubkeys.reverse(),p=>p.step.data.next_sync_committee.pubkeys.reverse(),
    p=>p.step.data.finalized_header=first.update.data.finalized_header,
    p=>p.start.data.header.beacon.slot='11878432'
  ]) await assert.rejects(staged(JSON.parse(change(periodBytes,fn))));
});

test('the public record contains exact bytes, and changing only the recorded time breaks its pin',async()=>{
  const edited=change(firstBytes,x=>x.end--);
  await assert.rejects(compare({...sample,firstBytes:edited}),/outside fingerprint/);
  const stored=JSON.parse(get('when-checked'));
  assert.equal(stored.firstDigest,sample.pin);
  assert.equal(stored.announcement,sample.announced);
  assert.equal(stored.later.root,sample.expectedRoot);
  const replay=await compare(sample);
  assert.equal(stored.scope,'TIMELY_RELATIVE_CHECK_ONLY');
  assert.deepEqual({...stored,checkedAt:null,scope:replay.scope},replay);
  usable(stored.checkedAt,later.end,replay.latestUseExclusive);
});

test('the online helper rejects invalid heights and undeclared time bounds before any request',async()=>{
  const {observe}=await import('./observe-head.mjs');
  await assert.rejects(observe(11880545,12417332,15),/earlier point/);
  await assert.rejects(observe(11880544,0,15),/earlier point/);
  await assert.rejects(observe(11880544,12417332,0),/clock bound/);
  await assert.rejects(observe(11880544,12417332,121),/clock bound/);
});

test('two public endpoints cannot substitute a missing or a repeated response',async()=>{
  const record=change(laterBytes,p=>p.records[2]=p.records[1]);
  await assert.rejects(compare({...sample,laterBytes:record}),/origin/);
  const lateAnnouncement=Number(later.update.data.signature_slot)*12+1655733600-15;
  assert.throws(()=>timing(first,later,lateAnnouncement,15),/already started/);
  assert.throws(()=>readPoint(new URL('./outside-return/',import.meta.url)),/bounded regular file/);
});

test('the announcement must precede the signed attestation, even if the stated signing slot is later',()=>{
  const at=1655733600+12*Number(later.update.data.attested_header.beacon.slot);
  assert.equal(at-sample.announced-15,103);
  assert.doesNotThrow(()=>timing(first,later,at-16,15));
  assert.throws(()=>timing(first,later,at-15,15),/attested slot/);
  assert.throws(()=>timing(first,later,at-14,15),/attested slot/);
});
