// Build only from the two public parent directories accepted by the pinned
// planner. Read no labels, block bodies, RPC envelopes or transaction lists
// into the dictionary. No import of locally funded trial material.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {plan} from '../../portable-inputs/plan.mjs';
import {readRecord,pathOf} from '../../block-range/parts/capture.mjs';
import {keccak256Hex} from '../../../../../reference/keccak256.mjs';
import {createDictionary,readDictionary,heights} from './dictionary.mjs';
import {records} from './records.mjs';

try{
  const [one,two,out,...extra]=process.argv.slice(2);
  assert(one&&two&&out&&!extra.length);
  const sources=[];
  for(const [i,dir] of [one,two].entries()){
    const base=pathOf(dir),height=heights[i];
    const accepted=await plan(height,base);
    const result=readRecord(new URL('../loss-'+height+'.json',import.meta.url));
    assert.equal(accepted.status,'PASS_WITHIN_SCOPE');
    assert.equal(accepted.inputSha256,result.restoredInputSha256);
    // Only canonical proof and code outputs. No arbitrary extra fields.
    const files=readdirSync(base);
    assert(files.length===4+result.metrics.accountBatches+result.metrics.supplemental+result.metrics.codes);
    const saved=records(base);
    assert.equal(saved.nodes.size,result.metrics.distinctNodes);
    assert.equal(saved.code.size,result.metrics.codes);
    for(const program of saved.code)assert(files.includes('code-'+keccak256Hex(program)+'.json'));
    sources.push(saved);
  }
  createDictionary(sources,out);
  console.log(JSON.stringify(readDictionary(out).summary,null,2));
}catch{
  console.error('INCOMPLETE. Supply verified public Sepolia inputs for both pinned examples and a new output folder.');
  process.exitCode=1;
}
