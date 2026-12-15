import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {checkBeaconWords,fixtures,links,observers,signed} from './verify.mjs';

const read=name=>JSON.parse(readFileSync(join(fixtures,name+'.json')));
const head=()=>read(11801184).headers[0];
const proof=()=>read('panda-roots');
const tmp=fn=>async()=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-points-'));
  try{await fn(dir)}finally{rmSync(dir,{recursive:true,force:true})}
};
const altered=(name,change)=>tmp(async dir=>{
  cpSync(fixtures,dir,{recursive:true});
  const file=join(dir,name+'.json');
  if(change){
    const v=read(name);
    change(v);
    writeFileSync(file,JSON.stringify(v)+'\n');
  }else unlinkSync(file);
  await assert.rejects(links(dir));
});

test('all three routes, both beacon proofs, no trust promotion',async()=>{
  const report=await links();
  assert.deepEqual(report.paths,[
    [12343612,12335421,12327230,12319039,12315964],
    [12342693,12334502,12326311,12318120,12315964],
    [12342546,12334355,12326164,12317973,12315964]
  ]);
  assert.equal(Object.keys(report.targets).length,4);
  for(const name of ['committeeHistoryChecked','executionReplayed','initialTrustEstablished',
    'operatorIndependenceEstablished','archiveCustodyVerified','signingEnabled','deploymentEnabled']){
    assert.equal(report[name],false);
  }
});
test('same ring slot from another cycle has a different timestamp',async()=>{
  // 12 seconds per slot. Advancing by 8,191 slots repeats both storage indices.
  const points=observers.map(p=>({...p,slot:p.slot-8191}));
  await assert.rejects(checkBeaconWords(head(),proof(),points),/timestamp mismatch/);
});
test('crossed beacon roots',async()=>{
  const points=observers.map((p,i)=>({...p,beacon:observers[1-i].beacon}));
  await assert.rejects(checkBeaconWords(head(),proof(),points),/parent root mismatch/);
});
test('duplicate point',async()=>{
  await assert.rejects(checkBeaconWords(head(),proof(),[observers[1],observers[1]]),/overlapping words/);
});
test('different header with the same label',async()=>{
  await assert.rejects(checkBeaconWords({...head(),stateRoot:read(11800224).headers[0].stateRoot},proof()));
});
test('missing second proof source',altered('tenderly-roots'));
test('missing timestamp',altered('panda-roots',doc=>{doc.storageProof.shift()}));
test('empty storage branch',altered('tenderly-roots',doc=>{doc.storageProof[3].proof=[]}));
test('wrong contract',altered('panda-roots',doc=>{doc.address='0x'+'01'.repeat(20)}));
test('truncated early route',altered(11800064,doc=>{doc.headers.pop()}));
test('missing middle proof',altered(11800224,doc=>{doc.proofs.splice(1,1)}));
test('uncommitted historical path',altered(11801184,doc=>{doc.targets.pop()}));
test('substituted bootstrap',altered(11800224,doc=>{doc.bootstrap=read(11800064).bootstrap}));
test('absent committee batches cannot produce signed status',tmp(async dir=>{
  await assert.rejects(signed(join(dir,'missing')));
}));
