// Recompute our own retained public states before examining the outgoing
// record. No file here is an independent root for another operator.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decode} from '../../../independent/anchor.mjs';
import {hash} from '../collect.mjs';
import {readPoint} from '../outside-return.mjs';
import {bootstrapPin} from '../common-reader.mjs';
import {readLater,corroborate} from '../first-cross.mjs';
import {inspectPrior} from '../turnover-guard.mjs';

export function supplied(){
  const bytes=readPoint(fileURLToPath(new URL('outgoing.json',import.meta.url)));
  assert.equal(hash(bytes),'dab0163078da98520e681804619bf06dc533a80b338de94b36ccc6cb355629cb');
  return decode(bytes);
}

export function savedPair(){
  const a=readLater('earlier').bootstrap;
  const b=readLater('publicnode').packet.tip;
  assert.deepEqual(b,readLater('lodestar').packet.tip);
  return [a,b].map(bootstrap=>{
    const {root,slot}=bootstrapPin(bootstrap);
    return {root,slot,bootstrap};
  });
}

export async function verifyEarlier(){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const v=await corroborate(),held=savedPair(),set=supplied();
  assert.equal(v.originalOutcome,'INCOMPLETE');
  assert.equal(v.priorSlot,held[0].slot);
  assert.equal(v.signedState.slot,held[1].slot);
  assert.equal(v.signedState.root,held[1].root);
  assert(set.period===1454&&set.began>readLater('publicnode').end+30);
  const rows=inspectPrior(held,set);
  const report={scope:'HELD_COMMITTEE_COMPARISON_ONLY',slots:held.map(h=>h.slot),
    period:set.period,observedAt:set.end,roots:rows[0].roots,
    changes:rows.map(s=>s.rotation),initialTrustEstablished:false,
    externalConfirmations:0,independentCustody:false,releaseEnabled:false};
  return {held,set,report};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    const {report}=await verifyEarlier();
    console.log(JSON.stringify(report));
  }catch{
    console.error('INCOMPLETE. Check the earlier public observations.');
    process.exitCode=2;
  }
}
