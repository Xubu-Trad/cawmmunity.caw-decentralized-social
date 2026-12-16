// Bind a new four-block comparison to the clock and branch in #96.
// Validate the path twice with different readers. A stored receipt or RPC label
// is never an input to a decision about the canonical branch.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {verifyFinality} from '../../observer/finality.mjs';
import {history} from '../onboard/history.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';

const pathTo=name=>fileURLToPath(new URL('../portable-inputs/points/'+name+'.json',import.meta.url));
const load=path=>decode(snapshot(path));
const beacon='0x3ae7428fc36e13d2e9b01202c3cda423298612a7528c35d648e49dd4aa2682ab';
const execution='0xfe93c793f99f24761fc76702e1c1d8ab1eaa05a37ac9523d7838a7b70fa58816';
const root='0xe0cf20ec48ef7b2227d9e77af99a38dd7084b4648af71d52cd211ce34689ee8e';
const slot=11801472;
const first=12339356;
const heights=[first,first+1,first+2,first+3];
export const reference=fileURLToPath(new URL('./branch.json',import.meta.url));

function pathWith(proof){
  const path=load(pathTo('path'));
  assert.deepEqual(path.targets,[12332195,12332197,12333044,12333046]);
  assert.equal(path.headers[0].hash,execution);
  assert.deepEqual(path.headers.map(x=>Number(x.number)),[12343878,12335687,12331887]);
  path.targets=heights;
  path.proofs[0]=proof;
  // The second step still proves the original EIP-4788 child. All four new
  // targets are covered by the first step, so require no spare storage paths.
  path.proofs[1].storageProof=path.proofs[1].storageProof.slice(0,1);
  return path;
}

export async function link(file,proof){
  const path=pathWith(proof);
  writeFileSync(file,JSON.stringify(path)+'\n',{flag:'wx',mode:0o600});
  const result=await verifyLink(beacon,execution,file);
  assert.deepEqual(result.route,[12343878,12335687,12331887]);
  assert.equal(result.checkpoint,slot);
  assert.equal(result.startingRoot,root);
  assert.equal(result.slot,11788928);
  assert.deepEqual(Object.keys(result.blocks),heights.map(String));
  return result;
}

export function match(branch,checks){
  assert.equal(checks.length,4);
  for(const [i,row] of checks.entries()){
    const n=heights[i];
    assert.equal(row.block,n);
    assert.match(branch[n],/^0x[0-9a-f]{64}$/);
    assert.equal(row.hash,branch[n]);
    if(i>0){
      const last=checks[i-1];
      assert.equal(row.parent,last.hash);
      assert.equal(row.anchors[0],last.anchors[1]);
      assert.equal(row.carried,true);
    }
  }
}

export async function finality(periods,external=reference){
  const folder=mkdtempSync(join(tmpdir(),'caw-branch-'));
  try{
    const file=join(folder,'path.json');
    const raw=snapshot(external);
    const proof=decode(raw);
    const linked=await link(file,proof);
    const observed=await history(periods,pathTo('selection'),file);
    assert.equal(observed.Beacon,beacon);
    assert.equal(observed.execution,execution);
    assert.equal(observed.Slot,slot);
    assert.equal(observed.SignatureSlot,11801537);
    assert.equal(observed.Participants,499);
    assert.equal(observed.Rotations,338);
    assert.equal(observed.startingRoot,root);
    assert.deepEqual({...observed.targets},linked.blocks);
    const {at,update}=load(pathTo('selection'));
    assert.equal(at,1797352348); // Historical observation only.
    const group=load(join(periods,'1432.json'));
    assert.equal(group.length,8);
    const js=verifyFinality(root,{bootstrap:load(pathTo('base-11788928')),update,
      transitions:[group[7]],execution:load(file).headers[0]},at);
    assert.equal(js.bootstrapSlot,linked.slot);
    assert.equal(js.executionBlock,linked.route[0]);
    assert.equal(js.finalizedSlot,slot);
    assert.equal(js.finalizedBeaconRoot,beacon);
    assert.equal(js.executionHash,execution);
    assert.equal(js.signatureSlot,observed.SignatureSlot);
    assert.equal(js.participants,observed.Participants);
    assert.equal(js.rotations.length,1);
    return {result:'PASS_WITHIN_SCOPE',scope:'SIGNED_HISTORICAL_SEPOLIA_RELATIVE_TO_GETH_REFERENCE',
      proofSha256:sha(raw),sampledAt:at,linked,observed,js,initialTrustEstablished:false,
      currentFinalityVerified:false,operatorIndependenceEstablished:false,signingEnabled:false};
  }finally{rmSync(folder,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [periods,extra,...rest]=process.argv.slice(2);
    assert.ok(periods && !rest.length);
    const checked=await finality(resolve(periods),extra?resolve(extra):reference);
    console.log(JSON.stringify(checked,null,2));
  }catch{
    console.error('INCOMPLETE. Check the period files, fixed observation and branch proof.');
    process.exitCode=1;
  }
}
