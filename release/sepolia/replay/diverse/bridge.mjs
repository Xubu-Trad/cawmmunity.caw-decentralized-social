// The old embedded Geth anchor checks continuity. It cannot supply the
// independently retained WebPKI observation or replace that trust decision.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyFinality} from '../../observer/finality.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';
import {history} from '../onboard/history.mjs';
import {external} from './checkpoint.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete checkpoint continuity');};

export async function descendant(record,continuity,dir){
  const proof=decode(snapshot(join(dir,'finality.json')));
  check(Number.isSafeInteger(proof.at) && proof.at<=Math.floor(Date.now()/1000) &&
    Object.keys(proof).sort().join(',')==='at,execution,update');
  const {bootstrap}=decode(snapshot(record.file));
  const tip=verifyFinality(record.beacon,{bootstrap,...proof},proof.at);
  check(record.checkpoint===tip.bootstrapSlot && tip.finalizedSlot>record.checkpoint &&
    tip.participants>=342 && continuity.startingRoot===record.beacon &&
    tip.finalizedBeaconRoot===continuity.Beacon && tip.executionHash===continuity.execution &&
    tip.finalizedSlot===continuity.Slot && tip.signatureSlot===continuity.SignatureSlot &&
    tip.participants===continuity.Participants);
  // Committee membership alone would not prove that the externally supplied
  // checkpoint was in this chain. Follow execution history to its exact child.
  const back=await verifyLink(tip.finalizedBeaconRoot,tip.executionHash,join(dir,'link.json'));
  check(back.slot===record.checkpoint && back.startingRoot===record.beacon &&
    back.checkpoint===tip.finalizedSlot && back.route[0]===tip.executionBlock);
  return {slot:tip.finalizedSlot,beacon:tip.finalizedBeaconRoot,block:tip.executionBlock,
    hash:tip.executionHash,participants:tip.participants,signatureSlot:tip.signatureSlot,
    path:back.route,confirmedAncestor:back.startingRoot};
}

export async function authenticate(observation,pin,bridge,periods){
  const record=await external(observation,pin);
  const chain=await history(periods,join(bridge,'finality.json'),join(bridge,'link.json'));
  const child=await descendant(record,chain,bridge);
  const {file,receipt,fingerprint,...publicRecord}=record;
  return {file,receipt,fingerprint,report:{...publicRecord,
    embeddedCheckpoint:chain.Source,committeeRotations:chain.Rotations,
    minimumParticipants:chain.MinParticipants,descendant:child,
    freshTrustFromHistoricalData:false,publicCawDeploymentVerified:false}};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    check(args.length===4);
    console.log(JSON.stringify((await authenticate(...args)).report,null,2));
  }catch{
    console.error('INCOMPLETE. Require the retained observation, committee chain and a signed descendant with ancestry proof.');
    process.exitCode=1;
  }
}
