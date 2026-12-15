// Arithmetic comparisons on the *same* pre-action distribution. No
// invocation of a hypothetical contract. Only the first row runs on-chain.
import assert from 'node:assert/strict';
import {charges,quote,U,split} from '../../release/sepolia/continuity/decisions/reconcile.mjs';
export {charges,quote,U,split};
export const units=n=>BigInt(n)*U;

export function alternatives(op){
  assert.ok(op==='like'||op==='recaw');
  const {gross,direct,pool}=charges[op];
  // Specific fixture after a transfer. The author's name and a second eligible
  // name have 1/4 and 3/4 of the eligible stake. The former writer holds none.
  const rows=[];
  for(const [policy,payment,reward,destination] of [
    ['appendix to name',direct,pool,'name'],
    ['all to name',gross,0n,'name'],
    ['appendix to initial writer',direct,pool,'person'],
    ['all to initial writer',gross,0n,'person']]){
    const shares=split(reward,1n,3n).shares;
    assert.equal(shares[0]*4n,reward);
    const nameDirect=destination==='name'?payment:0n;
    const formerWriterWallet=payment-nameDirect;
    const currentName=nameDirect+shares[0];
    assert.equal(currentName+shares[1]+formerWriterWallet,gross);
    rows.push({policy,payerDebit:gross,nameDirect,currentName,formerWriterWallet,
      authorStakeShare:shares[0],otherStakeShare:shares[1],pool:reward,
      scope:rows.length?'ARITHMETIC_ONLY':'CHECK_ON_LOCAL_EVM'});
  }
  return rows;
}

export function firstPost(){
  const {gross}=charges.publish;
  return [
    {rule:'NO_ELIGIBLE_STAKE',debit:0n,earmarked:0n,published:false,scope:'CHECK_ON_LOCAL_EVM'},
    {rule:'HYPOTHETICAL_DEFER',debit:gross,earmarked:gross,published:true,scope:'ARITHMETIC_ONLY',
      unresolved:['eligible time','future beneficiary','refund if no stake appears','carry and withdrawal']}
  ];
}

export function registration(charge){
  assert.ok(typeof charge==='bigint'&&charge>0n);
  return [
    {path:'trial nonzero balance',payerDebit:charge,sinkGain:charge,zeroGain:0n,supplyDelta:0n,scope:'CHECK_ON_LOCAL_EVM'},
    {path:'CAW zero transfer rejected',payerDebit:0n,sinkGain:0n,zeroGain:0n,supplyDelta:0n,scope:'HISTORICAL_RUNTIME_ON_GENERATED_STATE'},
    {path:'literal zero if supported',payerDebit:charge,sinkGain:0n,zeroGain:charge,supplyDelta:0n,scope:'ARITHMETIC_ONLY'},
    {path:'supply reduction',payerDebit:charge,sinkGain:0n,zeroGain:0n,supplyDelta:-charge,scope:'ARITHMETIC_ONLY'}
  ];
}
