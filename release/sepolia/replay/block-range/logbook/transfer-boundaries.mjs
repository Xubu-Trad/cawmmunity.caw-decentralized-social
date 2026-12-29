// Start from the holder's five ordinary files. The extra evidence consists
// only of account/storage proofs at the edges of funded writer transfers.
// The observer sees headers and four program proofs, never a selection.
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {distinct,pin} from './custody-visit.mjs';
import {compare} from './watch-core.mjs';
import {rangeAtStops} from './recover.mjs';
import {bytes,encode,digest,commitment,limits,rebuild,walk} from './range-reader.mjs';
import {project} from './reading-model.mjs';

const tag='caw/local-funded-edges/1';
const hash=(...items)=>digest([tag,...items]);
const same=(a,b)=>encode(a).equals(encode(b));
const sorted=rows=>[...rows.values()].sort((a,b)=>a.tokenId<b.tokenId?-1:a.tokenId>b.tokenId?1:0);
const amount=[['credit','Credit'],['stake','Stake'],['direct','Direct'],
  ['rewards','Rewards'],['pending','Pending']];
const eligible=c=>c.funded&&c.writerAtPriorEpoch;
const allFive=c=>amount.every(([key])=>BigInt(c[key])>0n);
const point=entry=>[entry.settings.end,entry.tip,entry.round,entry.reference];

// A witness first checks two independently selected stops. A separate
// channel must carry the resulting digest to both holders before collection.
// Do not accept this digest from the archive that is about to be opened.
export function observation(first,last){
  compare(last,first);
  const {origin,roles}=first.settings;
  return encode({schema:tag,origin,roles,first:point(first),last:point(last)});
}

function stop(raw,outer){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=4096&&pin(outer)&&
    bytes(raw)===outer,'outside observation changed');
  const {origin,roles,first,last}=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),4096);
  need(typeof origin==='string'&&origin.startsWith('0x')&&
    raw.equals(encode({schema:tag,origin,roles,first,last})),'observer record');
  const read=entry=>{
    need(Array.isArray(entry)&&entry.length===4&&Number.isSafeInteger(entry[0]),'observer height');
    const [end,tip,round,reference]=entry;
    const settings=limits(String(end),origin.slice(2),roles);
    need(commitment({...settings,tip:'0x'+tip},round)===reference,'observer point');
    return {settings,tip:'0x'+tip,round,reference};
  };
  const a=read(first),b=read(last);
  distinct([origin.slice(2),a.settings.binding,outer,...first.slice(1),...last.slice(1)]);
  need(a.settings.end<b.settings.end,'older observation must precede terminal stop');
  return [a,b];
}

function matchChange(change,views){
  const {height,token,from,to,epoch}=change;
  const old=views.get(height-1).records.get(token);
  const now=views.get(height).records.get(token);
  // Storage is available only at block ends. If another action changed the
  // same balance within this block, do not claim the two states isolate it.
  need(old&&now&&from!==to&&old.owner===from&&now.owner===to&&
    BigInt(old.Epoch)+1n===BigInt(epoch)&&now.Epoch===epoch&&
    old.posts?.some(p=>p.Writer===from&&p.Epoch===old.Epoch&&p.Block<height)&&
    same(old.posts,now.posts)&&amount.every(([key,field])=>
      change[key]===old[field]&&change[key]===now[field]),'cannot isolate funded handoff at block ends');
}

function decodeProofs(raw){
  need(Buffer.isBuffer(raw)&&raw.length&&raw.length<=8<<20,'proof budget');
  const rows=new TextDecoder('utf8',{fatal:true}).decode(raw).split(/\r?\n/);
  if(rows.at(-1)==='')rows.pop();
  need(rows.length>=1&&rows.length<=96,'proof count');
  return rows.map(line=>{
    const row=parseBoundedJson(line,192<<10);
    if(!Object.hasOwn(row,'result'))return row;
    need(row.jsonrpc==='2.0'&&!Object.hasOwn(row,'error'),'invalid RPC proof');
    return row.result;
  });
}

