// Public negative control independent of the private 170-block data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {rlp,data,hash} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {build} from './custody.mjs';
import {bindingOf} from './recover.mjs';
import {rawData} from './custody-archive-fixture.mjs';

function prepare(position){
  const src=rawData('example'),headers=[],batches=[];
  for(let n=1;n<=src.end;n++){
    const block=structuredClone(src.parts.blocks.get(n)[0]);
    const fields=ordinary(block);
    if(n>1)fields[0]=block.parentHash=headers.at(-1).hash;
    if(n===position)fields[12]=block.extraData='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex');
    block.hash=hash(rlp(fields.map(x=>data(x))));
    headers.push(block);
    const batch=src.parts.batches.get(n)?.[0];
    if(batch?.length)batches.push(batch.map(row=>({...row,blockHash:block.hash})));
  }
  const encoded=rows=>Buffer.from(rows.map(x=>JSON.stringify(x)+'\n').join(''));
  const opts={end:src.end,tip:headers.at(-1).hash,binding:bindingOf(src.roles),control:'example'};
  return build([encoded(headers),encoded(batches),src.raw[2]],opts);
}

test('a single derived header anywhere prevents a custody challenge, including a re-linked history',()=>{
  const challenge='2'.repeat(64);
  const run=prepare(0);
  assert(run.answer(run.receipt.commitment,challenge).response);
  for(const n of [1,6,12]){
    const held=prepare(n);
    assert.equal(held.receipt.scope,'DERIVED_PRACTICE_ONLY');
    assert.throws(()=>held.answer(held.receipt.commitment,challenge),/practice cannot answer/);
    assert.throws(()=>held.verify(held.receipt.commitment,challenge,'9'.repeat(64)),/practice cannot answer/);
  }
});
