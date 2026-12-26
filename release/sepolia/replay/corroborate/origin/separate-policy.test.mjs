import test from 'node:test';
import assert from 'node:assert/strict';
import {encode,hash,stamp} from './collect.mjs';
import {pair} from './advance-held.mjs';
import {simulated,historicalNow} from './advance-test-data.mjs';
import {retained,reservation,packet,intersection} from './separate-policy.mjs';
import {split,finish} from './peer-continuity.mjs';

const id=x=>hash(encode(x));
const fake=n=>'0x'+id(n);
// These records exercise policy only. No synthetic route in the command.
const target=1450*8192+512,t=stamp(target),e=3;
function example(){
  const rows=[target-800,target-384].map((slot,i)=>{
    const prior={bootstrap:{i},early:{at:stamp(slot)+1680},transitions:[]};
    const peer={network:11155111,slot,root:fake(10+i),finalized:slot+64,
      signedRoot:fake(20+i),height:12000000+300*i,hash:fake(30+i),checkpoint:id(prior)};
    const row=n=>({source:'holder-'+'ab'[n],peer:id(peer),
      began:t+794+i*10+n,at:t+797+i*10+n});
    return {peer,prior,received:stamp(slot)+1800,error:e,local:true,left:row(0),right:row(1)};
  });
  const party=i=>({method:'held-checkpoint',record:id(rows[i].peer),received:rows[i].received,
    controls:[id('operator'+i),id('bootstrap'+i)]});
  const policy={schema:'caw/sepolia/entry-policy/1',network:11155111,purpose:'local',
    at:t-1350,excluded:[id('builder'),id('archive')],a:party(0),b:party(1)};
  const points=rows.map(c=>({slot:target-64,root:fake(81),finalized:target,signedRoot:fake(82),
    height:12000717,hash:fake(83),stateRoot:fake(84),connected:true,
    began:c.left.began,collected:c.right.at,ends:stamp(target-64)+3600-e}));
  return {policy,rows,points,cut:t-1200,at:t+840};
}
function reserve({policy,rows,points,cut,at},now=t+845,live=true){
  return reservation(policy,rows,points,e,cut,at,now,live);
}
function checked(){
  const lock=reserve(example());
  const packets=[0,1].map(i=>({schema:'caw/sepolia/return/1',side:'ab'[i],
    reservation:id(lock),began:t+906+12*i,next:{frame:{at:t+919+12*i,
      tip:{data:{signature_slot:String(target+76+i)}}}}}));
  const results=packets.map((r,i)=>{
    const s=lock.holds[i].point;
    const packet={bootstrap:{data:{header:{beacon:{slot:String(s.slot)}}}},early:r.next.frame,transitions:[]};
    const subsequent={network:11155111,slot:s.slot,root:s.root,finalized:s.finalized,signedRoot:s.signedRoot,
      hash:s.hash,height:s.height,checkpoint:id(packet)};
    const report={schema:'caw/sepolia/checked-advance/1',scope:'CURRENT_RELATIVE_TO_OUTSIDE_REFERENCE',
      previous:lock.holds[i].previous,previousSlot:lock.starts[i],signatureSlot:target+76+i,
      slot:s.slot,root:s.root,signedSlot:s.finalized,signedRoot:s.signedRoot,hash:s.hash,execution:s.height,
      rotations:1-i,newStartRotations:0,participants:431+i,readerAgreement:true,priorProofDigestChecked:true,
      localClientSamples:2,expiresExclusive:s.ends,initialTrustEstablished:false,
      independentCustody:false,signingEnabled:false};
    return {packet,subsequent,report};
  });
  return {lock,packets,results};
}
function read({lock,packets,results},now=t+970,live=true){
  return intersection(lock,packets,results,t+960,now,live);
}

