// Fixed historical controls only. The archive supplies no trust root.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {startCommittee,verifyFinality} from '../../observer/finality.mjs';
import {verifyLink,decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {history} from '../onboard/history.mjs';

const genesis=1655733600;
const load=(dir,f)=>decode(snapshot(join(dir,f+'.json')));
const now=1797352348; // Recorded sample time. Never a freshness allowance for a live client.
const root='0xe0cf20ec48ef7b2227d9e77af99a38dd7084b4648af71d52cd211ce34689ee8e';
const beacon='0x3ae7428fc36e13d2e9b01202c3cda423298612a7528c35d648e49dd4aa2682ab';
const execution='0xfe93c793f99f24761fc76702e1c1d8ab1eaa05a37ac9523d7838a7b70fa58816';

export const blocks=Object.freeze([
  Object.freeze({number:12332195,slot:11789248,
    hash:'0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5',
    childHash:'0xcb7c932dc602824d06057cc2a189e8062324d048fa92e65a6dc0269fc9b1dcfc',
    beacon:'0x9d647e34a1c402076a6f0a65ad6b9fc1539ffebb7a4583cb4e44251b6591dd5e'}),
  Object.freeze({number:12333044,slot:11790144,
    hash:'0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4',
    childHash:'0x435c60637dff7105edad53befdc8f8edee3d5af5f4a575c37b241ca74a831529',
    beacon:'0xc888099c6b78b84173a6ddde493586fd36a4adf256d1e52a90f015f5e9b0ce0e'})
]);

// These two Gloas examples have adjacent slots. In each example h+2 commits
// the target beacon root. Its parent h+1 names h. The beacon bootstrap must
// also commit to h. Neither adjacency nor wall clock alone proves ancestry.
export function bindTarget(target,agreed,prev,child,bootstrap){
  const {number:n,slot}=target;
  assert.ok(blocks.includes(target));
  assert.equal(agreed[n],target.hash);
  assert.equal(agreed[n+2],target.childHash);
  const check=(header,num,hash,when)=>{
    const record=verifySepoliaHeader(header,{hash,number:num,now,maxAgeSeconds:now,maxFutureSeconds:0});
    assert.equal(record.timestamp,genesis+12*when);
  };
  check(child,n+2,target.childHash,slot+1);
  check(prev,n+1,child.parentHash,slot);
  assert.equal(prev.parentHash,target.hash);
  assert.equal(child.parentBeaconBlockRoot,target.beacon);
  assert.equal(startCommittee(target.beacon,bootstrap).base,slot);
  assert.equal(bootstrap.data.header.execution_block_hash,target.hash);
  return {slot,beacon:target.beacon,block:n,hash:target.hash,child:child.hash};
}

export async function links(dir){
  const path=join(dir,'path.json');
  const verified=await verifyLink(beacon,execution,path);
  assert.deepEqual(verified.route,[12343878,12335687,12331887]);
  assert.equal(verified.checkpoint,11801472);
  assert.equal(verified.slot,11788928);
  assert.equal(verified.startingRoot,root);
  const targets=blocks.map(t=>bindTarget(t,verified.blocks,load(dir,'touch-'+(t.number+1)),
    load(dir,'touch-'+(t.number+2)),load(dir,'base-'+t.slot)));
  return {targets,verified};
}

export async function ancestry(periods,dir){
  const {targets,verified}=await links(dir);
  // Geth derives the later root from a versioned historical anchor via 338 rotations.
  const chain=await history(periods,join(dir,'selection.json'),join(dir,'path.json'));
  assert.equal(chain.Beacon,beacon);
  assert.equal(chain.Slot,11801472);
  assert.equal(chain.SignatureSlot,11801537);
  assert.equal(chain.Participants,499);
  assert.equal(chain.Rotations,338);
  assert.equal(chain.execution,execution);
  assert.equal(chain.startingRoot,root);
  assert.deepEqual({...chain.targets},verified.blocks);
  // Separately re-check the last rotation and BLS signature in JavaScript
  // starting at the older root committed by the authenticated EIP-4788 child.
  const {at,update}=load(dir,'selection');
  assert.equal(at,now);
  const batch=load(periods,1432);
  assert.equal(batch.length,8);
  const js=verifyFinality(root,{bootstrap:load(dir,'base-11788928'),update,
    transitions:[batch[7]],execution:load(dir,'path').headers[0]},at);
  assert.equal(js.bootstrapSlot,verified.slot);
  assert.equal(js.executionBlock,verified.route[0]);
  assert.equal(js.finalizedSlot,chain.Slot);
  assert.equal(js.finalizedBeaconRoot,chain.Beacon);
  assert.equal(js.executionHash,chain.execution);
  assert.equal(js.signatureSlot,chain.SignatureSlot);
  assert.equal(js.participants,chain.Participants);
  assert.equal(js.rotations.length,1);
  return {result:'PASS_WITHIN_SCOPE',scope:'SEPOLIA_HISTORY_RELATIVE_TO_PINNED_GETH_ROOT',
    archiveRoute:verified.route,chain,js,at,targets,initialTrustEstablished:false,
    independentOperatorVerified:false,publicCawDeploymentVerified:false,signingEnabled:false};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [periods,dir,...extra]=process.argv.slice(2);
    assert.ok(periods && dir && !extra.length);
    console.log(JSON.stringify(await ancestry(resolve(periods),resolve(dir)),null,2));
  }catch{
    console.error('INCOMPLETE. Check the archived period evidence, historical path and target headers.');
    process.exitCode=1;
  }
}
