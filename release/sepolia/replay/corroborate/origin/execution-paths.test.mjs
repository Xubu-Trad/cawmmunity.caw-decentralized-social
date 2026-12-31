// Historical public data, never a source of live pins. No network requests.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tree} from '../../beacon/header.mjs';
import {backtrack,boundary,bind,checkTiming,reservation} from './execution-paths.mjs';
import {blockFrom,inputs} from './execution-first.mjs';

const read=name=>JSON.parse(readFileSync(new URL('./'+name+'.json',import.meta.url)));
const vectors=[
  {
    "folder": "renewal",
    "hash": "0x254fb80109f84927a3abfe0a63b198954138bb1a1d379492164589904198e1db",
    "target": "0x87b96892ed0fbdbdc988a45c6cff86dbf6d297765faeac65931e81e34a107be7",
    "finalizedRoot": "0xc7b30e779efdf8c76386d00a5d1046591305b070fd0d627d902443b8f25aedc5",
    "skips": 2,
    "links": 60
  },
  {
    "folder": "corroboration",
    "hash": "0xe1d7d584ba1953322eb56ac638a35ecd5b778107bb546289db244477edbdc42c",
    "target": "0xa1ccb8b99e73b26f7b5b7dfa69373cf65bc69a782dd76ced18a73d8239552754",
    "finalizedRoot": "0xe5bca815c5c6568383fee78f220564949b58d7b323f40540026f5c277d06b004",
    "skips": 5,
    "links": 57
  },
  {
    "folder": "peer-cycle",
    "hash": "0x9bbbd78caa64a68af75aaf054a2105428267a9e473e0b3f20877ce54b0f0a6ac",
    "target": "0x8f1e4f839b773e8c63f85f2fa19de73c7b0ba9edd787ffbb4a43e9e41c6222e7",
    "finalizedRoot": "0xa83bfac05a0b2f9c1ab638455ba7c10a2e1aed404d54233d92baf1efdc5c8efe",
    "skips": 1,
    "links": 61
  }
];
function fixture(v){
  const short=read(v.folder+'/short'),origin=read(v.folder+'/origin'),path=read(v.folder+'/parents');
  const n=path.headers.findIndex(h=>h.slot===short.tip.data.finalized_header.beacon.slot);
  assert(n>=0);
  path.headers=path.headers.slice(n);
  const block=short.execution;
  return [block,v.hash,v.finalizedRoot,path,origin.proof,short.at];
}

for(const v of vectors)test(v.folder+' execution parent and storage lead to the same start',async()=>{
  const args=fixture(v);
  const r=await backtrack(...args);
  assert.equal(r.root,v.target);
  assert.equal(r.root,tree(read(v.folder+'/short').start.data.header.beacon));
  assert.equal(r.skippedSlots,v.skips);
  assert.equal(r.fromExecution,v.links);
  assert.equal(r.links,r.fromExecution+2);
});

test('refuse conflicting histories and every broken link from both ends',async()=>{
  let count=0;
  for(const v of vectors){
    const args=fixture(v);
    for(let i=0;i<args[3].headers.length;i++){
      const copy=structuredClone(args);
      copy[3].headers[i].body_root='0x'+'a'.repeat(64);
      await assert.rejects(backtrack(...copy));count++;
    }
    for(const other of vectors.filter(x=>x!==v)){
      for(const index of [0,1,2,3,4]){
        const copy=structuredClone(args);
        copy[index]=fixture(other)[index];
        await assert.rejects(backtrack(...copy));count++;
      }
    }
  }
  assert.equal(count,217);
});

