// Bridge a bounded, independently selected history to the five existing
// witness stages. These checks establish consistency, never human identity.
import {need} from '../state/trie.mjs';
import {distinct,pin} from './custody-visit.mjs';
import {bytes,encode,digest} from './range-reader.mjs';

export const edges='transfer-edges';
const hash=(...v)=>digest(['caw/transfer-visit/1',...v]);
const same=(a,b)=>encode(a).equals(encode(b));
const shape=(value,keys)=>need(value&&typeof value==='object'&&
  same(Object.keys(value),keys.split(' ')),'unexpected transfer record');
const number=n=>Number.isSafeInteger(n)&&n>0;
export function visitContext(run,revision,session,card){
  need(['practice','observed'].includes(run)&&/^[a-f0-9]{40}$/.test(revision)&&
    !/^0+$/.test(revision)&&pin(session)&&pin(card)&&session!==card,'exercise');
  return hash('context',run,revision,session,card);
}

function coverage(summary){
  need(summary.scope==='LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY'&&summary.selectorToProvider===false&&
    summary.transactionReplay===false&&summary.independentCustody===false&&summary.release===false,
    'ordinary whole history');
  return [summary.through,summary.heights,summary.receipts,summary.names,summary.posts,
    summary.fundedWriterTransfers,summary.positiveFiveComponentTransfers,summary.checkedSlots];
}
function checkCounts(counts){
  need(Array.isArray(counts)&&counts.length===8,'coverage fields');
  const [end,points,receipts,names,posts,moves,funded,slots]=counts;
  need([end,receipts,names,posts,moves,funded].every(number)&&end>=5&&end<=4096&&funded<=moves&&
    Array.isArray(points)&&points.length>=2&&points.length<=8&&points.at(-1)===end&&
    points.every((n,i)=>number(n)&&n>(points[i-1]??0))&&Array.isArray(slots)&&
    slots.length===points.length&&slots.every(number),'unbounded or incomplete transfer totals');
}
function checkPrior(pre,context,side){
  shape(pre,'type side context archive opening boot totals');
  need(pre.type==='private-transfer-before-1'&&pre.side===side&&pre.context===context,'wrong holder or event');
  distinct([pre.context,pre.archive,pre.opening,pre.boot]);
  checkCounts(pre.totals);
}
export function prepareVisit(side,context,ordinary,inventory,boot,local){
  need(['a','b'].includes(side),'side');
  distinct([context,ordinary,inventory,boot]);
  const pre={type:'private-transfer-before-1',side,context,
    archive:hash('both receipts',context,ordinary,inventory),
    opening:local.compare(hash('before restart',context)),boot,totals:coverage(local.summary)};
  checkPrior(pre,context,side);
  return pre;
}
export const bootMark=(context,boot)=>hash('local boot',context,boot);
export function arrival(run,pre,after){
  need(['practice','observed'].includes(run)&&pin(after)&&
    (run==='practice'||after!==pre.boot),'a real reboot is required for observed use');
  checkPrior(pre,pre.context,pre.side);
  return {type:'private-transfer-arrival-1',pre,after,commitment:hash('arrived',pre,after)};
}
export function checkArrivals(x){
  need(x.kind===edges&&['practice','observed'].includes(x.run)&&pin(x.context)&&
    Array.isArray(x.pair)&&x.pair.length===2,'two returns');
  for(const [n,p] of x.pair.entries()){
    checkPrior(p.pre,x.context,'ab'[n]);
    need(same(p,arrival(x.run,p.pre,p.after)),'changed arrival');
  }
  const [a,b]=x.pair;
  distinct([x.context,a.commitment,b.commitment]);
  if(x.run==='observed')distinct([a.pre.boot,b.pre.boot,a.after,b.after]);
  need(a.pre.opening===b.pre.opening&&same(a.pre.totals,b.pre.totals),'earlier results disagree');
}
export function lockVisits(run,revision,session,card,a,b,marker,pair){
  const context=visitContext(run,revision,session,card);
  distinct([session,card,a,b,context]);
  need(marker==='both-before-restart'&&pair.length===2&&
    pair.every((p,i)=>bytes(encode(p.pre))===[a,b][i]),'both previous receipts required');
  checkArrivals({kind:edges,run,context,pair});
  return context;
}
export function response(held,challenge,local){
  distinct([held.commitment,held.pre.context,challenge]);
  const proof=local.compare(hash('after stop',held.pre.context,challenge));
  return {type:'private-transfer-after-1',side:held.pre.side,commitment:held.commitment,challenge,proof};
}
export function checkResponses(x,challenge,reports){
  need(Array.isArray(reports)&&reports.length===2,'both reports');
  for(const [i,r] of reports.entries()){
    shape(r,'type side commitment challenge proof');
    need(r.type==='private-transfer-after-1'&&r.side==='ab'[i]&&r.commitment===x.pair[i].commitment&&
      r.challenge===challenge,'wrong role or challenge');
    distinct([r.commitment,r.challenge,r.proof,x.context,x.pair[i].pre.opening]);
  }
  need(reports[0].proof===reports[1].proof,'recovered answers disagree');
}
export function visitSummary(x){
  const [a,b]=x.pair;
  const [blocks,heights,receipts,names,posts,transfers,funded,slotCounts]=a.pre.totals;
  return {scope:'WITNESSED_TRANSFER_COMPARISON_ONLY',policy:edges,revision:x.revision,
    practice:x.run==='practice',witnessClaimOnly:x.run==='observed',
    blocks,heights,slotCounts,receipts,names,posts,transfers,funded,
    distinctBootMarks:new Set([a.pre.boot,b.pre.boot,a.after,b.after]).size,
    matchingFileCommitments:a.pre.archive===b.pre.archive,strictlyOrderedRanges:true,
    twoPriorReceiptsMatched:true,postCutoffAnswersMatched:true,selectedNameRequested:false,
    selectedNameCompared:false,independentCustody:false,originAuthenticated:false,identityProved:false,
    clockAuthenticated:false,restartProved:false,builderAbsenceProved:false,externalReviewRequired:true,
    transactionReplay:false,publicFinality:false,signingEnabled:false,release:false};
}
