// Review-only comparison. These preferences are not encoded in the NFT
// transfer, do not authorize anything and cannot reserve a state on-chain.
import assert from 'node:assert/strict';

const assets=['credit','stake'];
function validate(x){
  for(const part of [...assets,'direct','earned']){
    assert.equal(typeof x[part],'bigint');
    assert.ok(x[part]>=0n);
  }
  return x.credit+x.stake;
}

export function compare(snapshot,atHandoff){
  const sum=validate(snapshot),actual=validate(atHandoff);
  const credit=atHandoff.credit-snapshot.credit,stake=atHandoff.stake-snapshot.stake;
  return {
    delta:actual-sum,creditDelta:credit,stakeDelta:stake,
    receiverTotalFloor:actual>=sum,senderTotalCap:actual<=sum,
    bothTotals:sum===actual,
    receiverComponentFloors:credit>=0n&&stake>=0n,
    bothComponents:credit===0n&&stake===0n,
    sameHistory:atHandoff.direct===snapshot.direct&&atHandoff.earned===snapshot.earned
  };
}
