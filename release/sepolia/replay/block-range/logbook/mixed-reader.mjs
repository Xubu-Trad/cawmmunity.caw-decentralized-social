// Two offline stores, one ordered comparison. A retained full headers and
// receipts with terminal storage. B retained disjoint intervals, each with
// storage. Never upgrade A's inferred snapshots to independent state proofs.
import {need} from '../state/trie.mjs';
import {rangeAtStops,unpack} from './recover.mjs';
import {bytes,encode,digest,limits,rebuild,commitment,names} from './range-reader.mjs';
import {reopenIntervals} from './segments.mjs';
import {pin,distinct} from './custody-visit.mjs';
import {context,audit,mine,restoredHashes,disclosed,recordPin,same} from './range-pair.mjs';
import {project} from './reading-model.mjs';
import {mixedReceipt,confirm} from './replacement-core.mjs';

const label='caw/mixed-source/1';
const fingerprint=(...v)=>digest([label,...v]);
const order=(a,b)=>a.tokenId<b.tokenId?-1:a.tokenId>b.tokenId?1:0;
const active=c=>c.funded&&c.writerAtPriorEpoch&&
  ['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n);

// Agreement on the observation list must precede intake. There is no
// provider input, wallet, source URL or selection in this step.
export function manifest(points,latest){
  need(Array.isArray(points)&&points.length>=2&&points.length<=8&&
    points.at(-1).reference===latest,'retained terminal reference and 2–8 stops');
  const {origin,binding,roles}=points[0].settings;
  const previous=[origin.slice(2),binding];
  let last=0;
  const entries=points.map(({settings,reference,round})=>{
    const {end}=settings;
    need(Number.isSafeInteger(end)&&end>last&&same(settings,limits(String(end),origin.slice(2),roles)),
      'different chain, program order or stop');
    previous.push(round,reference);
    last=end;
    return [end,round,reference];
  });
  distinct(previous);
  return fingerprint('points',origin,roles,entries);
}

export function mixed({mode,revision,who,points,latest,expected,ordinary,original,receiptPin}){
  need(mode==='mixed-reopened'||mode==='mixed-practice','mixed comparison only');
  need(who==='a'||who==='b','station');
  const itinerary=manifest(points,latest);
  need(pin(expected)&&itinerary===expected,'outside stop list changed');
  need(Buffer.isBuffer(original)&&original.length>0&&original.length<=8192&&pin(receiptPin)&&
    bytes(original)===receiptPin&&receiptPin!==itinerary,'receipt not independently retained');
  const {settings,round}=points.at(-1);
  const {end,binding}=settings;
  const plan=context(mode,revision,end,round,latest,itinerary);
  const cuts=points.map(p=>p.settings.end);
  const snapshots=[];
  let result;
  if(who==='a'){
    need(points.every(p=>p.held===undefined)&&Array.isArray(ordinary)&&ordinary.length===names.length&&
      ordinary.every((file,i)=>Buffer.isBuffer(file)&&file.length>0&&file.length<=(i?8<<20:64)),
      'A needs one complete five-file store');
    result=rebuild(ordinary,settings,round,latest);
    need(original.equals(encode(result.receipt)),'different A archive');
    const {blocks}=unpack([ordinary[1]],end);
    const tip=blocks.get(end)[0].hash;
    const replay=rangeAtStops(ordinary.slice(1,4),{...settings,tip},cuts);
    for(const p of points){
      const height=p.settings.end;
      const view=replay.views.get(height);
      need(commitment({...p.settings,tip:view.head},p.round)===p.reference,
        'outside point differs from A history');
      snapshots.push({height,accounts:view.records});
    }
  }else{
    need(ordinary===undefined,'B must use its held intervals');
    result=reopenIntervals(points,latest,original,receiptPin);
    snapshots.push(...result.snapshots);
  }
  const {book,byName}=result;
  const {report}=book;
  need(report.storagePoint===end&&report.terminalValuesCompared===true&&
    report.completeReceiptHistoryCompared===true&&report.transactionAssociation===false&&
    report.positiveFiveComponentTransfers>0&&
    (mode==='mixed-practice'||report.scope==='LOCAL_RANGE_COMPARISON_ONLY'),
    'unfunded or practice-only input');
  const subjects=snapshots.map(({height,accounts})=>[height,[...accounts.values()].sort(order)]);
  need(same(subjects.at(-1)[1],book.accounts),'terminal accounts disagree');
  const check=fingerprint('stop-accounts',itinerary,subjects);
  const seal=fingerprint('private-store',plan,who,itinerary,receiptPin,check);
  const byHeight=new Map(snapshots.map(s=>[s.height,s.accounts]));
  // Refuse a storage claim about the interior of a block. Require both
  // adjacent heights, the exact prior writer and one ownership change of
  // this name at that height. The transaction-time values stay separate.
  function bracket(c){
    const old=byHeight.get(c.height-1)?.get(c.token),next=byHeight.get(c.height)?.get(c.token);
    return active(c)&&old&&next&&old.owner===c.from&&next.owner===c.to&&
      BigInt(old.Epoch)+1n===BigInt(next.Epoch)&&next.Epoch===c.epoch&&
      old.posts?.some(p=>p.Writer===c.from&&p.Epoch===old.Epoch&&p.Block<c.height);
  }
  const transfers=book.changes.filter(active);
  need(transfers.length>0&&transfers.every(bracket),'missing adjacent funded transfer checks');
  const summary={scope:'PRIVATE_MIXED_COMPARISON_ONLY',mode,who,through:end,
    comparedHeights:cuts,storageHeights:who==='a'?[end]:cuts,
    receipts:report.receiptCount,names:report.names,posts:report.posts,
    positiveTransfers:transfers.length,selectedNameRequested:false,
    independentCustody:false,initialTrustEstablished:false,builderOutageProved:false,
    eligibleForWitness:false,publicFinality:false,transactionReplay:false,signingEnabled:false,release:false};
  // Selection is a callback. Even a mistimed challenge must fail before
  // reading a spelling. Only masked commitments leave this station at hold.
  function reconstruct(challenge,select){
    const one=byName(select());
    need(one.changes.some(bracket),'selected name needs a funded handoff');
    const view=project(book,one,binding);
    const base=restoredHashes(challenge,book,one);
    const matched={...base,activity:fingerprint('social',challenge,itinerary,check,base.activity,view)};
    return {view,matched};
  }
  function hold(rows,challenge,ready,select,mask){
    audit(rows,plan,challenge,'challenge');
    const position=mine(rows,ready);
    need(ready.arrival.who===who&&'ab'[position]===who,'wrong holder');
    distinct([challenge,ready.check,mask,seal]);
    return disclosed(ready,challenge,reconstruct(challenge,select).matched,mask);
  }
  // The replacement has ordinary files and independent private digests.
  // No original machine, log, opening, answer or account JSON enters here.
  function restore(pins,tickets,saved,select){
    const x={mode,revision,height:end,round,reference:latest,itinerary,pins};
    distinct([saved,receiptPin,expected,plan,seal]);
    need(mixedReceipt(x,tickets)===saved,'changed retained comparison');
    const {view,matched}=reconstruct(pins[3],select);
    confirm(x,tickets,matched);
    return {...view,reopenedComparison:true,reopenedPractice:mode==='mixed-practice'};
  }
  return {plan,seal,summary,hold,restore,blockTimes:result.blockTimes};
}
