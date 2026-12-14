// Offline controls use only pinned public references. No outside endpoint or account.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {tree,readHeader,before,clock} from './header.mjs';
import {match,separate,pinned,verify} from './first.mjs';
import {reconcile} from './replay.mjs';

const file=s=>fileURLToPath(new URL(s,import.meta.url));
const read=s=>JSON.parse(readFileSync(file(s),'utf8'));
const config=read('../accounts/operators.example.json');
const first=read('record/first.json');
const m=read('record/bundle.json');
const head=read('report.json');
const source=read('record/sources/source.json');
const prior=read('record/prior.json');
const link=read('record/sources/head/link.json');
const proof=read('record/sources/head/bridge/finality.json');
const tls=first.spki;
const tuple=()=>structuredClone([first,head,source,prior,link,proof,m.at]);
const options={configFile:file('../accounts/operators.example.json'),configSha256:m.configSha256,
  tlsPin:tls,dir:file('record'),digest:head.digest,periods:process.env.CAW_PERIODS,
  slot:String(head.checkpoint),root:head.beacon};
const fake='0x'+'12'.repeat(32);

test('SSZ matches the earlier independently collected beacon bootstrap',()=>{
  const bootstrap=read('../accounts/record/head/link.json').bootstrap;
  assert.equal(tree(bootstrap.data.header.beacon),'0x9231aa1e0e4d5217b95ec7964922e1eda73a0002587ad2a5c1f3e1a09ca9a62f');
});
test('recorded observations agree in order',()=>{
  separate(config,tls);
  const result=match(...tuple());
  assert.equal(result.beacon,head.beacon);
  assert.ok(head.checkpoint>head.priorSlot && head.descendant.slot>head.checkpoint);
  assert.equal(result.committeeRotations,337);
});
test('first header is finalized relative to collection only',()=>{
  const tip=readHeader(first.finalized);
  const until=1655733600+head.checkpoint*12+3600;
  assert.equal(clock(tip,until),head.checkpoint);
  assert.throws(()=>clock(tip,until+1));
  assert.throws(()=>before(first,first.at-1));
});
for(const [name,change] of [
  ['optimistic response',r=>r.execution_optimistic=true],
  ['unfinalized response',r=>r.finalized=false],
  ['side fork',r=>r.data.canonical=false],
  ['coerced finality',r=>r.finalized='true'],
  ['wrong SSZ root',r=>r.data.root=fake],
  ['truncated signature',r=>r.data.header.signature='0x11'],
  ['extra field',r=>r.data.header.message.extra='1'],
  ['decimal ambiguity',r=>r.data.header.message.slot='0'+head.checkpoint],
  ['overflow',r=>r.data.header.message.proposer_index='18446744073709551616'],
  ['altered state',r=>r.data.header.message.state_root=fake],
  ['altered body',r=>r.data.header.message.body_root=fake],
  ['wrong parent',r=>r.data.header.message.parent_root=fake]
]) test('reject '+name,()=>{
  const copy=structuredClone(first.checkpoint);
  change(copy);
  assert.throws(()=>readHeader(copy));
});
for (const [name,change] of [
  ['genesis',t=>t[0].chain.data.genesis_validators_root=fake],
  ['foreign URL',t=>t[0].origin='https://example.test'],
  ['out of sequence',t=>t[2].at=t[0].at-1],
  ['host latency',t=>t[2].at=t[0].at+121],
  ['long collection',t=>t[6]=t[0].at+481],
  ['wrong checkpoint',t=>t[1].beacon=fake],
  ['wrong historical root',t=>t[1].priorRoot=fake],
  ['wrong execution slot',t=>t[2].epoch.slotNumber=t[2].child.slotNumber],
  ['different bootstrap',t=>t[4].bootstrap.data.header.beacon.body_root=fake],
  ['different committee tip',t=>t[5].update.data.finalized_header.beacon.state_root=fake],
  ['neighboring tip',t=>t[1].descendant.slot++],
  ['bootstrap mistaken for prior',t=>t[3]=t[0].checkpoint],
  ['changed child with consistent internal root',t=>{
    const {data}=t[0].child;
    data.header.message.parent_root=fake;
    data.root=tree(data.header.message);
  }],
  ['substituted later block',t=>t[2].tip.hash=fake],
  ['changed ancestry',t=>t[1].descendant.confirmedAncestor=fake]
])test('reject '+name,()=>{
  const row=tuple();
  change(row);
  assert.throws(()=>match(...row));
});
test('deny key reuse or origin reuse',()=>{
  assert.throws(()=>separate(config,config.recent.spki));
  assert.throws(()=>separate({...config,beacon:first.origin},tls));
  assert.throws(()=>separate(config,''));
});
test('no re-enrollment from a bundled root',async()=>{
  for(const opts of [{slot:undefined},{slot:head.checkpoint},{slot:'0'+head.checkpoint},
    {root:fake},{tlsPin:'e'.repeat(64)},{digest:'e'.repeat(64)},{configSha256:'a'.repeat(64)}]){
    await assert.rejects(verify({...options,...opts}));
  }
  assert.throws(()=>pinned(file('record/bundle.json'),m.first));
});
test('repeat both finality readers with pinned history',async()=>{
  assert.ok(options.periods,'Set CAW_PERIODS to your committee history directory');
  const actual=await verify(options);
  assert.deepEqual(actual.report,head);
});
test('different receipt, account witness, root or count fails even with the right head',()=>{
  const history=read('../accounts/verified.json');
  const baseline=structuredClone(history);
  const verified={...history.checkpoint,beacon:head.beacon,descendant:head.descendant};
  history.checkpoint=verified;
  history.source={...history.source,root:head.beacon,finalized:head.descendant.hash,pin:m.pin};
  const ok={options:{pin:m.pin},report:head,verified};
  const digest=history.blocks[0].binarySha256;
  const compare=h=>reconcile(ok,h,baseline,digest);
  assert.equal(compare(history).blocks.length,2);
  for(const act of [b=>b.receipts.orderedSha256='0'.repeat(64),b=>b.accounts.orderedSha256='1'.repeat(64),
    b=>b.receipts.reverted=0,b=>b.stateRoot=fake,b=>b.transactionsRoot=fake,b=>b.receiptsRoot=fake]){
    const bad=structuredClone(history);
    act(bad.blocks[1]);
    assert.throws(()=>compare(bad));
  }
});
