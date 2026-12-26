// Read only. The browser receives a projection of two published test cases.
// No address, ABI, transaction data, provider, storage or network access.
export const labels=['cancelled by sender','recipient refusal'];
export const grants=['name','operator','payment'];
function check(ok){if(!ok)throw new Error('Preview unavailable. Check the recorded grant observations.')}
export function extract(record){
  check(record.scope==='LOCAL_OPT_IN_REFUSALS'&&record.decimals===18&&record.publicTransactions===0);
  return labels.map(label=>{
    const same=x=>x.label===label;
    const observed=record.observations.filter(same);
    const cleared=record.clearance.filter(same);
    check(observed.length===1&&cleared.length===1);
    const r=observed[0],b=r.before,c=cleared[0];
    check(r.rule==='CLOSED'&&r.receiptStatus===0&&r.logs===0&&r.gasDebited===true&&r.unchanged===true);
    check(b.source==='funded account'&&b.comparator==='helper'&&b.owner==='seller'&&b.closed===true&&
      b.perName==='helper'&&b.standingFromSeller===false&&b.paymentAllowance==='700000000000000000000');
    check(c.cancelled===true&&c.perNameSurvivedCancellation===true&&c.allowanceSurvivedCancellation===true&&
      c.separateStandingPermission===true&&c.allThreeClearedExplicitly===true&&c.directTransferStillPossible===true);
    return Object.freeze({label,allowance:String(BigInt(b.paymentAllowance)/10n**18n)});
  });
}
export function start(sample,withOperator=false){
  check(labels.includes(sample.label)&&sample.allowance==='700'&&typeof withOperator==='boolean');
  return Object.freeze({sample,withOperator,removed:Object.freeze([])});
}
export function status(state,grant){
  check(grants.includes(grant));
  if(grant==='operator'&&!state.withOperator)return 'off';
  return state.removed.includes(grant)?'cleared':'active';
}
export function rehearse(state,grant){
  check(status(state,grant)==='active');
  return Object.freeze({...state,removed:Object.freeze([...state.removed,grant])});
}
export function view(state){
  const active=grants.filter(g=>status(state,g)==='active');
  return {active,helperMayMoveName:active.includes('name')||active.includes('operator'),
    paymentLimit:active.includes('payment')?state.sample.allowance:'0',closed:true,realChange:false};
}
