// Optional, private comparison of two terminal-state range recoveries.
// Witness order is relative to one local clock and its stated error. A file
// digest never authenticates a person, a time, an outage or a machine.
import {need} from '../state/trie.mjs';
import {digest,distinct,pin} from './custody-visit.mjs';
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=(...a)=>digest('range-pair/1',...a);
const side=x=>x==='a'||x==='b';
const uint=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const both=x=>need(Array.isArray(x)&&x.length===2,'two holders');
export function fields(x,names){
  need(x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x),names.split(' ')),'packet layout');
}

// The new policy never reuses a five-file arrival or previous answer.
// Marked reconstruction and retained zero controls cannot qualify for a
// two-height reopened round. Heights are fixed by the original profile.
export function profile(mode,height){
  need(typeof mode==='string'&&/^(?:(two|legacy)-)?(?:linked-)?(?:practice|reopened)$/.test(mode),'method');
  const legacy=mode.startsWith('legacy-'),paired=legacy||mode.startsWith('two-');
  const linked=mode.includes('linked-'),practice=mode.endsWith('practice');
  if(paired)need((height===12&&practice&&!legacy||height===170)&&(!legacy||practice),'proof policy');
  return {linked,practice,paired,prefix:(legacy?'legacy-':paired?'two-':'')+(linked?'linked-':'')};
}
export const asymmetric=mode=>mode==='mixed-practice'||mode==='mixed-reopened';
export function context(mode,revision,height,round,ref,itinerary){
  // Mixed holders use their own verifier. Existing holder commands keep
  // rejecting these modes. The witness commits the stop list at arrival.
  if(asymmetric(mode))distinct([round,ref,itinerary]);
  else{
    profile(mode,height);
    need(itinerary===undefined,'unexpected mixed policy');
  }
  need(/^[a-f0-9]{40}$/.test(revision)&&
    !/^0+$/.test(revision)&&uint(height,5,4096),'software and height');
  distinct([round,ref]);
  return asymmetric(mode)?hash('mixed-plan',mode,revision,height,round,ref,itinerary):
    hash('plan',mode,revision,height,round,ref);
}

// Keep the integral backup pin and the machine's boot identifier local.
// An independently recorded arrival digest must predate the cutoff.
export function attend(plan,who,seal,secret,boot){
  distinct([plan,seal,secret,boot]);
  need(side(who),'side');
  return {type:'arrival',plan,who,id:hash('arrival',plan,who,seal,secret,boot)};
}
export function reopen(plan,who,seal,secret,boot,current,mode){
  const arrival=attend(plan,who,seal,secret,boot);
  need(pin(current)&&(profile(mode,170).practice||current!==boot),'same boot');
  return {type:'ready',arrival,check:hash('ready',arrival,seal,secret,current)};
}

export const stages=Object.freeze(['arrive','ready','outage','challenge','freeze','compare']);
function advance(at,error,prior){
  need(uint(at,1600000000000,4102444800000)&&uint(error,1,86400000),'local clock');
  if(prior)need(prior.at+prior.error<at-error,'uncertain order');
}
function arrivals(plan,pair){
  both(pair);
  for(const [i,a] of pair.entries()){
    fields(a,'type plan who id');
    need(a.type==='arrival'&&a.who==='ab'[i]&&a.plan===plan,'holder or context');
  }
  distinct([plan,...pair.map(a=>a.id)]);
}
function cards(registered,plan,pair){
  both(pair);
  for(const [i,p] of pair.entries()){
    fields(p,'type arrival check');
    const a=p.arrival;
    need(p.type==='ready'&&same(a,registered[i]),'arrival changed');
  }
  distinct([plan,...pair.flatMap(v=>[v.arrival.id,v.check])]);
}
function commits(order,pair){
  both(pair);
  for(const [i,p] of pair.entries()){
    fields(p,'type who challenge seal');
    need(p.type==='held'&&p.who==='ab'[i]&&p.challenge===order,'earlier challenge');
  }
  distinct([order,...pair.map(p=>p.seal)]);
}

