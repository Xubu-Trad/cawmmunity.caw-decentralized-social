// Check against independently collected public data, never a wallet.
import assert from 'node:assert/strict';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';
import {check} from './recheck.mjs';
const original=decode(snapshot(process.argv[2],262144));
assert.equal(check(original).proofCount,4);
const changes=[
 x=>x.header.stateRoot='0x'+'ff'.repeat(32),
 x=>x.header.number='0x1',
 x=>x.proofs.reverse(),
 x=>x.proofs.pop(),
 x=>x.proofs[0].balance='0x0',
 x=>x.proofs[0].accountProof.pop(),
 x=>x.proofs[1].address=x.proofs[2].address,
 x=>x.proofs[0].nonce='0x1',
 x=>x.proofs[0].storageProof.push({}),
 x=>x.proofs[0].accountProof[0]='0x00'
];
for(const [index,f] of changes.entries()){
 const next=structuredClone(original);
 f(next);
 assert.throws(()=>check(next),'control '+index);
}
console.log('Historical proof controls refused '+changes.length+'/'+changes.length);
