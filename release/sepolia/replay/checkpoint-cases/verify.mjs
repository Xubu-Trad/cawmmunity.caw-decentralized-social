// Bounded historical reproduction, never a source of initial trust or a live signing gate.
import assert from 'node:assert/strict';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {word, proveSlots} from '../../observer/state.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {decode, verifyLink} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {history} from '../onboard/history.mjs';

export const fixtures=fileURLToPath(new URL('./fixtures/',import.meta.url));
export const observers=Object.freeze([
  Object.freeze({slot:11800224,height:12342693,
    beacon:'0x795c8e8cd630705d27d3bb5691062aeb5f254ee7bfac5b5fe0b34987a1ca3284',
    execution:'0x2fd9f342013e9e4cbe612c90bfc69a6b99adf14fccf9162828940fee865eb5cf'}),
  Object.freeze({slot:11800064,height:12342546,
    beacon:'0xb06ed9b7f9950036a9bcb2276aef3921d53a0498228dc14c9d1609a32dc68211',
    execution:'0xb64148707f2e0b6695b1be3c34e25b89bf07353ccb06b5a65f193f8becca7589'})
]);
const later={slot:11801184,height:12343612,
  beacon:'0x195cfb0f5a2649bae493a8d3d3414afb43e5688d94841cd03c1a078624184d7a',
  execution:'0xee6469e74aa629ec4388c605479aa0b2dfafcdf9214f6da0ff97b64b096c2181'};
const origin='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const targets={
  12332195:'0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5',
  12333044:'0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4'
};
const address='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const read=file=>decode(snapshot(file));
const childTime=slot=>1655733600+12*(slot+1);
const fields=slot=>{
  const i=childTime(slot)%8191;
  return [word(i),word(i+8191)];
};

// Bind the EIP-4788 timestamp AND its parent beacon root. A modulo match alone is insufficient.
// This exact pair has an immediately following block at each slot + 1.
export async function checkBeaconWords(header,proof,points=observers) {
  const now=Math.floor(Date.now()/1000);
  const tip=verifySepoliaHeader(header,{hash:later.execution,number:later.height,
    now,maxAgeSeconds:now,maxFutureSeconds:0});
  assert.equal(points.length,2);
  const keys=points.flatMap(p=>fields(p.slot));
  assert.equal(new Set(keys).size,4,'overlapping words');
  const get=await proveSlots({stateRoot:tip.stateRoot,executionHash:later.execution},
    async()=>proof,address,code,keys);
  for(const p of points){
    const [time,root]=fields(p.slot);
    assert.equal(get(time),BigInt(childTime(p.slot)),'timestamp mismatch');
    assert.equal(word(get(root)),p.beacon,'parent root mismatch');
  }
}

// Verify three separate histories. A single provider response cannot substitute for a path.
// This function performs no signature verification. Its output is deliberately conditional.
export async function links(dir=fixtures) {
  const all={...targets};
  for(const p of observers)all[p.height]=p.execution;
  const verified=[];
  for(const p of [later,...observers]){
    const file=join(dir,p.slot+'.json');
    const link=await verifyLink(p.beacon,p.execution,file);
    assert.equal(link.checkpoint,p.slot);
    assert.equal(link.slot,11771904);
    assert.equal(link.startingRoot,origin);
    assert.equal(link.route[0],p.height);
    assert.equal(link.route.at(-1),12315964);
    assert.deepEqual({...link.blocks},p===later?all:targets);
    verified.push(link);
  }
  const header=read(join(dir,later.slot+'.json')).headers[0];
  for(const name of ['panda','tenderly']){
    await checkBeaconWords(header,read(join(dir,name+'-roots.json')));
  }
  return {scope:'PINNED_HISTORICAL_LINKS',chainId:11155111,source:later,
    points:observers,paths:verified.map(x=>x.route),startingRoot:origin,targets:all,
    beaconWordChecksPerResponse:4,responsesChecked:2,committeeHistoryChecked:false,
    initialTrustEstablished:false,operatorIndependenceEstablished:false,archiveCustodyVerified:false,
    executionReplayed:false,publicCawDeploymentVerified:false,signingEnabled:false,deploymentEnabled:false};
}

export async function signed(periods,dir=fixtures) {
  const result=await links(dir);
  // Geth checks the SSZ, Merkle branches and BLS chain from the versioned historical root.
  const c=await history(periods,join(dir,'selection.json'),join(dir,later.slot+'.json'));
  assert.equal(c.Slot,later.slot);
  assert.equal(c.Beacon,later.beacon);
  assert.equal(c.execution,later.execution);
  assert.equal(c.startingRoot,result.startingRoot);
  assert.deepEqual({...c.targets},result.targets);
  assert.equal(c.Rotations,338);
  assert.equal(c.SignatureSlot,11801249);
  assert.equal(c.Participants,499);
  return {...result,scope:'HISTORICAL_CONTINUITY_RELATIVE_TO_GETH_ROOT',
    committeeHistoryChecked:true,committee:c};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,periods,...extra]=process.argv.slice(2);
    assert.ok((mode==='links' && periods===undefined) || (mode==='signed' && periods && !extra.length));
    console.log(JSON.stringify(mode==='links'?await links():await signed(resolve(periods)),null,2));
  }catch(error){
    console.error('INCOMPLETE. Check headers, path commitments, both timestamp/root proofs and any requested committee evidence.');
    process.exitCode=1;
  }
}