test('slot, storage, time and raw-header controls',async()=>{
  const args=fixture(vectors[2]);
  const edits=[
    a=>a[0].parentBeaconBlockRoot=vectors[0].target,a=>a[0].slotNumber='0x1',
    a=>a[0].stateRoot=vectors[1].hash,a=>a[1]='0x'+'0'.repeat(64),
    a=>a[3].headers.pop(),a=>a[3].headers.splice(2,1),a=>a[3].headers.reverse(),
    a=>a[3].headers.push(a[3].headers.at(-1)),a=>a[3].network=1,
    a=>a[4].accountProof.pop(),a=>a[4].storageProof.pop(),
    a=>a[4].storageProof[1].value='0x1',a=>a[4].storageProof[0].value='0x2',
    a=>a[4].storageProof[0].proof.pop(),a=>a[5]+=3600
  ];
  for(const edit of edits){
    const m=structuredClone(args);edit(m);
    await assert.rejects(backtrack(...m));
  }
  const [b,h]=args;
  const until=boundary(b,h,args[5]).expires;
  assert.equal(boundary(b,h,until-1).expires,until);
  assert.throws(()=>boundary(b,h,until));
  assert.throws(()=>boundary(b,h,Number(BigInt(b.timestamp))));
  assert.equal(blockFrom({jsonrpc:'2.0',result:b,id:4}),b);
  assert.throws(()=>blockFrom({jsonrpc:'2.0',result:b,id:1,error:{}}));
});

test('no historical, sample or missing-observer path in the outside gate',()=>{
  const pin=i=>String(i).repeat(64);
  const pre=['joined','a','b','c','d','e','f','g','--current-inputs'];
  const run=['observers','current','15','c','pk','h','hk','old',pin(1),'dir',
    pin(2),'filePin','short',pin(3),'-','carry','a',pin(4),'b',pin(5),'--','later'];
  const aligned=inputs([...pre,...run]);
  assert.equal(aligned.parents,pin(3));
  assert.equal(aligned.b,'b');
  assert.equal(aligned.error,15);
  assert.deepEqual(inputs([...pre,'renew-observers','1','2','3','4','5','6',...run]),aligned);
  for(const [i,v] of [[0,'sample'],[1,'historical'],[2,'0'],[2,'61'],[19,pin(4)],[20,'-']]){
    const copy=run.slice();copy[i]=v;
    assert.throws(()=>inputs([...pre,...copy]));
  }
  assert.throws(()=>inputs(['short',...pre.slice(1),...run]));
});

test('stale, overlapping and rolled-back evidence fails, even after a successful join',async()=>{
  const args=fixture(vectors[2]);
  const x=await backtrack(...args);
  const {report,receipt}=read('peer-cycle/current-at-review');
  const prior=read('corroboration/eleven-recent');
  const observation=read('peer-cycle/origin');
  const notes='b'.repeat(64),captured=observation.began-50,e=15;
  const held=reservation(args[0],args[1],report.previous,notes,captured,e);
  assert.throws(()=>reservation(args[0],args[1],notes,notes,captured,e));
  assert.throws(()=>reservation(args[0],args[1],report.previous,notes,captured,0));
  checkTiming(held,prior,observation,report.checkedAt);
  for(const at of [observation.began-2*e,observation.began-121,prior.checkedAt]){
    assert.throws(()=>checkTiming({...held,at},prior,observation,report.checkedAt));
  }
  assert.throws(()=>checkTiming(held,prior,observation,x.expires-e));
  assert.throws(()=>checkTiming(held,prior,observation,observation.at-1));
  // This real, previously successful historical record has no outside node
  // captures. It must not pass as a separately observed current checkpoint.
  assert.equal(report.observerInputs,0);
  assert.throws(()=>bind(held,x,report,receipt,report.checkedAt));
  // Pure branch coverage only. Never return or store this synthetic case.
  const control={...report,observerInputs:2};
  const result=bind(held,x,control,receipt,x.expires-e-1);
  assert.equal(result.secondsRemaining,1);
  assert.equal(result.independentCustody,false);
  assert.equal(result.initialTrustEstablished,false);
  assert.throws(()=>bind(held,x,control,receipt,x.expires-e));
  assert.throws(()=>bind(held,x,control,receipt,report.checkedAt-1));
  for(const changed of [{rotations:1},{previous:notes},{execution:vectors[1].hash},
    {earlierCommitteeReplayed:false},{firstSignedRoot:vectors[0].target},
    {longHistoryRechecked:false},{laterExecution:args[1]},{nextCheckpoint:notes}]){
    assert.throws(()=>bind(held,x,{...control,...changed},receipt,report.checkedAt));
  }
});