// Rebuild all accounts and verify the observer's two stops before deciding
// what to ask a state-only source. No caller-supplied list of transfers.
export function prepare({card,outside,original,retained,ordinary}){
  const [first,last]=stop(card,outside);
  const {settings,round,reference,tip}=last;
  const {end,binding,roles}=settings;
  need(Buffer.isBuffer(original)&&original.length>0&&original.length<=1024&&
    bytes(original)===retained&&retained!==outside,'prior holder seal');
  need(Array.isArray(ordinary)&&ordinary.length===5&&ordinary.every((x,i)=>
    Buffer.isBuffer(x)&&x.length&&x.length<=(i?8<<20:64)),'whole five-file store');
  const result=rebuild(ordinary,settings,round,reference);
  need(encode(result.receipt).equals(original)&&result.report.scope==='LOCAL_RANGE_COMPARISON_ONLY',
    'different original or derived input');
  const {book,report,blockTimes}=result;
  const changes=book.changes.filter(eligible);
  need(changes.some(allFive),'no fully funded writer handoff');
  const heights=[...new Set(changes.flatMap(c=>[c.height-1,c.height]).concat(end))].sort((a,b)=>a-b);
  need(heights.length>=2&&heights.length<=8&&first.settings.end<=heights[0],
    'outside observation must precede all transfers and fit the history bound');
  const replay=rangeAtStops(ordinary.slice(1,4),{...settings,tip},heights);
  const {views,headers}=replay;
  // The earlier stop need not itself be a transfer boundary. Its hash is
  // committed by the first child's parent in the later, fully verified chain.
  need(headers[first.settings.end][0]===first.tip,'earlier observation disagrees');
  need(same(book.changes,replay.changes)&&same(book.events,replay.events)&&
    same(book.accounts,sorted(views.get(end).records)),'different replay');
  for(const c of changes)matchChange(c,views);
  const required=heights.slice(0,-1);
  const state=height=>{
    need(required.includes(height),'not an earlier transfer boundary');
    return {origin:settings.origin,binding,pairs:roles,roles:roles.map(r=>r[0]),
      headers:headers.slice(0,height),tip:views.get(height).head,end:height,
      views:new Map([[height,views.get(height)]])};
  };
  const scope=hash('recording',outside,retained,heights);
  const summary={scope:'LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY',through:end,
    heights:[...heights],receipts:report.receiptCount,posts:report.posts,names:report.names,
    fundedWriterTransfers:changes.length,positiveFiveComponentTransfers:changes.filter(allFive).length,
    terminalSlots:report.terminalSlots,selectorToProvider:false,transactionReplay:false,
    transactionAssociation:false,originAuthenticated:false,preOutageCustodyProved:false,
    independentCustody:false,builderOutageProved:false,eligibleForWitness:false,
    signingEnabled:false,publicFinality:false,release:false};
  function verified(proofs){
    need(proofs instanceof Map&&proofs.size===required.length,'wrong supplement size');
    let total=0;
    const inventory=[],counts=[];
    for(const h of required){
      const raw=proofs.get(h);
      need(Buffer.isBuffer(raw)&&(total+=raw.length)<=32<<20,'transfer proof budget');
      const verified=walk(state(h),decodeProofs(raw));
      need(verified.complete,'missing earlier state path');
      inventory.push([h,raw.length,bytes(raw)]);
      counts.push(verified.check.checkedSlots);
    }
    counts.push(report.terminalSlots);
    const steps=heights.map((h,i)=>[h,views.get(h).head,counts[i],sorted(views.get(h).records)]);
    const compared=hash('accounts',outside,book,steps);
    return {schema:tag,scope,inventory,counts,compared};
  }
  // The operator must retain the exact record before loss. Deriving its
  // digest from the archive while recovering would defeat the extra check.
  function restore(proofs,receipt,seal){
    need(Buffer.isBuffer(receipt)&&receipt.length>0&&receipt.length<=4096&&
      pin(seal)&&bytes(receipt)===seal,'prior supplement receipt required');
    const record=verified(proofs);
    need(encode(record).equals(receipt),'supplement changed');
    return {summary:{...summary,checkedSlots:record.counts},
      compare:nonce=>{
        distinct([nonce,outside,retained,seal]);
        return hash('private comparison',nonce,record.compared);
      },
      page:select=>{
        const chosen=result.byName(select());
        need(chosen.changes.some(c=>eligible(c)&&allFive(c)),'selection needs funded transfer');
        const view=project(book,chosen,binding);
        const checkpoints=heights.map(height=>{
          const a=views.get(height).records.get(view.name);
          return a?{height,present:true,owner:a.owner,epoch:a.Epoch,credit:a.Credit,
            stake:a.Stake,direct:a.Direct,rewards:a.Rewards,pending:a.Pending,posts:a.posts?.length??0}
            :{height,present:false};
        });
        return {view:{...view,checkpoints},blockTimes};
      }};
  }
  return {scope,required,state,inventory:proofs=>encode(verified(proofs)),restore};
}
