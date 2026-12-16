// Historical Sepolia R-02. No RPC, signing, contract or live balance path.
import {strict as assert} from 'node:assert';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decode,verifyLink} from '../../independent/anchor.mjs';
import {snapshot} from '../../independent/acquire.mjs';
import {verifyFinality} from '../../../observer/finality.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {word} from '../../../observer/state.mjs';
import {fixtures,observers,signed} from '../verify.mjs';

const here=fileURLToPath(new URL('./fixtures/',import.meta.url));
const read=file=>decode(snapshot(file));
const tip=observers[0], start=11789184, child=12332134, target=12332195;
const startRoot='0xf3ffa3af8a7e4df558483a663ecb48b7fc970ddb3c0f8a012dc969a902633daf';
const targetHash='0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5';
const height=12334502;
const middle='0x01b685aaae4fc7fb90151087a71a7029e1a896064765d2d05ed5506ef58b3954';
const state='0xdd24a686197fefbf40f610315673851b670b6bdb1d3f4fc6959c48d5283e2f2a';
const labels=['thirdweb','panda'];

export function inputs(){
  const original=read(join(fixtures,tip.slot+'.json'));
  return {
    plan:{schema:'caw-sepolia-history/1',bootstrap:original.bootstrap,slot:start,child,targets:[target],
      headers:[...original.headers.slice(0,2),read(join(here,'thirdweb-child.json'))],
      proofs:[original.proofs[0]]},
    parent:read(join(here,'thirdweb-parent.json')),
    bootstrap:read(join(here,'lodestar-start.json')),
    tipRecord:read(fileURLToPath(new URL('../../sepolia-tip.json',import.meta.url))),
    pairs:labels.map(k=>read(join(here,k+'-pair.json')))
  };
}

// Keep the original bounded verifier's on-disk input boundary intact.
async function walk(plan,pair){
  const dir=mkdtempSync(join(tmpdir(),'caw-r02-'));
  const file=join(dir,'path.json');
  let made=false;
  try{
    writeFileSync(file,JSON.stringify({...plan,proofs:[...plan.proofs,pair]}),{flag:'wx',mode:0o600});
    made=true;
    return await verifyLink(tip.beacon,tip.execution,file);
  }finally{
    if(made)unlinkSync(file);
    rmdirSync(dir);
  }
}

export async function check({plan,parent,bootstrap,tipRecord,pairs}){
  assert.equal(pairs.length,2);
  const keys=[child,target].map(n=>word(n%8191));
  assert.deepEqual(keys,[word(4679),word(4740)]);
  // The two independently requested responses share the first hop.
  // A matching value alone is insufficient. Verify both paths against the state.
  const route=[tip.height,height,child];
  assert.equal(plan.headers[1].hash,middle);
  assert.equal(plan.headers[1].stateRoot,state);
  for(const proof of pairs){
    assert.deepEqual(proof.storageProof.map(x=>x.key).sort(),keys);
    const link=await walk(plan,proof);
    assert.equal(link.checkpoint,tip.slot);
    assert.deepEqual(link.route,route);
    assert.equal(link.slot,start);
    assert.equal(link.startingRoot,startRoot);
    assert.deepEqual({...link.blocks},{[target]:targetHash});
  }
  // In this Gloas sample the bootstrap execution hash is the execution
  // parent of the block produced in the start slot, not the child hash.
  const now=Math.floor(Date.now()/1000);
  const block=verifySepoliaHeader(parent,{number:child-1,hash:plan.headers[2].parentHash,
    now,maxAgeSeconds:now,maxFutureSeconds:0});
  assert.equal(block.timestamp,1655733600+12*start);
  assert.equal(parent.parentHash,bootstrap.data.header.execution_block_hash);
  // Replay at the original observation clock. Never pass this as a fresh head.
  const {at,execution,update}=tipRecord;
  assert.equal(at,1797205661);
  const result=verifyFinality(startRoot,{bootstrap,execution,update},at);
  assert.equal(result.bootstrapSlot,start);
  assert.equal(result.finalizedSlot,11789248);
  assert.equal(result.executionBlock,target);
  assert.equal(result.executionHash,targetHash);
  assert.equal(result.participants,495);
  assert.equal(result.committeeSignatureVerified,true);
  return {scope:'R02_HISTORICAL_RELATIVE_TO_PINNED_OBSERVER',chainId:11155111,
    tip,route,middle,state,keys,responsesChecked:2,sharedFirstHop:true,
    parent:parent.hash,child:plan.headers[2].hash,slot:start,startingRoot:startRoot,
    observedAt:at,signatureSlot:result.signatureSlot,participants:result.participants,
    finalizedSlot:result.finalizedSlot,executionBlock:target,executionHash:targetHash,
    historicalSignatureVerified:true,longHistoryChecked:false,initialTrustEstablished:false,
    operatorIndependenceEstablished:false,archiveCustodyVerified:false,executionReplayed:false,
    publicCawDeploymentVerified:false,deploymentEnabled:false,signingEnabled:false};
}

export async function full(periods,data=inputs()){
  const r=await check(data);
  const earlier=await signed(periods);
  assert.ok(earlier.committeeHistoryChecked);
  assert.deepEqual(earlier.points[0],tip);
  assert.equal(earlier.targets[tip.height],tip.execution);
  assert.equal(earlier.targets[target],targetHash);
  return {...r,scope:'R02_HISTORICAL_RELATIVE_TO_GETH_ROOT',longHistoryChecked:true,
    rotations:earlier.committee.Rotations,laterSlot:earlier.committee.Slot,
    source:earlier.committee.Source};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,periods,...more]=process.argv.slice(2);
  try{
    assert.ok(!more.length&&((mode==='links'&&periods===undefined)||(mode==='signed'&&periods)));
    console.log(JSON.stringify(mode==='links'?await check(inputs()):await full(resolve(periods)),null,2));
  }catch{
    console.error('INCOMPLETE. Check both storage proofs, ancestor headers, committee evidence and inputs.');
    process.exitCode=1;
  }
}
