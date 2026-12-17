// Delete only this invocation's private temporary material. The standard
// report contains no raw payloads, test secrets, URLs or reusable actor data.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyFundedArtifacts} from '../funded-build.mjs';
import {checkedDigests,MeasurementFailure} from './measure.mjs';
import {build,compare} from './check.mjs';
import {fixture,baseline} from './fixture.mjs';
assert.equal(process.argv.length,3,'Pass only the independently rebuilt four.json');
const local=resolve(process.argv[2]);
verifyFundedArtifacts(JSON.parse(readFileSync(local)));
const expected=readFileSync(new URL('expected.json',import.meta.url),'utf8');
const dir=mkdtempSync(join(tmpdir(),'caw-public-history-'));
try{
  const exe=build(dir);
  // This returns only after the runner and both local Anvil nodes exit.
  const pins=fixture(local,dir);
  const {stable,volatile}=await compare({exe,local,dir,pins});
  const fingerprints=checkedDigests(stable,expected);
  const {before,after}=stable.stages;
  console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',baseline,...fingerprints,
    scope:stable.scope,independentOperators:false,publicTransactions:0,
    readerSearchMisses:2,oldSearchResults:[before.earlierSearch.status,after.earlierSearch.status],
    afterShutdown:true,checkedSnapshots:after.snapshots.length,
    acceptedInclusions:after.transactions-after.reverted,verifiedReverts:after.reverted,
    distinctNegativeControls:stable.checks.length,secondReader:'Geth 1.17.11',
    authorityRecovery:false,publishedTestnet:false,runs:volatile},null,2));
}catch(error){
  if(!(error instanceof MeasurementFailure))throw error;
  console.error(JSON.stringify({result:'INCOMPLETE',reason:error.code,
    measuredNormalizedSha256:error.measuredNormalizedSha256}));
  process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
