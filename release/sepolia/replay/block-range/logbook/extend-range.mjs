// Grow a sealed local range even if its operator has disappeared. The
// replacement may serve ONLY the missing suffix and new terminal state.
// No name, local path, old response, outside pin or assessment goes to it.
import {join,resolve,sep} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {capture} from './range-capture.mjs';
import {unpack} from './recover.mjs';
import {settings,pin,one,encode,digest,commitment,openParts,rebuild} from './range-reader.mjs';

const q=n=>'0x'+n.toString(16);
const equal=(a,b)=>encode(a).equals(encode(b));
const notInside=(a,b)=>a!==b&&!a.startsWith(b+sep)&&!b.startsWith(a+sep);

// The transport may retry only the local prefix for old data. Never fall
// through to an upstream if a hash differs or a local group is missing.
export function splitAt(previous,parts,limit,upstream){
  const {blocks,batches}=unpack(parts.slice(1,3),previous);
  return async(method,params,expected)=>{
    if(method==='eth_chainId'&&!params.length)return upstream(method,params);
    const header=method==='eth_getBlockByNumber';
    if(header||method==='eth_getBlockReceipts'){
      const n=Number(params[0]);
      need(Number.isSafeInteger(n)&&n>=1&&n<=limit&&params[0]===q(n)&&
        (header?params.length===2&&params[1]===false:params.length===1),'ordinary read only');
      if(n>previous)return upstream(method,params,expected);
      const values=blocks.get(n);
      need(values?.length===1,'retained header');
      if(header)return structuredClone(values[0]);
      const groups=batches.get(n);
      need(values[0].hash===expected&&groups?.length===1,'retained receipts');
      return structuredClone(groups[0]);
    }
    need(method==='eth_getProof'&&params.length===3&&Array.isArray(params[1])&&
      !params[1].length&&params[2]===q(limit),'terminal programs only');
    return upstream(method,params);
  };
}

export function overlap(prefix,next,height,end){
  // Both batches are already root checked by rebuild. Untrusted annotations
  // and receipt provider labels need not agree. Compare canonical block IDs.
  const a=unpack([prefix[1]],height).blocks,b=unpack([next[1]],end).blocks;
  need(height<end&&a.size===height&&b.size===end,'growth');
  for(let n=1;n<=height;n++){
    const left=a.get(n),right=b.get(n);
    need(left?.length===1&&right?.length===1&&
      left[0].hash===right[0].hash,'conflicting prefix');
  }
  need(b.get(height+1)?.[0]?.parentHash===a.get(height)[0].hash,'disconnected boundary');
}

function make([n,parent,roles,round,reference,kept,seal,to,laterRound,laterReference,work]){
  need([kept,work,parent,roles,round,reference,seal,laterRound,laterReference].every(
    p=>typeof p==='string'&&p.length>1&&p.length<1600&&resolve(p)===p&&!/[\x00-\x1f\x7f]/.test(p)),
    'absolute private paths');
  const before=settings(n,parent,roles),after=settings(to,parent,roles);
  need(before.end<after.end&&before.binding===after.binding&&before.origin===after.origin&&
    notInside(work,kept)&&
    [parent,roles,round,reference,seal,laterRound,laterReference].every(p=>notInside(p,work)),
    'separate inputs and growing range');
  const earlier=pin(round),outside=pin(reference),later=pin(laterRound),target=pin(laterReference);
  need(new Set([earlier,outside,later,target]).size===4,'two distinct rounds');
  // Reconstruct before contacting any provider. Recompute the seal from the
  // file set. Its provenance and time still need an independent witness.
  const prior=openParts(kept),initial=rebuild(prior,before,earlier,outside);
  const saved=encode(initial.receipt);
  need(one(seal,1024).equals(saved),'retained seal');
  const id=digest(['extend-range/1',before,initial.receipt,earlier,after,later,target]);
  const confirm=options=>need(options.end===after.end&&options.binding===after.binding&&
    options.origin===after.origin&&commitment(options,later)===target,'later outside pin');
  return {id,confirm,route:up=>splitAt(before.end,prior,after.end,up),compare(next,opts){
    need(equal(opts,after),'settings changed');
    const final=rebuild(next,after,later,target);
    overlap(prior,next,before.end,after.end);
    const a=initial.book,b=final.book;
    need(a.report.receiptCount<=b.report.receiptCount&&
      equal(a.changes,b.changes.filter(c=>c.height<=before.end))&&
      equal(a.events,b.events.filter(e=>e.height<=before.end)),'different earlier events');
    const additions=b.changes.filter(c=>c.height>before.end&&c.funded&&c.writerAtPriorEpoch);
    const previous=new Map(a.accounts.map(x=>[x.tokenId,x]));
    const crossed=additions.filter(c=>{
      const user=previous.get(c.token);
      return user?.owner===c.from&&BigInt(user.Epoch)+1n===BigInt(c.epoch)&&
        user.posts?.some(p=>p.Writer===c.from&&p.Block<=before.end&&p.Epoch===String(user.Epoch))&&
        ['credit','stake','direct','rewards','pending'].every(k=>BigInt(c[k])>0n);
    });
    const retained=openParts(kept);
    need(prior.every((p,i)=>p.equals(retained[i]))&&one(seal,1024).equals(saved)&&
      pin(round)===earlier&&pin(reference)===outside&&pin(laterRound)===later&&
      pin(laterReference)===target&&equal(settings(n,parent,roles),before)&&
      equal(settings(to,parent,roles),after),'inputs changed');
    return {...final.report,operation:'LOCAL_RANGE_EXTENSION',prefix:before.end,
      addedBlocks:after.end-before.end,addedReceipts:b.report.receiptCount-a.report.receiptCount,
      checkedStorageHeights:[before.end,after.end],earlierEventsCompared:a.events.length,
      fundedTransfersByEarlierAuthors:crossed.length,earlierRequests:'LOCAL_ONLY',
      oldSealReopened:true,bothReferencesCompared:true,independentOriginProved:false,
      clockProved:false,release:false};
  }};
}

export async function extend(args){
  const [mode,style,n,parent,roles,round,ref,archive,seal,to,nextRound,nextRef,work,...tail]=args;
  need(['start','resume','compare'].includes(mode)&&
    (mode==='compare'?style==='offline'&&!tail.length:['block','single'].includes(style)&&tail.length===1),
    'exact arguments');
  const prior=make([n,parent,roles,round,ref,archive,seal,to,nextRound,nextRef,work]);
  if(mode==='compare'){
    need(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated comparison');
    return prior.compare(openParts(join(work,'ordinary')),settings(to,parent,roles));
  }
  return capture([mode,style,to,parent,roles,work,...tail],prior);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  extend(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check both outside pins, the old seal, the boundary and the missing range.');
    process.exitCode=2;
  });
}
