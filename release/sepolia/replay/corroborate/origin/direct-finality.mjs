// Compare an independently retained observation to finality derived solely
// from the older root. Never infer the origin of an input or enable a release.
import assert from 'node:assert/strict';
import {outsideCheck,directPoint} from './common-reader.mjs';
import {stamp,clock} from './collect.mjs';

export function checkStart({mode,policy,older,reference,mark,first,second}){
  const began=clock();
  assert(mode==='current'||mode==='historical','explicit clock mode required');
  const {slot}=outsideCheck(reference,policy,older,mark,began);
  const limit=stamp(slot)+1800-policy.error;
  assert(mode==='historical'||began<limit,'expired direct check');
  assert(Math.min(first.began,second.began)+90>=Math.max(first.end,second.end)&&
    Math.max(first.end,second.end)<=mark,'early collection order');
  const reports=[directPoint(first,'publicnode',policy,older,reference,mark),
    directPoint(second,'lodestar',policy,older,reference,mark)];
  const anchors=reports.map(({changes,end,previous})=>({changes,end,previous}));
  assert.deepEqual(anchors[0],anchors[1],'different early histories');
  const stop=clock();
  assert(began<=stop&&(mode==='historical'||stop<limit),'clock reversed or expired during direct check');
  return {scope:mode==='historical'?'HISTORICAL_ONLY':'TIMELY_RELATIVE_CHECK_ONLY',
    ...anchors[0],checkedAt:mode==='historical'?null:stop,expiresExclusive:limit,
    signatures:reports.map(r=>r.t.signatureSlot),votes:reports.map(r=>r.t.participants),
    priorRotations:anchors[0].changes.length,readerPaths:2,externalConfirmations:0,
    sourceIndependenceEstablished:false,initialTrustEstablished:false,independentCustody:false,
    timestampAuthenticated:false,releaseEnabled:false};
}
