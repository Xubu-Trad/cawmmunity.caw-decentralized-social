// Local fixtures for arithmetic and ordering, plus a consistency check of the
// published historical summary. Full execution has a separate reproduction step.
import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewedBinary,equalOutcomes} from './reviewed.mjs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {reconcile} from './compare.mjs';
import {decodeHeader} from './inputs.mjs';
const {encodeRlp,keccak256}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const charge=[['8','1','10'],['2','2','4']];
const totals={executionGas:'10',stateGas:'3',cumulativeGas:'14',blockGas:'10'};
const sample=[10,14].map((n,i)=>({
  transactionHash:'0x'+String(i).padStart(64,'0'),
  receipt:(i?'0x02':'0x')+encodeRlp([i?'0x01':'0x','0x0'+n.toString(16),'0x'+'00'.repeat(256),[]]).slice(2)
}));

test('legacy and typed prefixes, both choices of the larger component',()=>{
  const digest=reconcile(sample,totals,charge,structuredClone(charge));
  assert.match(digest,/^[0-9a-f]{64}$/);
  const reversed=charge.map(([x,y,z])=>[y,x,z]);
  const inverted={...totals,executionGas:'3',stateGas:'10'};
  assert.notEqual(digest,reconcile(sample,inverted,reversed,reversed));
  assert.throws(()=>reconcile(sample,{...inverted,executionGas:'4'},reversed,reversed),/executionGas/);
  assert.throws(()=>reconcile(sample,{...totals,stateGas:'4'},charge,charge),/stateGas/);
  assert.throws(()=>reconcile(sample,{...totals,blockGas:'14'},charge,charge),/blockGas/);
});

test('matching aggregate and smaller dimension still require row agreement',()=>{
  const balanced=[['8','2','10'],['2','1','4']];
  for (const [a,b] of [[balanced,charge],[charge,balanced]])
    assert.throws(()=>reconcile(sample,totals,a,b),/independent row 0/);
  const wrong=[['8','1','11'],['2','2','3']];
  assert.throws(()=>reconcile(sample,totals,wrong,wrong),/receipt prefix 0/);
  assert.throws(()=>reconcile(sample,totals,charge.slice(1),charge),/one charge/);
  assert.throws(()=>reconcile(sample,totals,charge,charge.concat(charge)),/one charge/);
  for(const value of [0,true,'','01','-1','0x02','1e1',' 1','18446744073709551616']){
    const rows=structuredClone(charge);
    rows[1][1]=value;
    assert.throws(()=>reconcile(sample,totals,rows,rows),/noncanonical gas/);
  }
});

test('require a linked header hash and exact Amsterdam header shape',()=>{
  const raw=encodeRlp(Array(21).fill('0x'));
  assert.throws(()=>decodeHeader(raw,'0x'+'00'.repeat(32)),/ancestor hash/);
  assert.throws(()=>decodeHeader(raw,keccak256(raw)));
});

test('six observations and exactly three carried transitions, kept conditional',()=>{
  const bytes=readFileSync(new URL('result.json',import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '2a8dc458abe7da313e27be99b8c4ba189550a2e3a6e2c2333a4c381ffed67b56');
  const report=JSON.parse(bytes);
  assert.equal(report.conditionalOnPinnedHeaders,true);
  for(const k of ['checkpointProvenance','independentOperator','publicCawState','currentBalance'])
    assert.equal(report[k],false);
  assert.equal(report.blocks.length,6);
  const totals={matched:0,successful:0,reverted:0,logs:0};
  for(const [i,block] of report.blocks.entries()){
    const {receipts:r}=block;
    for(const name in totals)totals[name]+=r[name];
    assert.equal(r.matched,r.successful+r.reverted);
    assert.equal(BigInt(r.blockGas),[BigInt(r.executionGas),BigInt(r.stateGas)].reduce((a,b)=>a>b?a:b));
    assert.equal(block.negative.twoEnginePlusOne,'REJECTED');
    assert.equal(block.after.word,block.parentHash);
    assert.equal(block.carried,i>=3);
    if(!block.carried)continue;
    const prev=report.blocks[i-1];
    assert.equal(prev.block+1,block.block);
    assert.equal(prev.hash,block.parentHash);
    assert.equal(prev.stateRoot,block.parentState);
    assert.equal(prev.receipts.blockGas,block.parentGas);
    assert.notEqual(prev.receipts.cumulativeGas,block.parentGas);
    assert.deepEqual(prev.after.history,block.before.history);
    assert.equal(new Set(block.negative.rejectedInputs).size,6);
  }
  assert.deepEqual(report.totals,totals);
  assert.deepEqual(totals,{matched:1028,successful:982,reverted:46,logs:2455});
  const end=report.blocks.at(-1);
  assert.equal(end.before.funding,null);
  assert.equal(end.after.funding.wei,'2500000000000000000');
});

test('an operator can bind an independently reviewed build without replacing the reference digest',()=>{
  const a=reviewedBinary([]);
  const b='f'.repeat(64);
  assert.notEqual(a,b);
  assert.equal(reviewedBinary([],a),a);
  for(const opts of [[],['--operator-reviewed-binary'],['--unknown',b],['--operator-reviewed-binary',b,'more']])
    assert.throws(()=>reviewedBinary(opts,b));
  assert.throws(()=>reviewedBinary(['--operator-reviewed-binary',b]));
  assert.throws(()=>reviewedBinary(['--operator-reviewed-binary',b],a));
  assert.throws(()=>reviewedBinary(['--operator-reviewed-binary','xx'],'xx'));
  assert.equal(reviewedBinary(['--operator-reviewed-binary',b],b),b);
  const reference=JSON.parse(readFileSync(new URL('result.json',import.meta.url)));
  const separate={...structuredClone(reference),binarySha256:b};
  assert.deepEqual(equalOutcomes(reference,separate,b),{sameBinary:false,reference:a,compared:b});
  assert.throws(()=>equalOutcomes(reference,separate,a));
  separate.blocks[0].receipts.executionGas='1';
  assert.throws(()=>equalOutcomes(reference,separate,b));
});
