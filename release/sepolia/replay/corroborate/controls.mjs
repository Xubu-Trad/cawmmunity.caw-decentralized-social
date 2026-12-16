// Local-only public evidence controls. No RPC calls or key files.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {verify} from './witness.mjs';
const [choice,history,dir,digest]=process.argv.slice(2);
const baseline=await verify(dir,choice,history,digest);
const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
const sha=x=>createHash('sha256').update(encode(x)).digest('hex');
const replace=hex=>hex.slice(0,-1)+(hex.endsWith('0')?'1':'0');
const files=['witness.json','pki/external.json','pki/receipt.json','pki/link.json'];
if(baseline.carry.length)files.push('follow.json');
const passed=[];
async function reject(label,change,wrongPin=false){
  const [w,pki,receipt,link,carry]=files.map(name=>decode(snapshot(join(dir,name),3<<20)));
  const policy=decode(snapshot(choice,4096));
  change({w,pki,receipt,link,carry,policy});
  // Rehash every envelope: the meaningful controls reach inner verification.
  receipt.linkSha256=sha(link);
  pki.receiptSha256=sha(receipt);
  w.external=sha(pki);
  w.follow=carry?sha(carry):null;
  const path=mkdtempSync(join(tmpdir(),'dual-'));
  const save=(file,x)=>writeFileSync(join(path,file),encode(x),{mode:0o600,flag:'wx'});
  try{
    mkdirSync(join(path,'pki'));
    save('prior.json',policy);
    const records=[w,pki,receipt,link,carry];
    files.forEach((file,i)=>save(file,records[i]));
    await assert.rejects(verify(path,join(path,'prior.json'),history,wrongPin?replace(digest):sha(w)),undefined,label);
    passed.push(label);
  } finally {
    for(const file of [...files,'prior.json'])if(existsSync(join(path,file)))unlinkSync(join(path,file));
    rmdirSync(join(path,'pki'));rmdirSync(path);
  }
}
await reject('separate digest',()=>{},true);
await reject('other prior root',({policy,w})=>{policy.root=replace(policy.root);w.policy=sha(policy)});
await reject('different provider pin',({pki})=>{pki.authorities[1].spkiSha256='a'.repeat(64)});
await reject('conflicting provider roots',({pki})=>{const f=pki.statements[0].data.finalized;f.root=replace(f.root)});
await reject('optimistic full node',({pki})=>{pki.header.execution_optimistic=true});
await reject('unrelated historical state',({link})=>{link.headers.at(-1).parentBeaconBlockRoot=replace(link.headers.at(-1).parentBeaconBlockRoot)});
await reject('invalid ring proof',({link})=>{const nodes=link.proofs[0].storageProof[0].proof;nodes[0]=replace(nodes[0])});
await reject('future capture',({w})=>{w.time+=86400});
await reject('stale enrollment',({pki})=>{pki.at-=3601});
await reject('invalid execution branch',({w})=>{const b=w.tip.data.finalized_header.execution_branch;b[0]=replace(b[0])});
await reject('changed tip signature',({w})=>{const a=w.tip.data.sync_aggregate;a.sync_committee_signature=replace(a.sync_committee_signature)});
await reject('too few participants',({w})=>{w.tip.data.sync_aggregate.sync_committee_bits='0x'+'00'.repeat(64)});
if(baseline.rotations.length){
  await reject('missing rotation',({w})=>{w.steps.shift()});
  await reject('changed next keys',({w})=>{const k=w.steps[0].update.data.next_sync_committee.pubkeys;k[0]=replace(k[0])});
  if(baseline.rotations[0].finalizedSlot<baseline.prior.slot){
    await reject('substituted bridge keys',({w})=>{const a=w.steps[0].bridge.bootstrap.data.current_sync_committee;a.pubkeys[0]=replace(a.pubkeys[0])});
    await reject('missing key bridge',({w})=>{w.steps[0].bridge=null});
  }
}
if(baseline.carry.length)await reject('unrelated later signed block',({carry})=>{carry.headers.at(-1).parentBeaconBlockRoot=replace(carry.headers.at(-1).parentBeaconBlockRoot)});
console.log(JSON.stringify({fingerprint:digest,offline:true,passed:passed.length,controls:passed},null,2));
