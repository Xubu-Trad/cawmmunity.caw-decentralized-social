// An independent reader may have reached the same public head through
// different retained steps. Compare shared chain values, never report IDs.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {lineage} from './lineage.mjs';
import {open,digest,beacon} from './collect.mjs';
import {fields} from '../../beacon/header.mjs';

export function matchReport(proof,prior,peer){
  assert(fields(peer,'network slot root finalized signedRoot height hash checkpoint')&&
    peer.network===11155111&&prior.network===peer.network&&
    digest(peer.checkpoint)&&beacon(peer.hash)&&
    Number.isSafeInteger(peer.height)&&peer.height===prior.head.height&&peer.hash===prior.head.head&&
    peer.finalized===prior.head.signedSlot&&peer.signedRoot===prior.head.signedRoot,
    'public chain values differ');
  const start={...prior.point,exactFinalizedSlot:peer.slot,exactFinalizedRoot:peer.root};
  assert(start.slot<peer.slot&&peer.slot<peer.finalized,'peer must start inside the shared path');
  const path=lineage(proof,start,prior.head);
  assert(prior.latest.signedSlot===peer.finalized&&prior.latest.signedRoot===peer.signedRoot&&
    prior.latest.checkpoint&&digest(prior.latest.checkpoint),'retained head differs');
  return {scope:'PUBLIC_VALUES_ONLY',network:11155111,slot:peer.slot,signedSlot:peer.finalized,
    height:peer.height,matchedAncestor:true,matchedSignedRoot:true,matchedExecutionHash:true,
    sameCheckpointDigest:prior.latest.checkpoint===peer.checkpoint,parentLinks:path.parentLinks,
    remoteCheckpointReplayed:false,peerIdentityProved:false,initialTrustEstablished:false,
    signaturesRechecked:false,independentCustody:false,publicTransactions:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try {
    const [record,pin,headers,sha,file,key,...rest]=process.argv.slice(2);
    assert(!rest.length&&[pin,sha,key].every(digest));
    const local=open(record,pin,16384);
    const peer=open(file,key,2048);
    console.log(JSON.stringify(matchReport(open(headers,sha,131072),local,peer),null,2));
  }catch{
    console.error('INCOMPLETE. Keep differing public roots, heights or paths separate.');
    process.exitCode=2;
  }
}
