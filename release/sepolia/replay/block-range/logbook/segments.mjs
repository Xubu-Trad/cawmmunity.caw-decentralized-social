// Restore from 2–8 disjoint ordinary intervals. No saved reader state,
// network, development fixture or selected name is used for reconstruction.
import {Buffer} from 'node:buffer';
import {need} from '../state/trie.mjs';
import {unpack} from './recover.mjs';
import {encode,limits,rebuild,bytes,digest,names} from './range-reader.mjs';
import {project} from './reading-model.mjs';

const version='caw/held-intervals/1';
const pin=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&!/^0+$/.test(x);
const same=(a,b)=>encode(a).equals(encode(b));
const bounded=n=>Number.isSafeInteger(n)&&n>=2&&n<=8;
const max=8<<20;

function validate(lots,latest){
  need(Array.isArray(lots)&&bounded(lots.length)&&pin(latest)&&
    latest===lots.at(-1).reference,'check current outside tip separately');
  const seen=new Set(),first=lots[0].settings;
  let height=0,total=0;
  for(const {settings,held,reference,round} of lots){
    const {origin,end,roles}=settings;
    need(end>height&&origin===first.origin&&same(roles,first.roles)&&
      same(settings,limits(String(end),origin.slice(2),roles)),'trial, program or interval changed');
    height=end;
    for(const tag of [reference,round]){
      need(pin(tag)&&!seen.has(tag),'separate references and rounds');
      seen.add(tag);
    }
    need(Array.isArray(held)&&held.length===names.length,'exact set');
    for(const [i,file] of held.entries()){
      need(Buffer.isBuffer(file)&&file.length>0&&file.length<=(i?max:64),'bounded file');
      total+=file.length;
    }
    need(total<=64<<20,'total evidence budget');
  }
}

// This value describes a particular holder's bytes. A second holder can
// have different encodings of the same answers. Preserve both originals.
function inventory(lots){
  return digest([version,lots.map(({settings,round,reference,held})=>
    [settings.end,settings.origin,settings.binding,round,reference,
      names.map((n,i)=>[n,held[i].length,bytes(held[i])])])]);
}
function append(a,b){
  if(!a)return b;
  need(a.length+b.length+1<=max,'joined file budget');
  return Buffer.concat([a,Buffer.from('\n'),b]);
}
function interval(held,lo,end){
  const headers=unpack([held[1]],end),receipts=unpack([held[2]],end);
  const covered=map=>[...map].every(([n,rows])=>n>lo&&n<=end&&rows.length===1);
  need(!headers.proofs.length&&!headers.batches.size&&headers.blocks.size===end-lo&&
    covered(headers.blocks)&&!receipts.blocks.size&&!receipts.proofs.length&&covered(receipts.batches),
    'headers and receipts must cover the agreed disjoint interval');
  return headers.blocks;
}

