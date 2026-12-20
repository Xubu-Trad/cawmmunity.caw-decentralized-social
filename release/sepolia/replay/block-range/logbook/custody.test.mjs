import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build} from './custody.mjs';
import {allTrialViews,recover} from './recover.mjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
const read=name=>readFileSync(path('example/'+name));
const names=['blocks.ndjson','receipts.ndjson','proofs.ndjson'];
const files=names.map(read);
const pins={...JSON.parse(read('pins.json')),control:'example'};
const baseline='2a04c036a062ef154505626356c7ce8b9dc1793ecb98bdc3c25340134def3785';
const challenge='ab'.repeat(32);
const held=build(files,pins);
const receipt=held.answer(baseline,challenge);

test('every height following deployment and all interactions in stable order',()=>{
  const {receipt:r}=held;
  assert.equal(r.views,8);assert.equal(r.firstView,5);assert.equal(r.commitment,baseline);
  assert.deepEqual(r.activity,{publish:2,like:1,recaw:0,follow:0});
  for(const k of ['independentCustody','priorPossessionProved','captureTimeAuthenticated',
    'independentOperationProved','signingAuthorityRecovered','transactionReplay','publicFinality'])
    assert.equal(r[k],false);
  const again=build(files.map(raw=>Buffer.from(raw.toString().trim().split('\n').reverse().join('\n'))).reverse(),pins);
  assert.deepEqual(again.answer(baseline,challenge),receipt);
  assert(again.verify(baseline,challenge,receipt.response).matched);
  assert.doesNotMatch(JSON.stringify(receipt),/mist|fern|A light|0x|[Cc]redit|[Ss]take/);
});
test('match before opening either local account, preserve original writer across transfer',()=>{
  const view=held.read(baseline,challenge,receipt.response,'mist');
  assert.deepEqual(held.readTransfer(baseline,challenge,receipt.response),view);
  const last=view.changes.at(-1),first=view.changes[0];
  assert.notEqual(last.owner,first.owner);
  assert.equal(last.height,12);
  assert.equal(view.history.holderAtView,last.owner);
  assert.equal(view.history.posts.find(x=>x.Body==='A light in the valley. 灯').Writer,first.owner);
  assert.equal(view.history.stake,last.Stake);
  assert.equal(view.history.earnedDirect,last.Direct);
  assert.equal(view.history.rewards,last.Rewards);
  assert.equal(view.history.credit,last.Credit);
  assert(held.read(baseline,challenge,receipt.response,'fern').privateOutput);
  assert.throws(()=>held.read(baseline,challenge,receipt.response,'missing'));
});
test('changed commitment, other challenge, old answer and control mismatch produce no report',()=>{
  const other='cd'.repeat(32);
  assert.notEqual(held.answer(baseline,other).response,receipt.response);
  for(const v of ['','00'.repeat(32),baseline,pins.binding,pins.tip.slice(2)])assert.throws(()=>held.answer(baseline,v));
  assert.throws(()=>held.answer(other,challenge));
  assert.throws(()=>held.verify(baseline,other,receipt.response));
  assert.throws(()=>held.read(baseline,challenge,other,'mist'));
  assert.throws(()=>build(files,{...pins,control:other}));
  assert.throws(()=>build(files,{...pins,tip:'0x'+other}));
  assert.throws(()=>build(files,{...pins,binding:other}));
  assert.throws(()=>allTrialViews(files,{...pins,end:99}));
  assert.throws(()=>recover(files,{...pins,points:Array.from({length:17},(_,i)=>5+i)}));
});
test('reconstruct after supplying only the missing receipt set, never release partial state',()=>{
  const [blocks,rows,proofs]=files;
  const batches=rows.toString().trim().split('\n');
  const i=batches.findIndex(l=>JSON.parse(l)[0]?.blockNumber==='0xc');
  assert(i>=0);
  const [removed]=batches.splice(i,1);
  const partial=[blocks,Buffer.from(batches.join('\n')),proofs];
  assert.throws(()=>build(partial,pins));
  assert.throws(()=>build([...partial,Buffer.from(removed.replace('0xc','0xd'))],pins));
  assert.deepEqual(build([...partial,Buffer.from(removed)],pins).receipt,held.receipt);
  assert.throws(()=>build([blocks,rows],pins));
});
test('CLI returns private history only on explicit read, no partial stdout or private errors',()=>{
  const cli=(mode,fields,name='')=>spawnSync(process.execPath,[path('custody.mjs'),mode,'example',
    pins.tip,pins.binding,'example',...fields,...names.map(x=>path('example/'+x))],{input:name,encoding:'utf8'});
  const args=[baseline,challenge,receipt.response];
  const real=cli('read',args,'mist');
  assert.equal(real.status,0);
  assert(JSON.parse(real.stdout).privateOutput);
  assert.deepEqual(JSON.parse(cli('read-transfer',args).stdout),JSON.parse(real.stdout));
  const aggregate=cli('verify',args);
  assert.equal(aggregate.status,0);
  assert.doesNotMatch(aggregate.stdout,/A light|mist|fern|0x/);
  for(const bad of [cli('read',args,'unknownname'),cli('read',[...args.slice(0,2),challenge],'mist'),
    cli('verify',[baseline,baseline,receipt.response]),cli('read',args,'mist\nfern')]){
    assert.equal(bad.status,2);assert.equal(bad.stdout,'');
    assert.doesNotMatch(bad.stderr,/mist|fern|unknownname|\.ndjson|0x/);
  }
});
