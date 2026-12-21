import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build,buildWithState} from './custody.mjs';
import {main,run} from './custody-round.mjs';

const file=s=>fileURLToPath(new URL(s,import.meta.url));
const inputs=['blocks.ndjson','receipts.ndjson','proofs.ndjson'].map(p=>file('example/'+p));
const frames=['before','after'].map(p=>file('example/'+p+'.json'));
const read=names=>names.map(f=>readFileSync(f));
const pins=JSON.parse(readFileSync(file('example/pins.json')));
const text=read(inputs),proofs=read(frames);
const a=buildWithState(text,pins,proofs);
const b=buildWithState([...text].reverse(),pins,proofs);
const legacy=build(text,{...pins,control:'example'});
const id='17'.repeat(32),q='22'.repeat(32);
const offer=(reader,side)=>run(reader,'offer',side,id,[]).offer;
const pair=[offer(a,'a'),offer(b,'b')];
const sealed=run(a,'confirm','a',id,pair).seal;
const cut=[...pair,sealed,q],answer=run(b,'answer','b',id,cut).response;
const args=(operation,files=frames)=>[operation,'a',id,'example-state',pins.tip,pins.binding,...files,
  ...cut,answer,'--','records',...inputs];

test('post-outage storage round uses both state roots and reports exactly those points',async()=>{
  assert.equal(run(b,'confirm','b',id,pair).seal,sealed);
  const publicCounts=await main(args('check'));
  assert.equal(publicCounts.scope,'INVENTED_STORAGE_CONTROL');
  assert.deepEqual(publicCounts.checkedStorageHeights,[11,12]);
  assert.equal(publicCounts.priorViewsCompared,0);
  for(const k of ['independentCustody','publicFinality','timeProved','allHeightsStorageChecked',
    'originalOutageReproduced','priorPossessionProved','signingAuthorityRecovered'])
    assert.equal(publicCounts[k],false);
  assert.doesNotMatch(JSON.stringify(publicCounts),/mist|fern|0x|A light|recovered|walletNonce|response":/);
  const privateView=(await main(args('restore'))).recovered;
  assert(privateView.privateOutput&&privateView.accountStorageCompared);
  assert.equal(privateView.walletNonceRecovered,false);
  assert.deepEqual(privateView.checkedStorageHeights,[11,12]);
  assert.equal(privateView.changes.at(-1).height,12);
  assert.equal(privateView.history.posts[0].Writer,privateView.changes.at(-2).owner);
});

test('a matching receipt round cannot substitute for a state round in either direction',async()=>{
  const receipt=[offer(legacy,'a'),offer(legacy,'b')];
  assert.notEqual(a.receipt.commitment,legacy.receipt.commitment);
  assert.notEqual(pair[0],receipt[0]);
  assert.throws(()=>run(legacy,'confirm','a',id,pair));
  assert.throws(()=>run(b,'confirm','b',id,receipt));
  assert.throws(()=>build(text,{...pins,control:null}));
  await assert.rejects(main(['restore','a',id,'example',pins.tip,pins.binding,'example',
    ...cut,answer,'--','records',...inputs]));
});

test('missing, damaged and wrong-height snapshots cannot produce a partial profile',()=>{
  const call=files=>buildWithState(text,pins,files);
  for(const input of [null,[],[proofs[0]],[...proofs,proofs[0]],proofs.slice().reverse(),
    [proofs[0],proofs[0]],[proofs[0],proofs[1].subarray(1)]])
    assert.throws(()=>call(input));
  const changed=JSON.parse(proofs[1]);
  changed[4][0][2]='different body';
  assert.throws(()=>call([proofs[0],Buffer.from(JSON.stringify(changed)+'\n')]));
  for(const files of [frames.slice(0,1),frames.slice().reverse(),[frames[0],inputs[0]]]){
    const r=spawnSync(process.execPath,[file('custody-round.mjs'),...args('restore',files)],{encoding:'utf8'});
    assert.equal(r.status,2);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,/^INCOMPLETE/);
  }
});

test('the private checklist requires both snapshots in the elected storage mode',async()=>{
  const ready=files=>main(['ready','a',id,'example-state',pins.tip,pins.binding,...files,...pair,
    sealed,'--','records',...inputs]);
  assert.deepEqual((await ready(frames)).checkedStorageHeights,[11,12]);
  await assert.rejects(ready(frames.slice().reverse()));
  await assert.rejects(ready([frames[0],frames[0]]));
});
