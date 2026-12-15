import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {checkSeal} from './seal.mjs';

function fixture(){
  const raw=readFileSync(new URL('../../pilot/snapshots/second.gz',import.meta.url));
  const docs=JSON.parse(gunzipSync(raw));
  const part=f=>JSON.parse(docs['record/sources/'+f+'.json']);
  const {bootstrap}=part('head/link');
  const {at,update,execution}=part('head/bridge/finality');
  return {root:'0xb09cd9a0625e4708197d0c1ee0e0c8a6166e2d6de9cc556b606c920094789a5a',
    at,data:{bootstrap,update,execution}};
}
const blob=x=>new Blob([JSON.stringify(x)]);
test('a user-supplied root and signed finality bind the exact historical header',async()=>{
  const {root,at,data}=fixture();
  const v=await checkSeal(root,blob(data),at);
  assert.equal(v.number,12339436);
  assert.equal(v.slot,11796832);
  assert.equal(v.hash,'0xcaf6a41a7ca5c1d58740bb73e786cac00fb435eb8a742e66b5adef25a0b8eff1');
  assert.ok(v.count>=342 && v.count<=512);
  assert.equal(v.stateRoot,data.execution.stateRoot);
  assert.ok(v.expires>at);
});
test('no automatic trust, time, committee, execution or file fallback',async()=>{
  const {root,at,data}=fixture();
  const wrong='0x'+'1'.repeat(64);
  for(const args of [[wrong,blob(data),at],[root,blob({...data,root}),at],
    [root,blob(data),at+7201],[root,blob(data),at-7200],
    [root,blob({...data,transitions:[data.update]}),at],[root,new Blob([new Uint8Array(524289)]),at],
    [root,blob({...data,execution:{...data.execution,hash:wrong}}),at]])
    await assert.rejects(checkSeal(...args));
  data.update.data.sync_aggregate.sync_committee_signature='0x'+'0'.repeat(192);
  await assert.rejects(checkSeal(root,blob(data),at));
});
