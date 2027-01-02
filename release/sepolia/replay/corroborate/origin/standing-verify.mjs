// Offline replay. No trust in exported OK flags, operator labels or the two
// ordinary stores. Read the three proofs under ONE earlier external bootstrap.
import {networkInterfaces} from 'node:os';
import assert from 'node:assert/strict';
import {viaGeth} from './advance-held.mjs';
import {direct,second} from './cold-holder.mjs';
import {compareReader,preflight,proveEarlier} from './standing-source.mjs';
import {stamp,bytes,fingerprint} from './parent-line.mjs';

export async function verifyStanding(input,now,live){
  const {expected,expiresExclusive}=preflight(input,now,live);
  const {origin,before,after}=input,{peer,prior}=origin;
  const packets=[{frame:prior.early,transitions:prior.transitions},before,after];
  const results=packets.map(({frame,transitions},i)=>{
    assert(Object.values(networkInterfaces()).flat().every(n=>n.internal),'offline only');
    const js=direct(peer,prior.bootstrap,frame,transitions);
    compareReader(expected[i],js);
    second(peer,prior.bootstrap,frame,transitions,js,origin.error);
    return js;
  });
  const p=await proveEarlier(input,now,live);
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal),'offline only');
  const {left,right}=after.history;
  viaGeth(peer,left,right,p,true);
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal),'offline only');
  const end=results.at(-1);
  return {scope:'HELD_ORIGIN_REPLAY_ONLY',sourceSlot:peer.slot,sourceRoot:peer.root,
    retainedAgeSeconds:origin.received-stamp(peer.slot),
    elapsedSeconds:after.received-stamp(peer.slot),
    beforeCut:before.received,at:after.received,
    slots:results.map(r=>r.slot),signatures:results.map(r=>r.signatureSlot),
    participants:results.map(r=>r.participants),rotations:end.rotations,
    signatureSlot:end.signatureSlot,root:end.root,height:end.height,hash:end.hash,stateRoot:end.stateRoot,
    commitment:fingerprint(bytes([origin,before,after].map(x=>fingerprint(bytes(x))))),
    expiresExclusive,historyCopies:2,beaconRoots:3,executionBlocks:1,readersAgree:true,initialTrustEstablished:false,sourceIdentityVerified:false,
    externalClockAuthenticated:false,independentCustody:false,builderOutageProved:false,
    publicTransactions:false,signingEnabled:false,release:false};
}