function reconstruct(lots,latest){
  const stops=[],snapshots=[];
  let lo=0,tip,headers,receipts,final;
  for(const {settings,held,round,reference} of lots){
    const {end}=settings,blocks=interval(held,lo,end);
    need(blocks.get(lo+1)[0].parentHash===(tip??settings.origin),'broken boundary');
    tip=blocks.get(end)[0].hash;
    headers=append(headers,held[1]);
    receipts=append(receipts,held[2]);
    const prefix=[held[0],headers,receipts,held[3],held[4]];
    // Rebuild every prefix against its own terminal proof, including all
    // four programs, all names, each publication and all reward paths.
    const result=rebuild(prefix,settings,round,reference);
    const {book,report,receipt}=result;
    if(final){
      const prior=e=>e.height<=lo;
      need(report.receiptCount>=final.report.receiptCount&&
        same(book.events.filter(prior),final.book.events)&&
        same(book.changes.filter(prior),final.book.changes),'earlier activity changed');
    }
    need(report.completeReceiptHistoryCompared&&report.terminalValuesCompared&&
      !report.transactionAssociation&&!report.independentCustody,'unsupported evidence scope');
    snapshots.push({height:end,accounts:new Map(book.accounts.map(a=>[a.tokenId,a]))});
    stops.push({first:lo+1,last:end,tip,round,reference,result:receipt.result,
      slots:report.terminalSlots,receipts:report.receiptCount});
    final=result;lo=end;
  }
  const {book,report}=final;
  const {roles,binding,origin}=lots[0].settings;
  const matched=digest([version,'ordered-results',origin,roles,latest,stops]);
  const record={schema:version,latest,original:inventory(lots),matched,stops};
  const positives=book.changes.filter(c=>c.funded&&c.writerAtPriorEpoch&&
    ['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n));
  const cut=new Set(stops.map(p=>p.last));
  const bracketed=positives.filter(c=>cut.has(c.height-1)&&cut.has(c.height));
  const writers=new Map(book.accounts.flatMap(a=>(a.posts??[]).map(p=>[p.ID,p.Writer])));
  const owners=new Map(book.accounts.map(a=>[a.tokenId,a.owner]));
  let distinct=0;
  for(const e of book.events)if(e.post&&e.recipient){
    const roles=[writers.get(e.post),e.recipientHolder,owners.get(e.recipient)];
    need(roles.every(Boolean),'activity missing a party');
    if(new Set(roles).size===3)distinct++;
  }
  const summary={scope:'LOCAL_DISJOINT_INTERVALS_ONLY',through:lo,heights:stops.map(p=>p.last),
    storageSlots:stops.map(p=>p.slots),receipts:report.receiptCount,names:report.names,posts:report.posts,
    actions:report.actions,transfers:report.transfers,fullyFundedWriterTransfers:positives.length,
    adjacentStorageHeightsForTransfers:bracketed.length,postCreditsWithThreeDifferentRoles:distinct,
    selectedNameRequested:false,networkPayerKnown:false,allHeightsStorageChecked:false,
    independentCustody:false,operatorSeparationVerified:false,referenceAuthenticated:false,
    builderOutageProved:false,transactionReplay:false,publicFinality:false,signingEnabled:false,release:false};
  function page(name){
    const selected=final.byName(name);
    const view=project(book,selected,binding);
    const checkpoints=snapshots.map(({height,accounts})=>{
      const a=accounts.get(view.name);
      if(!a)return {height,present:false};
      return {height,present:true,owner:a.owner,epoch:a.Epoch,credit:a.Credit,stake:a.Stake,
        direct:a.Direct,rewards:a.Rewards,pending:a.Pending,posts:a.posts?.length??0};
    });
    return {...view,checkpoints};
  }
  // No account or selection is returned by retainIntervals. These local
  // snapshots are available only after the complete inventory is reopened.
  return {record,summary,book,page,byName:final.byName,snapshots,blockTimes:final.blockTimes};
}

// Internal to joint-recovery. Recompute and compare the two *results*
// under the earlier interval receipt. Mixed inputs cannot be presented as
// either original inventory or used to issue a new station receipt here.
export function compareAfterLoss(lots,latest,raw,pinBefore){
  validate(lots,latest);
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8192&&pin(pinBefore)&&
    bytes(raw)===pinBefore,'original interval receipt required');
  const {record,book,page,blockTimes}=reconstruct(lots,latest);
  const initial=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(raw));
  need(pin(initial.original)&&same(initial,{...record,original:initial.original})&&
    raw.equals(encode(initial)),'joint checkpoint history differs');
  return {book,page,blockTimes};
}

// Preparatory run releases only the private comparison record, never a
// selector. Never regenerate it from a post-outage replacement.
export function retainIntervals(lots,latest){
  validate(lots,latest);
  const {record,summary}=reconstruct(lots,latest);
  return {record,summary};
}

export function reopenIntervals(lots,latest,raw,heldPin){
  validate(lots,latest);
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8192&&pin(heldPin)&&
    bytes(raw)===heldPin,'pre-cutoff record mismatch');
  const out=reconstruct(lots,latest);
  need(raw.equals(encode(out.record)),'inventory or checkpoint mismatch');
  return out;
}
