import test from 'node:test';
import assert from 'node:assert/strict';
import {rangeHeaders,hash,rlp,data} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {rawData} from './custody-archive-fixture.mjs';
import {shifted} from './range-check.mjs';
import {recoverRange,recover,allTrialViews} from './recover.mjs';
import {walk,limits,commitment,anchor,encode} from './range-reader.mjs';
import {capture} from './range-capture.mjs';

const example=rawData('example');
const controls=shifted(example);
const genesis=example.parts.blocks.get(1)[0].parentHash.slice(2);
const opts=limits('12',genesis,example.roles);
const round='1b'.repeat(32);
const frame=anchor(opts,example.raw[0],example.raw[2]);
const from=rows=>Buffer.concat([...rows.values()].map(([first])=>encode(first)));
const raw=[from(controls.blocks),from(controls.batches),example.raw[2]];
const moved=anchor(limits('20',controls.blocks.get(1)[0].parentHash.slice(2),example.roles),raw[0],raw[2]);

test('outside range agrees with Geth but is distinct from the fixed example',()=>{
  assert.equal(commitment(frame,round),'243dc22f478ffcfdf5fe0e69ed55e046092885d40ed9323456ddeda0f1554901');
  for(const val of ['',genesis,frame.tip.slice(2),frame.binding,'0'.repeat(64)])
    assert.throws(()=>commitment(frame,val));
  for(const n of ['1','4','012','4097','1e2','+12'])
    assert.throws(()=>limits(n,genesis,example.roles));
  assert.throws(()=>anchor({...opts,origin:'0x'+'ab'.repeat(32)},example.raw[0],example.raw[2]));
  assert.throws(()=>anchor({...opts,end:11},example.raw[0],example.raw[2]));
  const roles=example.roles.slice().reverse();
  assert.notEqual(commitment(anchor(limits('12',genesis,roles),example.raw[0],example.raw[2]),round),
    commitment(frame,round));
  assert.throws(()=>anchor(opts,Buffer.concat([example.raw[0],encode([])]),example.raw[2]));
});

test('different origin, intervals, transfer height and later empty blocks leave the fixed trial untouched',()=>{
  const h=recoverRange(raw,moved),v=h.views.get(20);
  assert.equal(v.records.size,2);
  assert.equal(v.posts,2);
  assert.equal(h.changes.length,1);
  const m=h.changes[0];
  assert.equal(m.height,18);
  assert(m.writerAtPriorEpoch&&m.funded);
  assert.equal(v.records.get(m.token).owner,m.to);
  for(const key of ['credit','stake','direct','rewards','pending'])assert(BigInt(m[key])>0n);
  assert.throws(()=>allTrialViews(raw,moved));
  assert.throws(()=>recover(raw,{...moved,points:[moved.end]}));
  const first=walk(h,[]);
  assert(!first.complete&&first.stage===1);
  assert(first.ask.every(q=>q.method==='eth_getProof'&&q.params[2].blockHash===moved.tip&&
    q.params[2].requireCanonical===true&&q.params[1].length<=16));
  assert.throws(()=>walk(h,[['local-zero-v1']]));
  assert.throws(()=>recoverRange(raw,{...moved,origin:frame.origin}));
  assert.throws(()=>recoverRange([raw[0],example.raw[1],raw[2]],moved));
});

test('even a correctly rehashed last header cannot move time back or change parent',()=>{
  const headers=[...controls.blocks.values()].map(([v])=>ordinary(v));
  const last=headers.at(-1),before=headers.at(-2);
  const check=()=>rangeHeaders(headers,20,hash(rlp(last.map(x=>data(x)))),moved.origin);
  assert.equal(check(),last[3]);
  const correct=last[11];
  for(const value of [before[11],'0x01','0x010000000000000000']){
    last[11]=value;assert.throws(check);
  }
  last[11]=correct;
  last[0]=before[0];
  assert.throws(check);
});

test('the recorder takes no name, remote URL or inferred height',async()=>{
  for(const args of [
    ['start','block','12','parent','roles','work','80'],
    ['start','block','12','parent','roles','work','https://example.invalid'],
    ['start','block','12','parent','roles','work','1234','name'],
    ['start','block','12','parent','roles','work','65536'],
    ['resume','unknown','12','parent','roles','work','1234']
  ])await assert.rejects(capture(args),/explicit local source/);
});
