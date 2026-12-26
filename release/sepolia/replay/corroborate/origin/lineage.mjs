// Read public block headers only. The returned parent sequence is untrusted
// until compared with externally pinned observations and verified finality.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {tree,readHeader,fields} from '../../beacon/header.mjs';
import {open,pinned,store,encode,digest,beacon} from './collect.mjs';

const schema='caw/sepolia/beacon-lineage/1';
const cap=192;
function order(first,last){
  assert(Number.isSafeInteger(first)&&first>0&&Number.isSafeInteger(last)&&
    last>first&&last-first<=cap,'unsupported beacon interval');
}

// Only parent_root counts as an edge. Decreasing slot numbers alone would
// admit an unrelated chain. Skipped slots are allowed between actual parents.
export function lineage(record,preflight,head){
  assert(fields(record,'schema network headers')&&record.schema===schema&&record.network===11155111&&
    Array.isArray(record.headers)&&record.headers.length>=2&&record.headers.length<=cap+1,
    'bounded beacon sequence');
  const {slot,root,exactFinalizedSlot,exactFinalizedRoot}=preflight;
  const {signedSlot,signedRoot}=head;
  order(slot,signedSlot);
  assert(Number.isSafeInteger(exactFinalizedSlot)&&slot<exactFinalizedSlot&&
    exactFinalizedSlot<=signedSlot&&[root,exactFinalizedRoot,signedRoot].every(beacon),'three anchors');
  let parent=signedRoot,previous=signedSlot+1,found=false;
  for(const h of record.headers){
    const hash=tree(h),n=Number(h.slot);
    assert(hash===parent&&Number.isSafeInteger(n)&&n>=slot&&n<previous,'disconnected beacon header');
    if(previous===signedSlot+1)assert(n===signedSlot,'different signed slot');
    if(n===exactFinalizedSlot){
      assert(hash===exactFinalizedRoot,'different first finality');
      found=true;
    }
    if(n===slot)assert(hash===root,'different initial checkpoint');
    parent=h.parent_root;
    previous=n;
  }
  assert(previous===slot&&found,'missing anchor');
  const edges=record.headers.length-1;
  return {headers:edges+1,parentLinks:edges,skippedSlots:signedSlot-slot-edges,
    firstSlot:slot,observedSlot:exactFinalizedSlot,lastSlot:signedSlot};
}

function anchors(early,later){
  const start=early.start.data.header.beacon;
  assert.deepEqual(later.start.data.header.beacon,start,'different bootstraps');
  const first=early.tip.data.finalized_header.beacon;
  const last=later.tip.data.finalized_header.beacon;
  const obs={slot:Number(start.slot),root:tree(start),
    exactFinalizedSlot:Number(first.slot),exactFinalizedRoot:tree(first)};
  const head={signedSlot:Number(last.slot),signedRoot:tree(last)};
  order(obs.slot,head.signedSlot);
  assert(obs.slot<obs.exactFinalizedSlot&&obs.exactFinalizedSlot<=head.signedSlot,'finality order');
  return {start,first,last,obs,head};
}

// read is an explicitly supplied transport. Known endpoints of the interval
// need no lookup. The first observed finalized block must be on this path.
export async function gather(early,later,read){
  const {start,first,last,obs,head}=anchors(early,later);
  const headers=[last];
  while(headers.at(-1).slot!==start.slot){
    const child=headers.at(-1),id=child.parent_root;
    assert(headers.length<=cap,'parent budget');
    const next=id===obs.root?start:id===obs.exactFinalizedRoot?first:readHeader(await read(id)).message;
    assert(tree(next)===id&&Number(next.slot)<Number(child.slot)&&Number(next.slot)>=obs.slot,
      'wrong parent response');
    assert(Number(child.slot)<=obs.exactFinalizedSlot||Number(next.slot)>=obs.exactFinalizedSlot,
      'bypassed first finality');
    headers.push(next);
  }
  const record={schema,network:11155111,headers};
  return {record,counts:lineage(record,obs,head)};
}

export async function collect(args){
  const [mode,config,key,left,a,right,b,dest]=args;
  assert(mode==='--online'&&args.length===8&&dest&&digest(key),'explicit online collection only');
  const peer=open(config,key,4096);
  assert(peer.network===11155111&&peer.schema==='caw/sepolia/header-source/1','Sepolia peer');
  const early=open(left,a),later=open(right,b);
  let queries=0;
  const {record,counts}=await gather(early,later,async id=>{
    if(queries++)await wait(1000);
    return pinned(peer,'/eth/v1/beacon/headers/'+id);
  });
  return {scope:'UNAUTHENTICATED_PARENT_SEQUENCE',...counts,queries,
    digest:store(dest,encode(record)),publicFinality:false,initialTrustEstablished:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  collect(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(()=>{
    console.error('INCOMPLETE. Check the pinned header source, both signed inputs and the parent sequence.');
    process.exitCode=2;
  });
}
