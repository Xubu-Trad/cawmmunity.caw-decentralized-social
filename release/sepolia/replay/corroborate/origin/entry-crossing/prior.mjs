// The earlier slot and a later slot from one custodian. These are public
// Sepolia observations. A digest here checks the archive, not its origin.
import assert from 'node:assert/strict';
import {encode,hash} from '../collect.mjs';
import {reopen} from '../crossing/replay.mjs';
import {firstPoint,readPoint} from '../outside-return.mjs';
import {startCommittee} from '../../../../observer/finality.mjs';

export const recorded=Object.freeze({
  previous:'0x3df26074b531ee86c51669061b09acb2615fa4dee082bf504eccf4630f30eee6',
  height:12423025,
  before:'05a89226a4511c9695e27e987b7c4c6c2e837f3392b69d4c19e19258bd4c49d5',
  receipt:1798389882, // Public edit time, not the earlier creation time.
  pin:'c8ebfa23a9d367e215844d837f97f83f595b2b32dcd3a47201ba2f063de6ff9c',
  after:'6c5d6762a69c832874f83a42ddca7f2af95a1e5def1b01477a155857189e5462'
});

export function files(){
  const [left,right]=reopen().slice(-2);
  // The deposited bootstrap has the first route’s field order.
  const tip=JSON.parse(left).tip;
  assert.deepEqual(JSON.parse(right).tip,tip);
  const before=encode(tip);
  assert.equal(hash(before),recorded.before);
  const read=name=>readPoint(new URL(name+'.json',import.meta.url));
  return [before,read('prior-return-1451'),read('prior-return-1451-start')];
}

// Recompute the signed state from the earlier committee before inspecting
// the next bootstrap. Never validate a return against its own starting data.
export async function checkPrevious([before,observation,after]=files()){
  const {previous:olderRoot,height:olderHeight,pin,receipt}=recorded;
  const error=15;
  const {a,old,prior,first}=await firstPoint({error,olderRoot,olderHeight,
    olderStart:before,pin,firstBytes:observation});
  assert.equal(old.slot,11886592);
  assert.equal(a.slot,11887936);
  assert.equal(prior.executionBlock,12424282);
  assert(first.end+error<receipt-error&&receipt+error<1655733600+12*a.slot+1800);
  assert.equal(hash(after),recorded.after);
  const boot=JSON.parse(after);
  assert.equal(startCommittee(a.root,boot).base,a.slot);
  assert.equal(boot.data.header.execution_block_hash,prior.executionHash);
  return {scope:'HISTORICAL_ONLY',from:old.slot,slot:a.slot,root:a.root,
    execution:prior.executionBlock,votes:prior.participants,announced:receipt,
    extraInitialTrust:false,independentCustody:false};
}
