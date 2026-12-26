import test from 'node:test';
import assert from 'node:assert/strict';
import {encode,hash,stamp} from './collect.mjs';
import {pair} from './advance-held.mjs';
import {simulated,historicalNow} from './advance-test-data.mjs';
import {retained,reservation,packet,intersection} from './separate-policy.mjs';
import {guest,origins,record,restarted,prepared,expectation,compared,finishCold} from './cold-origins.mjs';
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

const machine=(p,i)=>guest(p,'ef140011-e58c-48a5-8a34-00000000000'+i+'\n');
function stations(){
  const {policy,rows,cut,at}=example(),result=checked();
  const o=origins(policy,rows,e,t+970,true);
  const boots=[1,2,3,4].map(i=>machine(o.roster,i));
  const one=Array.from('ab',(side,i)=>record(o,side,boots[i],t-1330+10*i));
  const two=Array.from('ab',(side,i)=>restarted(o,one,side,boots[i+2],t-1270+10*i));
  const out={...read(result),cut,reserved:at};
  const pins=[id(policy),...rows.flatMap(c=>[id(c.peer),id(c.prior),id(c.left),id(c.right)]),
    id(result.lock),...result.packets.map(id)];
  const expected={slot:target,root:out.tip.root};
  return {o,boots,one,two,out,pins,expected};
}
const agreeAt=({o,one,two,out,pins,expected})=>expectation(o,one,two,out,pins,expected);
const both=k=>Array.from('ab',(side,i)=>compared(k,side,k.again[i].boot,t+970+10*i));

