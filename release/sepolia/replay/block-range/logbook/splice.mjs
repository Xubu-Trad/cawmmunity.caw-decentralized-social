// Two independent storage heights. Each input is one set of five files.
// The later set contains ONLY the missing blocks and their receipts.
// Neither source is contacted. There is deliberately no account selector.
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {Buffer} from 'node:buffer';
import {need} from '../state/trie.mjs';
import {unpack} from './recover.mjs';
import {names,limits,digest,bytes,encode,rebuild} from './range-reader.mjs';

const same=(a,b)=>encode(a).equals(encode(b));
const pin=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&!/^0+$/.test(x);
const tally=(x,y)=>x.length+y.length+1<=8<<20;
function rows(x,y){
  need(tally(x,y),'combined archive exceeds private file budget');
  return Buffer.concat([x,Buffer.from('\n'),y]);
}
function files(parts){
  need(Array.isArray(parts)&&parts.length===names.length&&
    parts.every((b,i)=>Buffer.isBuffer(b)&&b.length>0&&b.length<=(i?8<<20:64)),
    'five bounded files');
}
function context(a,b){
  for(const d of [a,b]){
    const {end,origin,roles}=d.settings;
    need(same(d.settings,limits(String(end),origin.slice(2),roles)),'range settings');
  }
  const values=[a.round,a.reference,b.round,b.reference];
  need(values.every(pin)&&new Set(values).size===4,'fresh pins');
  const x=a.settings,y=b.settings;
  need(x.end<y.end&&x.origin===y.origin&&x.binding===y.binding&&same(x.roles,y.roles),
    'different trial or non-increasing heights');
}

export function splice(earlier,later,tail){
  context(earlier,later);
  const first=earlier.held;
  files(first);files(tail);
  const before=rebuild(first,earlier.settings,earlier.round,earlier.reference);
  need(encode(before.receipt).equals(earlier.seal),'changed earlier archive');
  need(parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(tail[0]),64)==='0xaa36a7','different chain file');
  const lo=earlier.settings.end,hi=later.settings.end;
  const head=unpack([tail[1]],hi),log=unpack([tail[2]],hi);
  need(!head.batches.size&&!head.proofs.length&&!log.proofs.length&&!log.blocks.size&&
    head.blocks.size===hi-lo&&[...head.blocks].every(([n,v])=>n>lo&&v.length===1)&&
    [...log.batches].every(([n,v])=>n>lo&&v.length===1),'suffix only');
  const old=unpack([first[1]],lo).blocks;
  need(head.blocks.get(lo+1)?.[0].parentHash===old.get(lo)?.[0].hash,'disconnected suffix');
  const parts=[first[0],rows(first[1],tail[1]),rows(first[2],tail[2]),tail[3],tail[4]];
  const after=rebuild(parts,later.settings,later.round,later.reference);
  // rebuild checks the complete header and receipt chains and both sets
  // of proofs. Compare the replayed earlier actions and ownership changes
  // as well. Do not compare a past recipient against a present owner.
  const a=before.book,b=after.book,prior=x=>x.height<=lo;
  need(same(a.changes,b.changes.filter(prior))&&same(a.events,b.events.filter(prior))&&
    a.report.receiptCount<=b.report.receiptCount,'earlier history changed');
  const table=new Map(a.accounts.map(x=>[x.tokenId,x]));
  const moved=b.changes.filter(c=>{
    const account=table.get(c.token);
    return c.height>lo&&c.funded&&c.writerAtPriorEpoch&&account?.owner===c.from&&
      BigInt(account.Epoch)+1n===BigInt(c.epoch)&&
      account.posts?.some(p=>p.Writer===c.from&&p.Block<=lo&&p.Epoch===String(account.Epoch))&&
      ['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n);
  });
  const receipt={schema:'caw/held-suffix/1',from:lo,to:hi,before:before.receipt,
    suffix:digest(['caw/held-suffix/1',names.map((n,i)=>[n,tail[i].length,bytes(tail[i])])]),
    after:after.receipt};
  const report={scope:'OFFLINE_LOCAL_SUFFIX_ONLY',earlierScope:before.report.scope,
    laterScope:after.report.scope,retainedHeights:[lo,hi],newBlocks:hi-lo,
    earlierReceipts:a.report.receiptCount,addedReceipts:b.report.receiptCount-a.report.receiptCount,
    storageKeys:[a.report.terminalSlots,b.report.terminalSlots],
    earlierActions:a.events.length,addedActions:b.events.length-a.events.length,
    transferredEarlierWriters:moved.length,earlierNames:a.accounts.length,names:b.accounts.length,
    posts:b.report.posts,completeReceiptHistoryCompared:true,allStorageHeightsChecked:false,
    selectedNameRequested:false,transactionReplay:false,transactionAssociation:false,
    initialTrustEstablished:false,independentCustody:false,builderOutageProved:false,
    publicFinality:false,signingEnabled:false,release:false};
  return {receipt,parts,report};
}

// Call after the cutoff with a separately retained receipt, never one
// generated from the proposed replacement in the same operation.
export function reopen(earlier,later,tail,held){
  need(Buffer.isBuffer(held)&&held.length>0&&held.length<=2048,'retained receipt');
  const v=splice(earlier,later,tail);
  need(encode(v.receipt).equals(held),'different retained split');
  return v;
}
