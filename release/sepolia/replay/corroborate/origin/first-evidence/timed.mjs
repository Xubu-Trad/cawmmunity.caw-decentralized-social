// Fixed public inputs only. Never combine these samples with private files.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectStart} from '../first-use.mjs';
import {hash,stamp,clock,encode} from '../collect.mjs';
import {age,chain,checkPublicHead} from '../common-window.mjs';
import {verifySepoliaHeader} from '../../../../observer/headers.mjs';
import {decode} from '../../../independent/anchor.mjs';
import {lookupRoots} from '../first-sample.mjs';

const inputs={};
function json(name){
  const bytes=readFileSync(new URL('./'+name+'.json',import.meta.url));
  inputs[name]=hash(bytes);
  return decode(bytes);
}
const plan=json('selection');
assert.equal(inputs.selection,'a7451214df6bcd4879df0293249b981d8361d2609070ce796e7bbaa3724287fa');
const a=json('beacon'),e=json('execution'),batch=json('batch'),bootstrap=json('bootstrap');
const packets=plan.proofSources.map(json);
const historical=false;
assert.equal(process.argv.length,2);
assert(plan.chain===chain&&plan.returnSlot===plan.slot+64&&
  plan.expiresExclusive===stamp(plan.slot)+1800-plan.error);
assert(a.scope==='PUBLIC_BEACON_ONLY'&&e.scope==='PUBLIC_EXECUTION_ONLY'&&
  batch.scope==='PUBLIC_BATCH_ONLY'&&[a,e,batch].every(r=>r.chain===chain));
assert(plan.marked+30<a.began&&age(plan.slot,a.began,a.end,15)&&
  a.end+30<e.began&&age(plan.returnSlot,e.began,e.end,15));
const first={schema:'caw/sepolia/outside-recent/1',chain,observedAt:a.end,slot:plan.slot,
  root:a.state.data.finalized.root};
checkPublicHead(a.state,first);
assert.deepEqual(e.block,e.repeat);
const b=verifySepoliaHeader(e.block,{now:e.end,maxAgeSeconds:1785,maxFutureSeconds:0});
assert([1,2].includes(plan.returnSlot-Number(e.block.slotNumber)));
const witness={schema:'caw/sepolia/outside-execution/1',chain,observedAt:e.end,
  height:b.number,hash:b.hash};
assert.deepEqual(batch.queried,packets.map(lookupRoots));
assert.deepEqual(batch.queried[0],batch.queried[1]);
assert(new Set(batch.queried[0]).size===4&&batch.queried[0][1]===first.root);
assert(batch.hashes.length===2&&batch.hashes.every(row=>row.length===4&&
  row[1]===hash(encode(bootstrap))));
assert(packets.every(p=>e.end+30<p.began&&p.end<=batch.end)&&
  batch.end<plan.expiresExclusive&&batch.end<=clock());
const result=await inspectStart({first,witness,groups:null,bootstrap,packets},
  historical?'public-replay':'public-test');
assert(result.scope===(historical?'PUBLIC_HISTORICAL_ONLY':'PUBLIC_TIMING_TEST_ONLY'));
assert(result.externalConfirmations===0&&!result.initialTrustEstablished&&!result.independentCustody);
console.log(JSON.stringify({inputs,result}));
