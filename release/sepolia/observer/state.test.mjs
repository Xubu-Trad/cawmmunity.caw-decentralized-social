import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyRotation} from './witnesses.mjs';
import {beaconState} from './state.mjs';
const load=file=>JSON.parse(readFileSync(new URL(file+'.json',import.meta.url),'utf8'));
const p=load('previous-period'), r=load('rotation'), a=load('advanced-tip');
const tip=verifyRotation('0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990',11771904,12315964,
  {...p,...a,transitions:[p.transition,...r.transitions]},a.at);
const proof=load('beacon-state');

test('signed Sepolia checkpoint to EIP-4788 storage, hash pinned',async()=>{
  const out=await beaconState(tip,async(m,[address,keys,ref])=>{
    assert.equal(m,'eth_getProof');
    assert.deepEqual(ref,{blockHash:tip.executionHash,requireCanonical:true});
    assert.equal(address,proof.address);
    assert.deepEqual(keys,proof.storageProof.map(s=>s.key));
    return proof;
  });
  assert.equal(out.block,12331761);
  assert.equal(out.beaconStorageVerified,true);
  assert.equal(out.publicCawDeploymentVerified,false);
});
for(const [name,change] of Object.entries({
  account:x=>x.accountProof.pop(),
  code:x=>x.codeHash=tip.executionHash,
  address:x=>x.address='0x'+'12'.repeat(20),
  omitted:x=>x.storageProof.pop(),
  duplicate:x=>x.storageProof[1]=x.storageProof[0],
  claim:x=>x.storageProof[1].value='0x0',
  proof:x=>x.storageProof[0].proof.pop()
})) test('reject '+name,async()=>{
  const x=structuredClone(proof);
  change(x);
  await assert.rejects(beaconState(tip,async()=>x));
});
test('reject correct proof at another state root',async()=>{
  await assert.rejects(beaconState({...tip,stateRoot:r.execution.stateRoot},async()=>proof));
});
test('proof nodes are addressed by hash and may arrive in reverse order',async()=>{
  const x=structuredClone(proof);
  x.storageProof[0].proof.reverse();
  assert.equal((await beaconState(tip,async()=>x)).beaconStorageVerified,true);
});
