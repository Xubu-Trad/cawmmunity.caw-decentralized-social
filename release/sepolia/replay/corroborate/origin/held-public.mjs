// Fixed historical example only. The two earlier public positions and
// their bootstraps were saved before the later observations. No proposed
// new checkpoint, person, custody claim or third copy is supplied.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decode} from '../../independent/anchor.mjs';
import {hash} from './collect.mjs';
import {readPoint} from './outside-return.mjs';
import {chain} from './common-window.mjs';
import {rangeSample} from './range-replay.mjs';
import {deriveHeld} from './held-origin.mjs';

export function example(){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const boots=['direct-example','rejoin'].map((name,i)=>{
    const bytes=readPoint(fileURLToPath(new URL(name+'/reference.json',import.meta.url)));
    assert.equal(hash(bytes),['d8ea7443348a0c9af216553466c3f95a74940b287518b18bc31f9af6de07e714',
      '5e07a7e08de75b979c2f2c818e5ee7d3a7a2a4086aa3848e99a808992a2d9115'][i]);
    return decode(bytes).bootstrap;
  });
  const record={schema:'caw/sepolia/held-origins/1',chain,points:[
    {slot:11918048,root:'0x3db86cf3fc6852f2a9290b5f008035d9563db3d4c61ec86cfad2e1b11cb5b263',
      observedAt:1798751098,digest:'974e98b907682d4c37e80509b7067562cde119374c28239a27065d0c01401ecd'},
    {slot:11918368,root:'0xe20cf37e1e97fc19addde408b6149ae8e45c8f472f2c64c788a8df6391fa1801',
      observedAt:1798754828,digest:'d9536403462ebb4c347e08a840d9f110c1cf2f54dfb2468928594423a783b687'}
  ]};
  const pair=['publicnode','lodestar'].map(rangeSample);
  return {record,boots,pair};
}

export async function replay(){
  const {record,boots,pair}=example();
  const end=Math.max(...pair.map(v=>v.end));
  const value=await deriveHeld(record,boots,null,pair,end);
  return {scope:'PUBLIC_HELD_HISTORY_ONLY',from:record.points.map(p=>p.slot),...value,
    outsideNoteCompared:false,independentCustody:false,externalConfirmations:0,
    timestampAuthenticated:false,completeHistory:false,initialTrustEstablished:false,
    acceptedCheckpoint:false,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(await replay()));
  }catch{
    console.error('INCOMPLETE. No historical result.');
    process.exitCode=2;
  }
}
