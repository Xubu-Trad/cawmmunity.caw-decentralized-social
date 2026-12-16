// Change the contents *after* checking the original fingerprint. Each
// rejection must come from interpretation, not the outer file digest.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {verify} from './witness.mjs';
import {check} from './lineage.mjs';

const [policy,periods,dir,pin,file,fingerprint,...extra]=process.argv.slice(2);
assert(!extra.length&&fingerprint);
const tip=await verify(dir,policy,periods,pin,false);
const bytes=snapshot(file,2*1024*1024);
assert.equal(createHash('sha256').update(bytes).digest('hex'),fingerprint);
const original=decode(bytes);
const valid=await check(tip,original);
const no=[],suffix=valid.route.length;
const flip=s=>s.slice(0,-1)+(s.endsWith('f')?'a':'f');
async function refuse(description,change){
  const start=structuredClone(tip),p=structuredClone(original);
  change(p,start);
  await assert.rejects(check(start,p),description);
  no.push(description);
}
await refuse('unverified ancestry',(_,t)=>{t.verifiedAncestry=false});
await refuse('signature disagreement',(_,t)=>{t.signaturesAgree=false});
await refuse('other network',(_,t)=>{t.network=1});
await refuse('other checkpoint',p=>{p.checkpoint=flip(p.checkpoint)});
await refuse('parent hash',(_,t)=>{t.parentHash=flip(t.parentHash)});
await refuse('execution number',(_,t)=>{t.execution++});
await refuse('slot',(_,t)=>{t.checkpoint++});
await refuse('too old',(_,t)=>{t.execution+=8191*4});
await refuse('missing proof',p=>p.proofs.pop());
await refuse('extra proof',p=>p.proofs.push(p.proofs[0]));
await refuse('missing donor',p=>p.headers.pop());
await refuse('surplus header',p=>p.headers.push(p.headers[0]));
await refuse('reordered history',p=>p.proofs.reverse());
await refuse('operator acceptance',p=>{p.independentCustody=true});
await refuse('project activation',p=>{p.publicTransactions=true});
await refuse('foreign block fields',p=>{p.headers[0].transactions=[]});
await refuse('substituted account',p=>{p.proofs[0].address=flip(p.proofs[0].address)});
await refuse('different code',p=>{p.proofs[0].codeHash=flip(p.proofs[0].codeHash)});
await refuse('unused slot',p=>{const a=p.proofs.at(-1).storageProof;a.push(a[0])});
await refuse('repeated key',p=>{const a=p.proofs.at(-1).storageProof;a[0]=a[1]});
for(let i=0;i<original.proofs.length;i++){
  await refuse('account path '+i,p=>p.proofs[i].accountProof.pop());
  await refuse('storage path '+i,p=>p.proofs[i].storageProof[0].proof.pop());
  await refuse('slot value '+i,p=>{const a=p.proofs[i].storageProof[0];a.value=flip(a.value)});
}
for(let i=0;i<original.headers.length;i++){
  const field=i<suffix?'stateRoot':['parentHash','receiptsRoot','transactionsRoot','parentBeaconBlockRoot'][i%4];
  await refuse('header '+Number(original.headers[i].number)+' '+field,p=>{
    const h=p.headers[i];h[field]=flip(h[field]);
  });
}
assert.deepEqual(await check(tip,decode(bytes)),valid);
console.log(JSON.stringify({acceptedBeforeAndAfter:true,refused:no.length,cases:no},null,2));
