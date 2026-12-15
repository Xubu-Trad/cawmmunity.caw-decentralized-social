import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exerciseAsset} from '../../release/sepolia/pilot/asset.mjs';
import {sha} from '../../release/sepolia/pilot/roots.mjs';
import {json} from '../../release/sepolia/pilot/history-reader.mjs';
import {names} from './names.mjs';
import {shares} from './shares.mjs';
import {local} from './nodes.mjs';

if(process.argv.length!==3)throw Error('Expected one local four.json artifact');
const prior=readFileSync(new URL('../../release/sepolia/pilot/results/asset.json',import.meta.url));
assert.equal(sha(prior),'70124ff1ac948e28c12d6f7e44f2557c4d9200e195946500daf34835bd555c5b');
// Fixed historical comparison only, with no claim of trust in this checkpoint.
const historical=exerciseAsset('0xee2e8f6c512ea1039e35ca6c30e540b7452264ca09e65ea212dc3be37370f55c');
assert.deepEqual(historical,JSON.parse(prior));
assert.equal(historical.behavior.syntheticState,true);
assert.equal(historical.facts.externalRootAuthenticated,false);
const run=await local(process.argv[2],async ctx=>({
  names:await ctx.branch(()=>names(ctx)),shares:await shares(ctx)
}));
const {sink,tiers,comparison}=run.result.names;
assert.equal(historical.behavior.sink,sink);
assert.equal(historical.behavior.charge,String(comparison[0].payerDebit));
assert.notEqual(historical.facts.codeHash,run.runtime);
assert.deepEqual(tiers.slice(0,8).map(x=>x.debited),
  historical.behavior.tiersCheckedWholeCAW.map(x=>BigInt(x)*10n**18n));
assert.equal(run.attempts>run.refusals,true);
const expected=readFileSync(new URL('./expected.json',import.meta.url),'utf8');
const value=JSON.stringify(JSON.parse(json(run)),null,2)+'\n';
assert.equal(sha(value),sha(expected),'scenario mismatch');
assert.equal(value,expected);
process.stdout.write(value);