test('two held starts on different sides of rotation, later signed return sets the downstream floor',()=>{
  const r=read(checked());
  assert.equal(r.mode,'two-starts');assert.equal(r.first,t+794);assert.equal(r.at,t+931);
  assert.equal(r.tip.slot,target);assert.equal(r.tip.signatureSlot,target+77);
  assert.deepEqual(r.paths.map(p=>p.rotations),[1,0]);
  assert.deepEqual(r.paths.map(p=>p.previousAgeAtReceipt),[1800,1800]);
  const x=checked();
  read(x,x.lock.expires-1);assert.throws(()=>read(x,x.lock.expires));
  assert.throws(()=>read(x,t+959));
  for(const r of x.results)r.report.scope='HISTORICAL_LOCAL_RECORDS';
  read(x,x.lock.expires+200000,false);assert.throws(()=>read(x));
});
test('no shared bootstrap, late handoff, unused old history, pre-cutoff target or different head',()=>{
  for(const change of [
    x=>x.policy.b.controls.push(x.policy.a.controls[1]),
    x=>x.policy.excluded.push(x.policy.a.controls[0]),x=>x.policy.a.method='genesis',
    x=>x.policy.purpose='example',x=>x.policy.a.record=x.policy.b.record,x=>x.rows.reverse(),
    x=>x.policy.excluded.push(x.rows[1].peer.checkpoint),
    x=>x.rows[0].prior.early.at++,x=>x.rows[0].prior.transitions=null,x=>x.rows[0].local=false,
    x=>x.rows[1].received++,x=>x.rows[0].error=4,
    x=>x.policy.b.received=x.rows[1].received=stamp(x.rows[1].peer.slot)+3600-e,
    x=>x.policy.at=x.policy.b.received+2*e,x=>x.cut=x.policy.at+2*e,
    x=>x.cut=stamp(target-64)-2*e,x=>x.at=x.points[1].collected+2*e,
    x=>x.points[1].signedRoot=fake('conflict'),x=>x.points[1].root=fake('other'),
    x=>x.points[0].hash=fake('other'),x=>x.points[0].stateRoot=fake('other'),
    x=>x.points[0].height++,x=>x.points[0].began++,x=>x.points[1].connected=false,
    x=>x.rows[0].left=x.rows[1].left,x=>x.rows[1].right.source='tenderly',
    x=>{x.rows[1].peer.height=x.rows[0].peer.height;x.policy.b.record=id(x.rows[1].peer)},
    x=>{x.rows[1].peer.signedRoot=x.rows[0].peer.signedRoot;x.policy.b.record=id(x.rows[1].peer)}
  ]){
    const x=example();change(x);assert.throws(()=>reserve(x));
  }
  assert.throws(()=>reserve(example(),t+1800-e));
  assert.throws(()=>reserve(example(),t+90000));
  assert.throws(()=>reserve(example(),t+839));
  reserve(example(),t+90000,false);
});
test('reject substituted signed bytes, both reports from one path and finality signed before reservation',()=>{
  for(const change of [
    x=>x.packets.reverse(),x=>x.results.reverse(),x=>x.packets.pop(),x=>x.results.pop(),
    x=>x.packets[1].began=x.lock.at+2*e,x=>x.packets[1].reservation=id('other'),
    x=>x.packets[1].side='a',x=>x.packets[0].next.frame.at=t+914,
    x=>x.packets[0].next.frame.tip.data.signature_slot=String(target+70),
    x=>x.results[1].report.rotations=1,x=>x.results[0].report.previousSlot++,
    x=>x.results[1].report.readerAgreement=false,x=>x.results[0].report.priorProofDigestChecked=false,
    x=>x.results[0].report.participants=341,x=>x.results[0].report.participants=513,
    x=>x.results[0].report.expiresExclusive=x.lock.expires-1,x=>x.results[0].report.localClientSamples=1,
    x=>x.results[0].report.hash=fake(110),x=>x.results[0].subsequent.height++,
    x=>x.results[1].subsequent.root=fake('competing'),x=>x.results[0].report.signingEnabled=true,
    x=>x.results[0].packet.transitions.push({}),x=>x.lock.cut++,x=>x.lock.expires++
  ]){
    const x=checked();change(x);assert.throws(()=>read(x));
  }
  const x=checked();
  x.packets[1].next.frame.tip.data.signature_slot=String(target+76);
  x.results[1].report.signatureSlot=target+76;
  x.results[1].subsequent.checkpoint=id(x.results[1].packet);
  assert.throws(()=>read(x),/same signed observation/);
  const y=checked();assert.throws(()=>packet(y.lock,'a',y.packets[0],t+918,true));
});

test('the 21 December proofs still reopen, the reported receipt is too late for this route',async()=>{
  // Existing sample replaces client labels and constructs an illustrative
  // packet using our own earlier evidence. It is not the original holder's file.
  const c=simulated(),p=await pair(c,historicalNow,false);
  assert.equal(p.slot,11843712);
  assert.equal(p.finalized,11843776);
  assert.equal(p.height,12383153);
  assert.equal(c.received-stamp(c.peer.slot),7494);
  const x=example();
  c.error=e;
  x.policy.a.record=id(c.peer);x.policy.a.received=c.received;x.rows[0]=c;
  assert.throws(()=>retained(x.policy,x.rows,e,t+970,false),/late initial receipt/);
  for(const side of ['left','right']){
    for(const kind of ['blocks','roots']){
      const bad=simulated();bad[side][kind].storageProof[0].proof.pop();
      await assert.rejects(pair(bad,historicalNow,false));
    }
  }
});

test('peer replay requires the later of the two signatures before the earliest archive observation',()=>{
  const early=read(checked()),{tip}=early;
  const prior={signedSlot:target,signedRoot:tip.root,signatureSlot:target+80,
    observedAt:t+980,signedAt:t+990,closedAt:t+1010,
    execution:tip.height,parentHash:tip.hash,stateRoot:tip.stateRoot,fingerprint:id('third')};
  const latest={proofs:4,readersAgree:true,checkpoint:prior.fingerprint,slot:target,
    header:tip.hash,stateRoot:tip.stateRoot,height:tip.height,observedAt:prior.closedAt};
  const expected={slot:target,root:tip.root};
  const mark=(edits={},outside=early,end=t+1080)=>finish({...prior,...edits},latest,outside,
    t+1070,end,true,e,expected);
  assert.equal(mark(),t+1800-e);
  assert.throws(()=>mark({signatureSlot:target+77}));
  // A later storage sample at t+1010 cannot rescue a simultaneous observation.
  assert.throws(()=>mark({observedAt:early.at+2*e}));
  assert.throws(()=>mark({observedAt:prior.signedAt+1}));
  assert.throws(()=>mark({},early,early.point.expires));
  assert.throws(()=>mark({},{...early,error:1}));
  const short={...early,point:{...early.point,expires:t+1082}};
  assert.equal(mark({},short),t+1082);
  assert.throws(()=>mark({},short,t+1082));
  const params=Array.from({length:12},(_,i)=>['file'+i,id(i)]).flat();
  const args=['current','two-starts','3',...params,'earlier','peer',id('ref'),'1797824934',
    'short',id('bundle'),'evidence',id('state'),'later','old',id('gap'),'gap',
    'new',id('checkpoint'),id('storage'),'until',String(target),tip.root];
  assert.equal(split(args).data.length,24);
  assert.throws(()=>split(args.with(1,'local-pair')));
  assert.throws(()=>split(args.with(4,args[6])));
});
