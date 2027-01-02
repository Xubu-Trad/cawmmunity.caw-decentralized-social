// Public fixture only. Either route may refuse the return independently of
// the direct check. No later evidence can replace a missing earlier signature.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {initial} from './direct-example.mjs';
import {verifyReturn} from './common-reader.mjs';
import {sameHistory} from './direct-history.mjs';
import {checkStart} from './direct-finality.mjs';
import {decode} from '../../independent/anchor.mjs';
import {readPoint} from './outside-return.mjs';
import {hash,clock} from './collect.mjs';

const pair=()=>['publicnode','lodestar'].map(name=>readPoint(
  new URL('./direct-example/'+name+'.json',import.meta.url)));
export async function compareLater(mode){
  assert(mode==='historical'||mode==='current');
  const observation=await initial();
  const {policy,reference,older,mark}=observation;
  const earlier=checkStart({...observation,mode});
  const raw=pair();
  assert.deepEqual(raw.map(hash),[
    'de61d25a5fe2edcdad17cb7b85175857e694a0684a343676b2eb3ee87d1d08ed',
    '1cb0c15ac07311f4f6a659ae65eed800fbe09c0c3eb4a693d08d4f295f413250']);
  const [one,two]=raw.map(decode);
  for(const p of [one,two]){
    assert(p.schema==='caw/sepolia/window-linked-hold/1');
    assert(+p.update.data.finalized_header.beacon.slot===earlier.end.slot+64,'preselected return unavailable');
    assert(p.began>1798751433+30,'not after the first local comparison');
  }
  const result=await verifyReturn({policy,reference,older,mode,mark,one,two});
  sameHistory(earlier,result,one,two);
  assert.deepEqual(raw,pair());
  const finish=clock();
  assert(mode==='historical'||finish>=result.checkedAt&&finish<Math.min(earlier.expiresExclusive,result.expiresExclusive));
  return {earlier,return:result,inputs:raw.map(hash),gethHistoryRowsPerRoute:4,
    previousTransitions:observation.rotations,
    totalTransitions:observation.rotations+earlier.priorRotations,
    checkedAt:mode==='historical'?null:finish};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{assert(process.argv.length===3);console.log(JSON.stringify(await compareLater(process.argv[2])))}
  catch(e){console.error(e.code==='BOTH_GAPS'?'BOTH_GAPS':'INCOMPLETE. No confirmed return.');process.exitCode=2}
}