test('two station restart records and late replay retain the same expiration',()=>{
  const x=stations(),k=agreeAt(x),c=both(k);
  const f=finishCold(k,c,t+980,true);
  assert.equal(f.slot,target);
  assert.equal(f.ageAtLaterConfirmation,980);
  assert.equal(f.expiresExclusive,t+1800-e);
  assert.equal(f.scope,'TIMELY_RELATIVE_TO_TWO_RESTARTS');
  for(const field of ['independentCustody','initialTrustEstablished','authenticatedClock',
    'publicFinalityEstablished','operatorIdentityVerified','builderOutageProved','signingEnabled',
    'archiveAccessAuthorized','release'])assert.equal(f[field],false);
  const old=finishCold(k,c,t+90000,false);
  assert.equal(old.scope,'HISTORICAL_ONLY');
  assert.equal(old.confirmation,f.confirmation);
  assert.equal(old.ageNow,null);
  finishCold(k,c,k.expiry-1,true);
  assert.throws(()=>finishCold(k,c,k.expiry,true));
  assert.throws(()=>finishCold(k,c,t+979,false));
  for(const bad of ['anything','00000000-0000-0000-0000-000000000000\n',
    'ef140011-e58c-48a5-8a34-000000000001','ef140011-e58c-48a5-8a34-000000000001\n\n'])
    assert.throws(()=>guest(x.o.roster,bad));
  assert.notEqual(machine(id('another policy'),1),x.one[0].boot);
});
test('boot, station, order, time, chain of custody, signatures and expected target remain binding',()=>{
  const original=stations(),k=agreeAt(original),c=both(k);
  const {o,one,two}=original;
  assert.throws(()=>record(o,'a',one[0].boot,o.earliest+2*e));
  assert.throws(()=>restarted(o,one,'b',two[1].boot,one[1].at+2*e));
  assert.throws(()=>prepared(o,one,two,two[1].at+2*e));
  assert.throws(()=>restarted(o,one,'a',one[1].boot,t-1270));
  assert.throws(()=>compared(k,'a',two[1].boot,t+970));
  assert.throws(()=>compared(k,'a',two[0].boot,k.at+2*e));
  assert.throws(()=>compared(k,'a',two[0].boot,k.expiry));
  for(const change of [
    x=>x.one.pop(),x=>x.two.reverse(),x=>x.one.reverse(),x=>x.one[0].boot=x.one[1].boot,
    x=>x.two[0].boot=x.one[1].boot,x=>x.two[0].boot=x.two[1].boot,x=>x.one[0].at++,
    x=>x.two[0].previous=id('made up'),x=>x.one[0].starts[0]=id('different'),
    x=>x.out.cut=x.two[1].at+2*e,x=>x.out.point.expires++,x=>x.out.tip.stateRoot=fake(909),
    x=>x.out.tip.height++,x=>x.out.tip.hash=fake(910),x=>x.out.paths.reverse(),
    x=>x.out.paths[0].participants=341,x=>x.out.paths[1].rotations=1,
    x=>x.out.paths[0].signatureSlot=x.out.paths[1].signatureSlot,x=>x.out.at++,
    x=>x.out.reserved=x.out.at,x=>x.expected.root=fake(20),x=>x.expected.slot+=32,
    x=>x.pins[2]=x.pins[6],x=>x.pins[5]=id('other side'),x=>x.pins.pop()
  ]){const x=stations();change(x);assert.throws(()=>agreeAt(x))}
  for(let i=0;i<12;i++){
    const x=stations();x.pins[i]=id('alternate'+i);
    assert.throws(()=>finishCold(agreeAt(x),c,t+1000,true));
  }
  for(const change of [v=>v.pop(),v=>v.reverse(),v=>v[1].side='a',v=>v[0].anchor=id('other'),
    v=>v[0].boot=v[1].boot,v=>v[0].at=k.expiry,v=>v[0].extra=true]){
    const copy=structuredClone(c);change(copy);assert.throws(()=>finishCold(k,copy,t+1000,false));
  }
});
test('the archive must follow both offline confirmations at the stated uncertainty',()=>{
  const x=stations(),k=agreeAt(x),c=both(k),{tip}=x.out;
  const early={...x.out,mode:'cold-starts',at:c[1].at,returnedAt:x.out.at,
    comparedAt:c.map(v=>v.at),confirmed:finishCold(k,c,t+990,true).confirmation};
  const prior={signedSlot:target,signedRoot:tip.root,signatureSlot:target+85,
    observedAt:t+990,signedAt:t+1030,closedAt:t+1040,
    execution:tip.height,parentHash:tip.hash,stateRoot:tip.stateRoot,fingerprint:id('other archive')};
  const latest={proofs:4,readersAgree:true,checkpoint:prior.fingerprint,slot:target,
    header:tip.hash,stateRoot:tip.stateRoot,height:tip.height,observedAt:prior.closedAt};
  const mark=(a={},b={})=>finish({...prior,...a},latest,{...early,...b},t+1050,t+1060,true,e,x.expected);
  assert.equal(mark(),k.expiry);
  assert.throws(()=>mark({observedAt:early.at+2*e}));
  assert.throws(()=>mark({observedAt:t+975}));
  assert.throws(()=>mark({},{at:early.returnedAt}));
  assert.throws(()=>mark({},{confirmed:'success'}));
  assert.throws(()=>mark({},{comparedAt:early.comparedAt.slice(1)}));
  const data=Array.from({length:18},(_,i)=>['file'+i,id(i)]).flat();
  const args=['current','cold-starts','3',...data,'earlier','peer',id('ref'),'1797824934',
    'short',id('bundle'),'evidence',id('state'),'later','old',id('gap'),'gap',
    'new',id('checkpoint'),id('storage'),'until',String(target),tip.root];
  assert.equal(split(args).data.length,36);
  assert.throws(()=>split(args.with(1,'two-starts')));
  assert.throws(()=>split(args.with(4,args[36])));
  const withLines=args.with(1,'parent-starts').toSpliced(39,0,'path-a',id(50),'path-b',id(51));
  assert.equal(split(withLines).data.length,40);
  assert.equal(split(withLines.with(0,'historical')).live,false);
  assert.throws(()=>split(withLines.with(1,'cold-starts')));
  assert.throws(()=>split(args.with(1,'parent-starts')));
  assert.throws(()=>split(withLines.with(42,withLines[40])));
  assert.throws(()=>split(withLines.with(42,withLines[36])));
  const full=withLines.with(1,'payload-starts').toSpliced(43,0,'el-a',id(52),'el-b',id(53));
  assert.equal(split(full).data.length,44);
  const extra=full.with(1,'outside-starts').toSpliced(47,0,'prior-file',id(54),'full-file',id(55));
  assert.equal(split(extra).data.length,48);
  assert.equal(split(extra.with(0,'historical')).live,false);
  assert.throws(()=>split(extra.with(1,'payload-starts')));
  assert.throws(()=>split(full.with(1,'outside-starts')));
  assert.throws(()=>split(extra.with(50,extra[48])));
  assert.equal(split(full.with(0,'historical')).live,false);
  assert.throws(()=>split(full.with(1,'parent-starts')));
  assert.throws(()=>split(withLines.with(1,'payload-starts')));
  assert.throws(()=>split(full.with(46,full[44])));
  assert.throws(()=>split(full.with(46,full[42])));
  const p={at:t+994,newest:target,oldest:target-384,headers:382,skipped:3,retainedPoints:6,
    boundaries:Math.floor(target/8192)-Math.floor((target-384)/8192),line:id('history')};
  const complete=(part={},observedAt=t+1008)=>mark({observedAt},{parentLine:{...p,...part}});
  const q={at:t+996,high:tip.height,low:tip.height-301,blocks:302,
    withoutPayload:4,retained:3,commitment:id('execution')};
  const joined=(part={},observedAt=t+1008)=>mark({observedAt},{parentLine:p,executionLine:{...q,...part}});
  assert.equal(joined(),k.expiry);
  assert.throws(()=>joined({},q.at+2*e));
  assert.throws(()=>mark({observedAt:t+1008},{executionLine:q}));
  for(const part of [{at:early.at+2*e},{high:tip.height-1},{low:q.low+1},
      {blocks:301},{retained:2},{commitment:'ok'},{withoutPayload:80},{withoutPayload:-1}])
    assert.throws(()=>joined(part));
  assert.equal(complete(),k.expiry);
  assert.throws(()=>complete({},p.at+2*e));
  for(const part of [{at:early.at+2*e},{newest:target-1},{oldest:target-385},{retainedPoints:5},
      {boundaries:p.boundaries+1},{headers:381},{skipped:-1},{line:'success'}])
    assert.throws(()=>complete(part));
});
