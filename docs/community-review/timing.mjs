// Reproducible examples for #108 and #109. Read-only, no ledger or RPC.
// Quantities are decimal strings in the 18-decimal trial token's base unit.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {terms} from './choices.mjs';

export const unit=10n**18n;
const units=whole=>BigInt(whole)*unit;
const block=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const value=x=>typeof x==='bigint'&&x>=0n&&x<2n**128n;
export function split(pool,left,right,carry=0n){
  assert([pool,left,right,carry].every(value));
  assert(left+right>0n&&value(left+right)&&carry<left+right);
  // A new set of weights resets the numerator. One possible remaining leaf.
  if(!left||!right)assert.equal(carry,0n);
  const scaled=pool*left+carry;
  const a=scaled/(left+right),b=pool-a;
  assert(a>=0n&&b>=0n&&a+b===pool);
  return {left:a,right:b,carry:scaled%(left+right)};
}
const asUnits=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,
  typeof v==='bigint'?v.toString():v]));

// Two different controllers, neither is the payer. Earlier name on the left.
// Enter, follow, request full exit in three ordered transactions. An unlocked
// exit happens after the reward. The exit rule here measures age since entry.
export function bracket({enter=10,pay=11,exit=12,warm=0,hold=0,
  old=units(100),recent=units(20000),left='older'}={}){
  assert([enter,pay,exit,warm,hold].every(block)&&enter<=pay&&pay<=exit);
  assert(value(old)&&old&&value(recent)&&recent&&value(old+recent));
  assert(['older','newer'].includes(left));
  const {charge,direct,pool}=terms('follow','appendix');
  const eligible=pay-enter>=warm;
  const newer=eligible?recent:0n;
  const pair=left==='older'?split(units(pool),old,newer):split(units(pool),newer,old);
  const olderGets=left==='older'?pair.left:pair.right;
  const newerGets=units(pool)-olderGets;
  assert(units(charge)===units(direct)+olderGets+newerGets);
  const exitAllowed=exit-enter>=hold;
  return asUnits({enter,pay,exit,warm,hold,left,olderStake:old,newerStake:recent,
    eligible,charged:units(charge),followedGets:units(direct),olderGets,newerGets,
    exitAllowed,principalReturned:exitAllowed?recent:0n,
    principalStillStaked:exitAllowed?0n:recent,divisionNumerator:pair.carry});
}

// The payer already holds one or more names. No other stake is eligible.
// Compare the trial revert with one proposed queue that preserves exclusions.
export function firstPost(rule,later){
  assert(['reject','defer'].includes(rule));
  assert(['absent','same-owner','unrelated'].includes(later));
  const published=rule==='defer';
  const charged=published?units(terms('post','appendix').charge):0n;
  const nextGets=later==='unrelated'?charged:0n;
  return asUnits({rule,later,published,charged,reservedAtPost:charged,
    nextGets,stillReserved:charged-nextGets,operatorGets:0n});
}

// A transfer is distinct from a future marketplace's settlement policy.
// Lifetime earnings are descriptive. Credited earnings are already in liquid.
export function handoff({liquid=units(74200),stake=0n,withdrawn=0n,
  expectedLiquid=0n,expectedStake=0n}={}){
  assert([liquid,stake,withdrawn,expectedLiquid,expectedStake].every(value)&&withdrawn<=liquid);
  const available=liquid-withdrawn;
  const accept=available>=expectedLiquid&&stake>=expectedStake;
  return asUnits({atListing:liquid,withdrawn,atSettlement:available,stake,expectedLiquid,expectedStake,
    accept,oldControllerRetains:withdrawn+(accept?0n:available+stake),
    newControllerLiquid:accept?available:0n,newControllerStaked:accept?stake:0n});
}

export function comparison(){
  return {scope:'MODEL_ONLY',issues:[108,109],decimals:18,
    follow:{immediate:bracket(),otherOrder:bracket({left:'newer'}),
      oneBlock:bracket({warm:1}),twoBlocks:bracket({warm:2}),waitOneMore:bracket({warm:2,pay:12,exit:13}),
      delayedExit:bracket({hold:3})},
    firstWriter:[firstPost('reject','unrelated'),firstPost('defer','absent'),
      firstPost('defer','same-owner'),firstPost('defer','unrelated')],
    transfer:{plain:handoff(),drained:handoff({withdrawn:units(74200)}),
      minimum:handoff({withdrawn:units(74200),expectedLiquid:units(74200)}),
      exact:handoff({expectedLiquid:units(74200)})},
    executedOnChain:false,marketplaceImplemented:false,communityAgreementEstablished:false,
    releaseAuthorized:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,2);
  console.log(JSON.stringify(comparison(),null,2));
}
