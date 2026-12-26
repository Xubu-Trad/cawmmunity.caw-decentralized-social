// Optional holder and witness comparison. The original five records and
// reciprocal holder reports remain mandatory. No keys, network or wall clock.
import {need} from '../state/trie.mjs';
import {digest,distinct} from './custody-visit.mjs';
import {transferred} from './custody-check-book.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function fields(v,keys){
  need(v&&typeof v==='object'&&!Array.isArray(v)&&
    same(Object.keys(v).sort(),keys.split(' ').sort()),'fields');
}
function assigned(card){
  const {type,mode,side,files}=card;
  fields(card,'type context side mode commitment temporary files');
  need(type==='private-arrival-1'&&typeof card.temporary==='boolean'&&
    ((side==='a'&&mode==='records'&&files===8)||
    (side==='b'&&mode==='held'&&[33,209].includes(files))),'assignment');
  distinct([card.context,card.commitment]);
}
function core(r){
  return [r.arrival,r.challenge,r.sent,r.result,r.totals];
}
function bind(issued,r,mask){
  const {arrival:a,challenge,sent,result,totals}=r;
  assigned(a);
  distinct([issued,mask,challenge,a.context,a.commitment,sent,result]);
  return {type:'private-first-1',side:a.side,
    seal:digest('before-exchange/1',issued,a.context,a.side,a.mode,a.commitment,challenge,
      sent,result,totals,mask)};
}

// book comes directly from a restore with the separately retained backup pin.
// No peer information enters this function.
export function prepare(issued,challenge,arrival,answer,book,mask){
  assigned(arrival);
  need(answer.scope===book.scope&&answer.side===arrival.side&&
    answer.scenario==='PROSPECTIVE_COMPARISON_ONLY'&&answer.blocks===book.through&&
    answer.views===book.allViewsReplayed&&answer.receipts===book.receiptCount&&
    answer.failed===book.failedReceipts&&answer.names===book.accounts.length&&
    answer.posts===book.posts.length&&same(answer.checkedStorageHeights,book.checkedStorageHeights)&&
    answer.independentCustody===false&&answer.publicFinality===false,'receipt and book');
  need(arrival.side==='a'||arrival.files===(book.through===12?33:209),'format');
  const r=transferred(book);
  const totals=[answer.blocks,answer.views,answer.receipts,answer.failed,answer.names,answer.posts,
    ...book.checkedStorageHeights,r.changes.length];
  distinct([issued,mask,challenge,answer.response,arrival.commitment,arrival.context]);
  const comparison={arrival,challenge,sent:digest('exchange',challenge,answer.response),
    result:digest('reconstruction',arrival.context,challenge,r,book),totals};
  return {first:bind(issued,comparison,mask),comparison};
}

function boundary(v){
  need(Number.isSafeInteger(v.at)&&v.at>=1600000000000&&v.at<4102444800000&&
    Number.isSafeInteger(v.error)&&v.error>=1&&v.error<=86400000,'clock bounds');
  return [v.at-v.error,v.at+v.error];
}
function inspect(p,issued,challenge){
  fields(p,'type issued challenge at error pair');
  need(p.type==='private-pair-1'&&p.issued===issued&&p.challenge===challenge&&
    Array.isArray(p.pair)&&p.pair.length===2,'wrong freeze');
  for(const [i,v] of p.pair.entries()){
    fields(v,'type side seal');
    need(v.type==='private-first-1'&&v.side==='ab'[i],'wrong side');
  }
  distinct([issued,challenge,...p.pair.map(v=>v.seal)]);
  return boundary(p);
}

// Called by the witness after reading both blinded commitments. The upper
// edge of issue must be strictly earlier than the lower edge of freeze.
export function freeze(issued,issue,pair,at,error){
  fields(issue,'stage at error previous salt challenge');
  distinct([issued,issue.previous,issue.salt,issue.challenge]);
  const v={type:'private-pair-1',issued,challenge:issue.challenge,at,error,pair};
  const [earliest]=inspect(v,issued,issue.challenge);
  need(issue.stage==='issue'&&issue.challenge===digest('post-cutoff',issue.previous,issue.salt)&&
    boundary(issue)[1]<earliest,'challenge or order');
  return v;
}

export function included(p,issued,local){
  inspect(p,issued,local.comparison.challenge);
  const i='ab'.indexOf(local.first.side);
  need(i>=0&&same(local.first,p.pair[i]),'prior commitment lost');
}

export function opening(p,issued,local,mask,report){
  included(p,issued,local);
  fields(report,'type arrival challenge sent received result totals');
  need(report.type==='private-outcome-1'&&same(core(local.comparison),core(report))&&
    same(bind(issued,report,mask),local.first),'later report differs');
  distinct([report.sent,report.received,report.result,mask,issued,p.challenge]);
  return {type:'private-opening-1',side:report.arrival.side,mask};
}

// The caller must separately audit the original witness log and the saved
// hashes of issue, frozen pair and review. This adds no time or identity trust.
export function compare(p,issued,issue,review,openings){
  const [early,late]=inspect(p,issued,issue.challenge);
  need(same(freeze(issued,issue,p.pair,p.at,p.error),p)&&boundary(issue)[1]<early&&
    review.stage==='review'&&review.previous===issued&&late<boundary(review)[0],'witness order');
  const rs=review.reports;
  need(Array.isArray(rs)&&rs.length===2&&Array.isArray(openings)&&openings.length===2,'two reports');
  const [a,b]=rs;
  for(const [i,r] of rs.entries()){
    const o=openings[i];
    fields(o,'type side mask');
    fields(r,'type arrival challenge sent received result totals');
    need(o.type==='private-opening-1'&&o.side==='ab'[i]&&o.side===r.arrival.side&&
      r.type==='private-outcome-1'&&r.challenge===p.challenge&&
      same(bind(issued,r,o.mask),p.pair[i]),'commitment differs');
  }
  distinct([...openings.map(v=>v.mask),...p.pair.map(v=>v.seal),a.arrival.context,
    a.arrival.commitment,b.arrival.commitment,a.sent,b.sent,a.result,p.challenge,issued]);
  need(a.arrival.context===b.arrival.context&&same(a.totals,b.totals)&&a.result===b.result&&
    a.sent===b.received&&a.received===b.sent,'reciprocal reports');
  return {beforeExchangeCommitmentsMatched:2,issueFreezeReviewOrdered:true,
    independentCustody:false,answerTimingProved:false,collusionExcluded:false,
    builderAbsenceProved:false,clockAuthenticated:false,signingEnabled:false};
}
