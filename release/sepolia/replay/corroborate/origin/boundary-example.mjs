// Public replay of an absent bootstrap. Only the retained selection, five
// direct comparison inputs and the two later public boundary packets are used.
// No imported earlier result, archive import or choice of a historical clock.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {verifyReturn} from './common-reader.mjs';
import {checkStart} from './direct-finality.mjs';
import {sameHistory} from './direct-history.mjs';
import {recoverPrior} from './boundary-restore.mjs';
import {readPoint} from './outside-return.mjs';
import {hash,encode} from './collect.mjs';
import {decode} from '../../independent/anchor.mjs';

const read=(name,pin)=>{
  const bytes=readPoint(new URL('direct-example/'+name+'.json',import.meta.url));
  assert.equal(hash(bytes),pin);
  return bytes;
};
export function examplePair(){
  const left=read('boundary-publicnode','663e1bf7d5178b43caba001a16098a949420dd0e009953c0487dad69601b5ca2');
  const right=read('boundary-lodestar','875199146992b2af4373aecde6b1318dc81b38f962f1051c23d4e8f03a9ce6e5');
  const s=decode(read('selection','27c3cd3e6cc80b5e2c3a93ab49a885abe23b8e87d227bef12be4eb32080b32b7'));
  const held=encode({schema:'caw/sepolia/retained-boundary/1',chain:11155111,heldAt:s.heldAt,prior:s.prior});
  return {left,right,s,held};
}
export async function replayMissing(){
  const {left,right,s,held}=examplePair();
  const observed=Math.max(decode(left).end,decode(right).end);
  const prior=recoverPrior(held,left,right,observed);
  const mark=1798751302;
  const policy={method:'public-example',error:15,heldAt:s.heldAt,prior:s.prior,
    recent:s.reference,referencePin:s.referencePin};
  const header=decode(read('reference',s.referencePin));
  const first=decode(read('publicnode-early',s.early[0]));
  const second=decode(read('lodestar-early',s.early[1]));
  assert(Math.max(first.end,second.end)<=s.stored&&s.stored<=mark);
  const scope={mode:'historical',policy,reference:header,older:decode(prior),mark};
  const earlier=checkStart({...scope,first,second});
  const one=decode(read('publicnode','de61d25a5fe2edcdad17cb7b85175857e694a0684a343676b2eb3ee87d1d08ed'));
  const two=decode(read('lodestar','1cb0c15ac07311f4f6a659ae65eed800fbe09c0c3eb4a693d08d4f295f413250'));
  assert(Math.max(one.end,two.end)<Math.min(decode(left).began,decode(right).began));
  const later=await verifyReturn({...scope,one,two});
  assert(later.end.slot===s.returnSlot);
  sameHistory(earlier,later,one,two);
  return {scope:'HISTORICAL_ONLY',originalCheckpointFileRequired:false,
    observed,prior:s.prior,rotationCount:earlier.priorRotations,
    start:earlier.end,end:later.end,historyRows:later.anchors.length,
    externalConfirmations:0,initialTrustEstablished:false,independentCustody:false,
    freshResult:false,releaseEnabled:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===2);
    console.log(JSON.stringify(await replayMissing()));
  }catch{
    console.error('INCOMPLETE. No historical reconstruction.');
    process.exitCode=2;
  }
}
