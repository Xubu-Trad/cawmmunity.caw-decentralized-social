// Fixed synthetic inputs only. No account prompt, downloads, remote code,
// user-provided filenames, archive repairs or generated replacement pins.
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {bytes} from '../range-reader.mjs';
import {timeline} from './account-timeline.mjs';

export const pins=Object.freeze({
  outside:'6816c53ffcf0bd0ae6e0b8176ed8888fb46ecceae4fa6cd1bfabec49ac536709',
  original:'da4d9d4817a58ce4725d692d9cc1ec411398a5788bade88fa7c0cefeb1d9aa8e',
  inventory:'4e15184bde5f52d29fd4b9e1d09caf79e56ecbaed281da8b77b56f93a539a381'
});
export function sample(){
  const path=new URL('one-name.json.gz',import.meta.url);
  assert.ok(statSync(path).size<=32768);
  const raw=gunzipSync(readFileSync(path),{maxOutputLength:307884});
  assert.equal(bytes(raw),'64463176dd086517e3c96a48172adde1b189c11371719e146d813a3a4ae3bedd');
  return raw;
}
export function unpack(raw){
  const data=JSON.parse(raw);
  assert.equal(data.length,12);
  const [card,original,inventory,...records]=data.map(s=>Buffer.from(s,'utf8'));
  const proofs=new Map([11,12,15,16].map((height,i)=>[height,records[i+5]]));
  return {card,original,inventory,ordinary:records.slice(0,5),proofs};
}
const name=()=>'mist';
export const hold='Priority 1: independent recovery on hold / not yet independently witnessed.';
export function lesson(){
  const raw=sample();
  const story=timeline(unpack(raw),pins,name);
  const {scope:s,current,handoffs,points,actions,posts}=story;
  assert.deepEqual([s.through,s.names,s.receipts,s.posts],[17,2,24,3]);
  assert.deepEqual(s.heights,[11,12,15,16,17]);
  assert.deepEqual(handoffs.map(t=>[t.height,t.measured]),[[12,true],[16,true]]);
  assert.deepEqual(posts.map(p=>p.height),[8,13]);
  const payment=actions.find(a=>a.kind==='recaw');
  assert.equal(payment.post,posts[0].id);
  assert.equal(payment.writer,points[0].owner);
  assert.equal(payment.recipientAtAction,points[1].owner);
  assert.equal(payment.recipientNow,current.owner);
  assert.equal(new Set([payment.writer,payment.recipientAtAction,current.owner]).size,3);
  assert.ok(payment.creditedToSelection);
  const gap=unpack(raw);
  gap.proofs.delete(12);
  assert.throws(()=>timeline(gap,pins,name),{message:'wrong supplement size'});
  assert.throws(()=>timeline(unpack(raw),{...pins,outside:'a'.repeat(64)},name),
    {message:'outside observation changed'});
  const units=x=>{
    assert.equal(BigInt(x)%10n**18n,0n);
    return String(BigInt(x)/10n**18n);
  };
  return [
    hold,
    'One operator / fictional name / local software only. No custody or outage observed.',
    '17 blocks, 24 receipts, 2 names, 3 posts. Selected locally after all proofs.',
    'Block | period | credit | stake | direct to date | rewards to date | pending',
    ...points.map(p=>[p.height,p.epoch,...[p.credit,p.stake,p.direct,p.rewards,p.pending].map(units)].join(' | ')),
    'Test units. Credit includes pending rewards. Do not add earnings to credit.',
    'Both transfers carried all five amounts unchanged. Original posts at 8 and 13.',
    'Block 15 reCAW of post at 8: written in period '+payment.writerPeriod+
      ', name credited in period '+payment.recipientEpoch+', now held in period '+current.epoch+'.',
    'Charge '+units(payment.charge)+' = '+units(payment.direct)+' to name + '+units(payment.pool)+' to pool.',
    'Missing proof and wrong outside reference both stopped. Original save unconfirmed.',
    'END / FICTIONAL CHECK ONLY / ON HOLD'
  ].join('\n')+'\n';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.ok(process.argv.length===2&&!process.env.NODE_OPTIONS&&process.versions.node.startsWith('24.'));
    assert.deepEqual(process.execArgv,['--permission','--allow-fs-read=.']);
    const output=lesson();
    process.stdout.on('error',()=>{process.exitCode=2});
    process.stdout.write(output,error=>{if(error)process.exitCode=2});
  }catch{
    process.exitCode=2;
    console.error(hold+' INCOMPLETE. Use the documented command on a clean public copy. Keep any disagreement private.');
  }
}
