// Rendezvous for a transaction-body reader and a receipt reader.
// Like the same-proof witness, this never authenticates the people or dates.
import {digest,distinct} from './custody-visit.mjs';
import {need} from '../state/trie.mjs';

export const dual=kind=>kind==='split-canonical'||kind==='split-retained-zero';

export function differentContext(revision,kind,round,reference,a,b){
  need(typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision)&&!/^0+$/.test(revision)&&
    dual(kind),'reader revision and policy');
  distinct([round,reference,a,b]);
  return digest('cross-readers',revision,kind,round,reference,a,b);
}

export function differentArrival(rev,policy,kind,round,reference,a,b,mine,tmp){
  need(['body','receipts'].includes(kind)&&typeof tmp==='boolean','reader');
  const context=differentContext(rev,'split-'+policy,round,reference,a,b);
  const left=kind==='receipts';
  need(mine===(left?a:b),'independent reopen');
  return {type:'private-split-arrival-1',context,side:left?'a':'b',mode:kind,
    commitment:digest('reopened',context,kind,mine),temporary:tmp,files:left?3:2};
}

export function differentReport(ready,challenge,peer,checked){
  const left=ready.mode==='body';
  need(ready.type==='private-split-arrival-1'&&checked.privateOutput&&
    (left?checked.receiptViewsMatched:checked.executedViewDigestsMatched)===166&&
    digest('reopened',ready.context,ready.mode,checked.seal)===ready.commitment&&
    Number.isSafeInteger(checked.changes)&&checked.changes>=2&&checked.changes<=166,'recheck');
  distinct([ready.context,ready.commitment,challenge,checked.seal,peer,checked.sent,checked.viewResult]);
  const exchange=answer=>digest('diverse-reply',ready.context,challenge,answer);
  return {type:'private-split-report-1',arrival:ready,challenge,
    sent:exchange(checked.sent),received:exchange(peer),
    result:digest('all-views',ready.context,challenge,checked.viewResult),
    totals:[170,166,29,2,2,3,170,170,checked.changes]};
}
