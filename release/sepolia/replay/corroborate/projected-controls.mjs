// Fixed-header controls. These do not check consensus or approve a deployment.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {one,goPath,compare} from './projected.mjs';
import {earlier,later,pair} from './acquire-accounts.mjs';
const [dir,p,q,...other]=process.argv.slice(2);
assert(dir&&p&&q&&!other.length);
const start={fingerprint:pair,checkpoint:11833600,execution:later,network:11155111,
  parentHash:'0x2686d4621bcd4810dd53840f6cc31867837f2ffc94ca1d31cb0fef34a88a0912',verifiedAncestry:true,signaturesAgree:true};
const input=(provider,h)=>decode(snapshot(join(dir,provider+'-'+h+'.json'),2<<20));
const older=input('panda',earlier),recent=input('thirdweb',later);
const yes=await one(start,earlier,older);
const again=await one(start,later,recent);
assert(yes.hash!==again.hash&&yes.route.length===5&&again.route.length===1);
const checked=[];
async function reject(label,change){
  const broken=structuredClone(older);
  change(broken);
  await assert.rejects(one(start,earlier,broken));
  checked.push(label);
}
await reject('later state in an earlier proof',x=>x.accounts=recent.accounts);
await reject('missing hop',x=>x.history.pop());
await reject('wrong intermediate header',x=>x.headers[2]=x.headers[1]);
await reject('unused account',x=>x.accounts.push(x.accounts[0]));
await reject('removed name contract proof',x=>x.accounts.pop());
await reject('wrong status',x=>x.accepted=true);
await reject('different height',x=>x.height=later);
await reject('other signed observation',x=>x.checkpoint='0'.repeat(64));
await reject('false balance',x=>x.accounts[0].balance='0x4');
await reject('absent payer',x=>x.accounts[0]=x.accounts[1]);
await reject('swapped projections',x=>[x.accounts[1],x.accounts[3]]=[x.accounts[3],x.accounts[1]]);
await reject('unrelated slot request',x=>x.accounts[0].storageProof=[{}]);
await reject('unknown history root',x=>x.history[0].storageHash='0x'+'00'.repeat(32));
await assert.rejects(one(start,earlier,older,(s,x)=>({...goPath(s,x),Nonce:999999})),/addresses disagree/);
checked.push('different independent nonce');
for(const [label,mutate] of [
  ['Geth path from another block',x=>x.headers[1]=x.headers[2]],
  ['Geth projection order',x=>x.accounts[2]=x.accounts[1]],
  ['Geth missing history word',x=>x.history[1].storageProof=[]],
  ['Geth proof for different state',x=>x.accounts[0]=recent.accounts[0]]
]){
  const wrong=structuredClone(older);
  mutate(wrong);
  assert.throws(()=>goPath(start,wrong),e=>e.status===1&&/INCOMPLETE/.test(String(e.stderr)));
  checked.push(label);
}
await assert.rejects(compare(start,'--pieces',p,p),/distinct/);
await assert.rejects(compare(start,'--pieces',q,p),/ENOENT/);
checked.push('identical input folders','wrong piece type');
console.log(JSON.stringify({scope:'PUBLIC_DATA_FIXED_HEADER_CONTROL',heights:[earlier,later],
  acceptedValid:2,refusals:checked.length,checks:checked,verifiesFinality:false,
  publicTransactions:false,signingEnabled:false,deploymentApproved:false},null,2));
