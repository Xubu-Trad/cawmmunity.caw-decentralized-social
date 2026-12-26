// Additional readouts only. The two simulated deliveries have no lifetime
// earnings API. Keep those fields absent instead of substituting real data.
import assert from 'node:assert/strict';
import {eth} from '../../release/sepolia/pilot/roots.mjs';
export function monitor({helper,second,reg,ledger,seller,operator,recipient,asset,token,rpc}){
  const observations=[],costs=[],clearance=[];
  function role(address){
    for(const [label,who] of Object.entries({seller,recipient,operator,helper,second})){
      if((who.address??who.target)===address)return label;
    }
    if(address===eth.ZeroAddress)return 'none';
    throw Error('Unknown role');
  }
  const native=async who=>BigInt(await rpc('eth_getBalance',[who.address,'latest']));
  async function capture(terms,route){
    const {venue=helper,subject=ledger,registry=reg}=route;
    const simulated=subject.target!==ledger.target;
    const [[owner,epoch],credit,stake,approval,allowance,closed]=await Promise.all([
      registry.authority(asset),subject.credit(asset),subject.stake(asset),registry.getApproved(asset),
      token.allowance(recipient.address,venue.target),venue.closed(await venue.digest(terms))]);
    const [direct,staking]=simulated ? [null,null] :
      await Promise.all([subject.directEarned(asset),subject.stakingEarned(asset)]);
    const standing=simulated?null:await registry.isApprovedForAll(seller.address,venue.target);
    return {source:simulated?'delivery double':'funded account',
      comparator:simulated?'double':role(venue.target),owner:role(owner),epoch,
      credit,stake,total:credit+stake,direct,staking,closed,
      perName:simulated&&approval===venue.target?'double':role(approval),
      standingFromSeller:standing,paymentAllowance:allowance};
  }
  async function watch(label,terms,route={}){
    const before=await capture(terms,route),balance=await native(operator);
    return async (receipt,rule)=>{
      assert.equal(receipt.from,operator.address);
      assert.equal(receipt.status,0);
      assert.equal(receipt.logs.length,0);
      assert.deepEqual(await capture(terms,route),before);
      const paid=balance-await native(operator);
      assert.ok(receipt.gasUsed>0n&&receipt.gasPrice>0n&&paid>0n);
      assert.equal(paid,receipt.gasUsed*receipt.gasPrice);
      observations.push({label,rule,before,unchanged:true,receiptStatus:0,logs:0,gasDebited:true});
      costs.push({label,gas:receipt.gasUsed,gasPriceWei:receipt.gasPrice,submitterPaidWei:paid});
    };
  }

  // These voluntary cleanup actions are inside the isolated case's snapshot,
  // after both the mined failure and the author's unchanged-state assertion.
  async function clear(label,terms,confirm,move,account){
    const before=await capture(terms,{});
    assert.ok(before.closed&&before.perName==='helper'&&before.paymentAllowance>0n);
    const standing=async enabled=>confirm(reg.connect(seller).setApprovalForAll(helper.target,enabled));
    const initial=await account(seller,1);
    await standing(true);
    await confirm(reg.connect(seller).approve(eth.ZeroAddress,asset));
    const noName=await capture(terms,{});
    assert.deepEqual(noName,{...before,perName:'none',standingFromSeller:true});
    await standing(false);
    const noOperator=await capture(terms,{});
    assert.deepEqual(noOperator,{...noName,standingFromSeller:false});
    await confirm(token.connect(recipient).approve(helper.target,0n));
    const noPayment=await capture(terms,{});
    assert.deepEqual(noPayment,{...noOperator,paymentAllowance:0n});
    assert.deepEqual(await account(seller,1),initial);
    await move(seller,seller,recipient);
    assert.deepEqual(await account(recipient,2),initial);
    assert.equal(await helper.closed(await helper.digest(terms)),true);
    clearance.push({label,cancelled:true,perNameSurvivedCancellation:true,allowanceSurvivedCancellation:true,
      separateStandingPermission:true,allThreeClearedExplicitly:true,directTransferStillPossible:true});
  }

  return {observations,costs,clearance,watch,clear};
}
