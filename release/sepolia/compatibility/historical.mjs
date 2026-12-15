// No network. Restore only the enumerated public files to a new directory.
// Offline pins identify the old observation. They confer no new trust.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {decode} from '../replay/independent/anchor.mjs';
import {snapshot} from '../replay/independent/acquire.mjs';
import {genesis} from '../pilot/plan.mjs';
import {extend} from '../pilot/history.mjs';
import {preflight} from '../pilot/preflight.mjs';
import {address,sha} from '../pilot/roots.mjs';
import {usable} from './observe.mjs';

const take=(name,limit)=>snapshot(fileURLToPath(new URL(name,import.meta.url)),limit);
const names=['prior.json','first.json','bundle.json','sources/head/link.json','sources/head/receipt.json',
  'sources/head/checkpoint.json','sources/head/bridge/link.json','sources/head/bridge/finality.json',
  'sources/source.json','sources/policy.json','panda.json','tenderly.json'];
const ids=['panda','tenderly'];
const pins=['bb8bee4699c1de9133d6c0aef6be95160c7ced7e5afdbf57df9e54931386b039',
            'aa1c3038333ca5db6935b9f679b9bf1ab0e5a41b84be6f623f6efadd83cf33cf'];
export const checkpoint={
  slot:'11800352',root:'0xa41c0bf1dde9047f129f747a5abf16f04a9f60f215d2336736d8ad862406e67e',
  digest:'c311acdaab27634fa5520f9cf533008163d113b6be23414d611d92f2a9c29b5b'};
export const headerPin='0x3e2d1e84e99e238d525540c96af0e319ab5c6a4662c5ad7a0da9aa8ec70fb146';
export function unpack(bytes=take('observation.b64',180000)){
  assert.equal(sha(bytes),'bcaa827002bd298be6e17cd7c715547639e21459ae251e72a133e7ab8b6e83f5');
  const packed=Buffer.from(bytes.toString('ascii'),'base64');
  assert.equal(sha(packed),'641004845f4a1e3966928b1eb43a8d4756cf47cb62063cb0308c59889d595cf1');
  const texts=JSON.parse(gunzipSync(packed,{maxOutputLength:400000}));
  assert.equal(texts.length,names.length);
  const raw={};
  for(const [index,name] of names.entries()){
    assert.equal(typeof texts[index],'string');
    raw[name]=Buffer.from(texts[index]);
    assert.ok(decode(raw[name]));
  }
  assert.equal(sha(raw['bundle.json']),checkpoint.digest);
  for(let j=0;j<2;j++)assert.equal(sha(raw[ids[j]+'.json']),pins[j]);
  assert.deepEqual(decode(raw['panda.json']),decode(raw['tenderly.json']));
  return raw;
}
export function advisory(sample=decode(take('headers.json',32768))){
  assert.equal(sample.result,'PASS_WITHIN_SCOPE');
  assert.equal(sample.authorizesDeployment,false);
  assert.equal(sample.authenticatedFinality,false);
  assert.equal(sample.approvedWei,'0');
  assert.equal(sample.chainId,11155111);
  assert.equal(sample.genesis,genesis);
  const result=sample.aligned[0].summary;
  assert.equal(result.hash,'0xca10a01864891d6beca08cb1f4fe602d7baa836ef1bb3f6ef1e20d72eb0085fa');
  assert.equal(result.block,12342843);
  for(const array of [sample.initial,sample.aligned]){
    assert.deepEqual(array.map(r=>r.id),['publicnode','panda','tenderly']);
    for(const item of array){
      assert.deepEqual(item.summary,usable(item.header,item.observedAt));
      assert.deepEqual(item.summary,result);
      assert.equal(item.tag,array===sample.initial?'finalized':'0x'+result.block.toString(16));
    }
  }
  return result;
}
export async function prepared(inputs){
  const dir=mkdtempSync(join(tmpdir(),'caw-archive-'));
  try{
    const raw=unpack(),periods=join(dir,'periods');
    for(const folder of ['sources','sources/head','sources/head/bridge'])mkdirSync(join(dir,folder),{mode:0o700});
    for(const name of names)writeFileSync(join(dir,name),raw[name],{mode:0o600,flag:'wx'});
    const evidence=await extend(inputs,periods,1440,async url=>{
      assert.ok(url.endsWith('updates?start_period=1439&count=1'));
      const compressed=take('../pilot/snapshots/period1439.gz',262144);
      assert.equal(sha(compressed),'7efab3d1c359f96e0d27c2eac7af67e3e144b956fb511f3592dc788ecd0aadfd');
      return decode(gunzipSync(compressed,{maxOutputLength:262144}));
    });
    assert.equal(evidence.indexSha256,'cd0eb02bff4c545936db044cbb76f799b26bf21de9f094b6c9a8455cec488e16');
    const checks=[];
    for(const [i,id] of ids.entries()){
      const result=await preflight({dir,periods,...checkpoint,file:join(dir,id+'.json')});
      assert.equal(result.evidenceSha256,pins[i]);
      checks.push(result);
    }
    const [account,second]=checks;
    assert.deepEqual({...account,evidenceSha256:pins[1]},second);
    assert.equal(account.hash,headerPin);
    assert.equal(account.stateRoot,'0xc900f05d4f0d51d1ce09f40b3fadb8e9b4052f5c848d0c29c56acd5fd48f88b0');
    assert.equal(account.address,address);
    assert.equal(account.wei,'2500000000000000000');
    assert.equal(account.nonce,'0');
    assert.equal(account.targets.length,3);
    assert.ok(account.allAbsent);
    assert.equal(account.checkpoint.rotations,338);
    assert.equal(account.approvedWei,'0');
    for(const k of ['independentOperatorProven','rootTrustEstablished','pendingNonceVerified','fundingHistoryVerifiedHere','signingEnabled','broadcastEnabled'])assert.equal(account[k],false);
    const {execution}=decode(raw['sources/head/bridge/finality.json']);
    const at=decode(raw['bundle.json']).at;
    const signed=usable(execution,at);
    assert.equal(signed.hash,account.hash);
    assert.equal(signed.block,account.block);
    assert.equal(signed.baseFeeWei,account.baseFeeWei);
    return {execution,report:{scope:'HISTORICAL_UNDER_STATED_PINS',checkTime:at,chain:account.chainId,
      observation:checkpoint.digest,rotations:account.checkpoint.rotations,signed,
      stateRoot:account.stateRoot,providers:ids.map((id,i)=>({id,sha256:pins[i]})),
      knownAccountWei:account.wei,nonce:account.nonce,absences:account.targets.filter(x=>x.absent).length,
      priorAdvisoryOnly:advisory(),initialTrustEstablished:false,independentControlEstablished:false,
      pendingNonceVerified:false,broadcastEnabled:false,approvedWei:'0'}};
  }finally{rmSync(dir,{force:true,recursive:true});}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,3,'expected pinned onboarding input directory');
  console.log(JSON.stringify((await prepared(process.argv[2])).report,null,2));
}
