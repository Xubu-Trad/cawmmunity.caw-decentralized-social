import {refusedByExecution} from '../reader-failure.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {hash,encode,open,stamp} from './collect.mjs';
import {reference,selection,verifyWindow,withGeth,joinReplay,order,check} from './holder-window.mjs';

const path=x=>fileURLToPath(new URL(x,import.meta.url));
const read=x=>JSON.parse(readFileSync(path(x)));
const file=path('corroboration/other-holder.json');
const pin='0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81';
const peer=open(file,pin,1024);
const row=open(path('holder-check/earlier-store.json'),
  '520a5bddcac41b9e5ad4b3bb4da2cff91e4a7abf287302c4992b458115b31621');
const head=read('holder-check/thirteen/checkpoint/pki/link.json').headers[0];
const record=read('holder-check/continued.json');
const received=1797824934,now=row.at+90,err=15,expected=row.header;
const point=selection(peer,head,expected,now);
const proof=(p=peer,r=row,n=now,fresh=false)=>verifyWindow(p,head,expected,r,n,fresh);
const join=(full=record,n=now,fresh=true)=>joinReplay(peer,received,err,point,row,full,now,n,fresh);

test('real execution state, two timestamps and three different held values',async()=>{
  const s=await proof();
  assert.equal(s.height,12382887);
  assert.equal(s.slot,11843488);
  assert.deepEqual(s.seconds,[stamp(11840321),stamp(11840385)]);
  assert.equal(withGeth(peer,head,row,s).verifiedRoots,3);
  const r=join();
  assert.equal(r.checkpoints,13);
  assert.equal(r.head.participants,485);
  assert.equal(r.head.gethPeriods,343);
  for(const label of ['initialTrustEstablished','independentCustody','earlierFileContentsVerified',
    'sourceIdentityProved','fundedDeployment','publicTransactions'])assert.equal(r[label],false);
});

for(const field of ['root','signedRoot','hash','height']){
  test('a changed '+field+' fails even with a repinned peer statement',async()=>{
    const p={...peer,[field]:field==='height'?peer.height-1:'0x'+'f1'.repeat(32)};
    const copy={...row,holder:hash(encode(p))};
    await assert.rejects(proof(p,copy));
    assert.throws(()=>withGeth(p,head,copy,point),refusedByExecution);
  });
}

test('no new trust follows from an off-chain file digest',async()=>{
  const p={...peer,checkpoint:'2'.repeat(64)};
  await assert.rejects(proof(p,row));
  const selected=await proof(p,{...row,holder:hash(encode(p))});
  assert.equal(selected.header,point.header);
  assert.equal(join().earlierFileContentsVerified,false);
  assert.throws(()=>open(file,hash(encode(p)),1024));
});

for(const [label,mutate] of [
  ['same route twice',r=>{r.sources[1]=r.sources[0]}],
  ['copied storage proof',r=>{const xs=r.sources[1].roots.storageProof;xs[2]=xs[0]}],
  ['dishonest timestamp',r=>{r.sources[0].roots.storageProof[0].value='0x123'}],
  ['wrong system contract',r=>{r.sources[1].blocks.codeHash=r.sources[0].roots.codeHash}],
  ['missing execution node',r=>{r.sources[1].blocks.accountProof.pop()}],
  ['one absent root',r=>{r.sources[0].roots.storageProof.pop()}]
]){
  test(label+' is refused independently',async()=>{
    const copy=structuredClone(row);
    mutate(copy);
    await assert.rejects(proof(peer,copy));
    assert.throws(()=>withGeth(peer,head,copy,point),refusedByExecution);
  });
}

test('bad network, root count, gap, header, predated proof and ring overrun',async()=>{
  for(const p of [{network:1},{root:peer.signedRoot},{extra:true},{finalized:peer.finalized+32}]){
    assert.throws(()=>reference({...peer,...p}));
  }
  assert.throws(()=>selection(peer,head,peer.hash,now));
  assert.throws(()=>selection({...peer,slot:peer.slot-8192,finalized:peer.finalized-8192},head,expected,now));
  assert.throws(()=>selection({...peer,height:point.height-8192},head,expected,now));
  await assert.rejects(proof(peer,{...row,at:stamp(point.slot)-1}));
  await assert.rejects(proof(peer,{...row,at:now+1}));
  await assert.rejects(proof(peer,{...row,network:1}));
});

test('bound uncertainty on both sides and check the clock again at completion',async()=>{
  const late=point.expires-err;
  for(const at of [stamp(peer.finalized)+err,stamp(point.slot)-err]){
    assert.throws(()=>order(peer,at,err,point,row,now,true));
  }
  for(const n of [0,61,NaN])assert.throws(()=>order(peer,received,n,point,row,now,true));
  assert.equal(join(record,late-1).expiresExclusive,late);
  assert.throws(()=>join(record,late));
  assert.throws(()=>join(record,now-1));
  assert.throws(()=>join(record,now,false));
  await assert.rejects(proof(peer,row,point.expires,true));
  const old=structuredClone(record);
  old.scope=old.latest.scope='HISTORICAL_ONLY';
  assert.equal(join(old,point.expires+9000,false).checkedAt,null);
  assert.throws(()=>join(old,now,true));
});

test('replay must authorize the exact state, observation, threshold and rotation count',()=>{
  for(const edit of [
    r=>{r.latest.header=peer.hash},r=>{r.latest.height--},r=>{r.latest.stateRoot=peer.root},
    r=>{r.additional.at(-1).rotations++},r=>{r.additional.at(-1).participants=341},
    r=>{r.additional.at(-1).observedAt++},r=>{r.additional.at(-1).signatureSlot+=8192},
    r=>{r.additional.at(-1).priorSignedSlot+=8192},r=>{r.latest.checkpoint=peer.checkpoint}
  ]){
    const bad=structuredClone(record);edit(bad);
    assert.throws(()=>join(bad));
  }
});

test('no acquisition fallback or current upgrade on offline paths',async()=>{
  for(const [mode,run] of [['current','verify'],['historical','current'],['historical','--online']]){
    await assert.rejects(check([mode,file,pin,String(received),'15','missing','a'.repeat(64),'--',run]),
      /offline verification only/);
  }
});
