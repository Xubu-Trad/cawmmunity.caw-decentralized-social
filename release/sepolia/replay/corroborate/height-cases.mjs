// Refuse changed inner proofs after the separately chosen observation is
// authenticated. The CLI additionally checks the whole packet fingerprint.
import {verify} from './witness.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {check} from './by-height.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const [policy,history,folder,pin,height,file,digest,...other]=process.argv.slice(2);
assert(digest&&!other.length);
const start=await verify(folder,policy,history,pin,false);
const payload=snapshot(file,2*1024*1024);
assert.equal(createHash('sha256').update(payload).digest('hex'),digest);
const p=decode(payload);
assert.equal(p.height,Number(height));
const valid=await check(start,p.height,p);
assert(valid.historyProofs>=1 &&valid.accountProofs===4);
const flip=s=>s.slice(0,-1)+(s.endsWith('0')?'1':'0');
const cases={
 network:x=>x.network=1,
 root:x=>x.checkpoint=flip(x.checkpoint),
 height:x=>x.height++,
 differentPath:x=>x.headers.reverse(),
 extraHeader:x=>x.headers.push(x.headers[0]),
 missingHeader:x=>x.headers.pop(),
 firstState:x=>x.headers[0].stateRoot=flip(x.headers[0].stateRoot),
 lastState:x=>x.headers.at(-1).stateRoot=flip(x.headers.at(-1).stateRoot),
 missingHop:x=>x.history.pop(),
 extraHop:x=>x.history.push(x.history[0]),
 contract:x=>x.history[0].address=flip(x.history[0].address),
 index:x=>x.history[0].storageProof[0].key=flip(x.history[0].storageProof[0].key),
 historyBranch:x=>x.history[0].storageProof[0].proof.pop(),
 blockAnswer:x=>x.history[0].storageProof[0].value=flip(x.history[0].storageProof[0].value),
 payer:x=>x.accounts[0].address=flip(x.accounts[0].address),
 payerBalance:x=>x.accounts[0].balance=flip(x.accounts[0].balance),
 payerNonce:x=>x.accounts[0].nonce=flip(x.accounts[0].nonce),
 accountProof:x=>x.accounts[0].accountProof.pop(),
 unrelatedSlots:x=>x.accounts[0].storageProof.push({}),
 missingProjection:x=>x.accounts.pop(),
 extraProjection:x=>x.accounts.push(x.accounts[0]),
 substitute:x=>x.accounts[2]=x.accounts[3],
 reorder:x=>x.accounts.reverse(),
 differentAbsentBranch:x=>x.accounts[3].accountProof.pop(),
 approval:x=>x.signingEnabled=true,
};
const refused=[];
for(const [name,mutate] of Object.entries(cases)){
 const changed=structuredClone(p);
 mutate(changed);
 assert.notDeepEqual(changed,p,name);
 await assert.rejects(check(start,p.height,changed),name);
 refused.push(name);
}
assert.deepEqual(await check(start,p.height,p),valid);
console.log(JSON.stringify({scope:valid.scope,packet:digest,control:'original passed before and after',refused},null,2));