export function disclosed(ready,order,result,mask){
  const {who}=ready.arrival;
  fields(result,'book account activity');
  distinct([order,ready.check,mask,result.book,result.account,result.activity]);
  const seal=hash('hold',order,ready,result,mask);
  const held={type:'held',who,challenge:order,seal};
  const opening={type:'private-opening',who,result,mask};
  return {held,opening};
}
// Operate only on a separately audited freeze. Undefined means the opening
// was unavailable locally. Present but unreadable input must use null.
// Never infer that someone refused, who was correct, or why a file is absent.
export function openingStatus(rows,open){
  both(open);
  const [,ready,,challenge,freeze]=rows;
  let missing=false,invalid=false;
  for(let i=0;i<2;i++){
    const r=open[i];
    if(r===undefined){missing=true;continue}
    try{
      fields(r,'type who result mask');
      const {opening,held}=disclosed(ready.data[i],recordPin(challenge),r.result,r.mask);
      need(same(r,opening)&&same(held,freeze.data[i]),'different answer after freeze');
      distinct([r.mask,challenge.data,...freeze.data.map(v=>v.seal)]);
    }catch{invalid=true}
  }
  if(invalid)return missing?'unavailable-and-invalid':'invalid-opening';
  if(missing)return 'opening-unavailable';
  if(open[0].mask===open[1].mask)return 'invalid-opening';
  return same(open[0].result,open[1].result)?'matching-openings':'different-results';
}

// Local readers may distinguish categories only after both openings have
// passed the same commitment checks as the private note writer.
export class Difference extends Error {}
function agree(rows,open){
  const status=openingStatus(rows,open);
  if(status==='different-results'){
    const changed=['book','account','activity'].filter(k=>open[0].result[k]!==open[1].result[k]);
    throw new Difference('different independent answers ('+changed.join(', ')+')');
  }
  need(status==='matching-openings','both openings must validate and agree');
}
export const recordPin=r=>hash('record',r);
export function stage(log,plan,at,error,data){
  need(pin(plan)&&log.length<stages.length,'plan or count');
  const previous=log.at(-1);
  const row={stage:stages[log.length],plan,previous:previous?recordPin(previous):null,at,error,data};
  advance(at,error,previous);
  if(row.stage==='arrive')arrivals(plan,data);
  if(row.stage==='ready')cards(previous.data,plan,data);
  if(row.stage==='outage')need(pin(data)&&data!==plan,'outage record');
  if(row.stage==='challenge')distinct([plan,data,previous.data,...log.map(recordPin)]);
  if(row.stage==='freeze')commits(row.previous,data);
  if(row.stage==='compare')agree(log,data);
  return row;
}
export function audit(rows,plan,expected,upto){
  need(stages.includes(upto)&&rows.length===stages.indexOf(upto)+1&&pin(expected),'truncated history');
  const prior=[];
  for(const row of rows){
    need(same(row,stage(prior,plan,row.at,row.error,row.data)),'wrong stage or history');
    prior.push(row);
  }
  need(expected===recordPin(rows.at(-1)),'outside record pin mismatch');
  return rows;
}
export function mine(rows,ready){
  const pos='ab'.indexOf(ready.arrival.who);
  need(pos>=0&&same(rows[1].data[pos],ready),'holder changed');
  return pos;
}

// This path receives the full reconstruction and a fresh *separate*
// spelling lookup. A copied balance or a valid but non-funded name is
// insufficient. Neither human-readable result leaves the holder.
export function answer(rows,ready,book,one,mask){
  need(rows.length===4,'issued challenge required');
  mine(rows,ready);
  const order=recordPin(rows[3]);
  return disclosed(ready,order,restoredHashes(order,book,one),mask);
}
// Same bytes for the first comparison and a clean recovery. The latter
// has no station secrets, previous opening or first machine's output.
export function restoredHashes(order,book,one){
  need(pin(order),'private challenge');
  const a=one.account,t=one.activity;
  const changes=book.changes.filter(c=>c.token===a.tokenId);
  const writers=changes.filter(c=>c.funded&&c.writerAtPriorEpoch&&
    ['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n)&&
    a.posts.some(p=>p.Writer===c.from&&p.Block<=c.height));
  need(writers.length>0&&same(one.report,book.report)&&
    book.report.terminalValuesCompared===true&&book.report.completeReceiptHistoryCompared===true&&
    book.report.positiveFiveComponentTransfers>0&&
    same(book.accounts.filter(x=>x.tokenId===a.tokenId),[a])&&same(changes,one.changes)&&
    t.holderAtView===a.owner&&t.token===a.tokenId&&t.credit===a.Credit&&
    t.stake===a.Stake&&t.earnedDirect===a.Direct&&t.rewards===a.Rewards&&t.pending===a.Pending,
    'account, transfer, original post and balance must agree');
  return {
    book:hash('full',order,book),account:hash('one',order,one),
    activity:hash('activity',order,t,writers)
  };
}
export function reveal(rows,ready,local){
  const pos=mine(rows,ready);
  const {held,opening}=disclosed(ready,recordPin(rows[3]),local.opening.result,local.opening.mask);
  need(rows.length===5&&same(local,{held,opening})&&same(held,rows[4].data[pos]),
    'cannot open without both frozen commitments');
  return opening;
}
