// A keeps a finalized header. Two epochs later B requests that exact root
// as its own lookback. The shared root is fixed before looking at an archive.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {dirname} from 'node:path';
import {constants,openSync,fsyncSync,closeSync} from 'node:fs';
import {setTimeout as pause} from 'node:timers/promises';
import {fields,readHeader} from '../../beacon/header.mjs';
import {rotate} from '../witness.mjs';
import {inspect} from './operator.mjs';
import {bootstrap,verifyOrigin} from './follow.mjs';
import {match} from './header.mjs';
import {clock,stamp,open,store,encode,digest,pinned,recover,timely} from './collect.mjs';
import {lineage} from './lineage.mjs';

const network=11155111;
const trail='caw/sepolia/beacon-lineage/1';
const chain='caw/sepolia/two-epoch-hold/1';
const proof='caw/sepolia/earlier-committee/1';
const isTime=t=>Number.isSafeInteger(t)&&t>0;
const epoch=h=>h.slot%32===0&&h.slot>0;
const same=(a,b)=>a.slot===b.slot&&a.root===b.root;
const short=({slot,root})=>({slot,root});
const steps=x=>Math.floor(x/8192);

export function reservation(party,notes,prior,a,id,b,key,at){
  assert(fields(party,'schema network earlierCustody laterCustody uncertaintySeconds')&&
    party.schema==='caw/sepolia/observation-policy/1'&&party.network===network,'outside policy');
  const {uncertaintySeconds:e}=party;
  // The two private notes describe the operators and how they were
  // authenticated out of band. A digest cannot vouch for their content.
  const inputs=[party.earlierCustody,party.laterCustody,notes,id,key,...(prior==='-'?[]:[prior])];
  assert(inputs.every(digest)&&new Set(inputs).size===inputs.length,'separate prior inputs');
  assert(isTime(at)&&Number.isSafeInteger(e)&&e>=1&&e<=20,'clock bound');
  const x=inspect(a,at),y=inspect(b,at);
  assert([x.start,x.tip,y.start,y.tip].every(epoch)&&same(x.tip,y.start)&&
    x.start.slot+64===y.start.slot&&y.start.slot+64===y.tip.slot,'shared header mismatch');
  assert(a.at+e<b.began-e&&b.at+e<at-e&&at-b.at<=90&&
    b.at-a.began<=1300&&stamp(x.tip.slot)<=a.began-e&&stamp(y.tip.slot)<=b.began-e,
    'clock windows');
  timely(x.start.slot,a.at,at+e);
  return {schema:chain,network,at,uncertaintySeconds:e,policy:notes,prior,
    earlier:id,later:key,first:short(x.start),held:short(x.tip),last:short(y.tip),
    firstBegan:a.began,lastAt:b.at,expires:stamp(x.tip.slot)+3600};
}

export function pair(args,at){
  assert(args.length===7,'policy, predecessor and two observations');
  const [p,x,prior,a,y,b,z]=args;
  return reservation(open(p,x,4096),x,prior,open(a,y,65536),y,open(b,z,65536),z,at);
}

function put(path,value){
  const pin=store(path,encode(value));
  const dir=openSync(dirname(path),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_DIRECTORY);
  try{fsyncSync(dir)}finally{closeSync(dir)}
  assert.deepEqual(open(path,pin),value);
  return pin;
}

export function prepare(args){
  assert(args.length===8,'reservation arguments');
  const [dest,...prior]=args;
  const endorsed=pair(prior,clock());
  const pin=put(dest,endorsed);
  return {scope:'TWO_LOCAL_REPORTS_ONLY',slot:endorsed.held.slot,root:endorsed.held.root,
    pin,expires:endorsed.expires,initialTrustEstablished:false,independentCustody:false};
}

export function heldRecord(args){
  assert(args.length===9,'reservation and its raw inputs');
  const [file,pin,...rest]=args;
  const expected=open(file,pin,4096);
  const checked=pair(rest,expected.at);
  assert.deepEqual(checked,expected,'reservation differs');
  return checked;
}

export function earlierPath(held,rows){
  // This path ends exactly where the later bootstrap begins.
  return lineage(rows,{...held.first,exactFinalizedSlot:held.held.slot,
    exactFinalizedRoot:held.held.root},{signedSlot:held.held.slot,signedRoot:held.held.root});
}

export async function fetchEarlier(held,client,read,load){
  const head=readHeader(client.first);
  assert(same(head,held.held),'wrong first operator');
  const headers=[head.message];
  while(Number(headers.at(-1).slot)>held.first.slot){
    const id=headers.at(-1).parent_root;
    assert(headers.length<=64,'interval bound');
    const prev=readHeader(id===held.first.root?client.selected:await read(id));
    assert(prev.root===id&&prev.slot>=held.first.slot&&prev.slot<Number(headers.at(-1).slot),
      'wrong beacon parent');
    headers.push(prev.message);
  }
  const parents={schema:trail,network,headers};
  earlierPath(held,parents);
  const start=await load(held.first);
  assert.deepEqual(start.data.header.beacon,headers.at(-1),'wrong earlier bootstrap');
  return {schema:proof,network,parents,start};
}

// Explicit pinned HTTPS header requests plus a light-client bootstrap
// verified against the held earlier root. No CAW history input.
export async function acquire(args){
  assert(args.length===12,'earlier committee arguments');
  const [out,origin,pin,...pre]=args;
  const held=heldRecord(pre);
  timely(held.first.slot,held.at,clock()+held.uncertaintySeconds);
  const selected=open(origin,pin,4096);
  assert(selected.schema==='caw/sepolia/header-source/1'&&selected.network===network,'header source');
  const a=open(pre[5],pre[6],65536);
  let n=0;
  const result=await fetchEarlier(held,a,async id=>{
    if(n++)await pause(1000);
    return pinned(selected,'/eth/v1/beacon/headers/'+id);
  },bootstrap);
  const done=clock();
  assert(done>=held.at,'clock rollback');
  timely(held.first.slot,held.at,done+held.uncertaintySeconds);
  return {scope:'EARLIER_INPUT_ONLY',links:result.parents.headers.length-1,queries:n+1,
    pin:put(out,result),initialTrustEstablished:false,independentCustody:false};
}

// Re-verify the newer signature using keys proved under A's earlier root.
// The keys can be the same in both periods. No extra signatures are counted.
export function carried(held,old,first,head,crossing){
  assert(fields(old,'schema network parents start')&&old.schema===proof&&old.network===network,'earlier data');
  const path=earlierPath(held,old.parents);
  assert.deepEqual(old.start.data.header.beacon,old.parents.headers.at(-1),'earlier header');
  assert.deepEqual(first.start.data.header.beacon,old.parents.headers[0],'different junction');
  const advance=steps(head.signatureSlot)-steps(held.first.slot);
  assert(Array.isArray(crossing)&&advance>=0&&advance<=1&&crossing.length===advance,
    'exact committee advance required');
  const {active,rotations}=rotate(held.first,old.start,crossing,first.at);
  const signed=active.verify(first.tip,first.execution,first.at);
  assert(signed.finalizedSlot===held.last.slot&&signed.finalizedBeaconRoot===held.last.root&&
    head.signedSlot===signed.finalizedSlot&&head.signedRoot===signed.finalizedBeaconRoot&&
    head.head===signed.executionHash&&head.height===signed.executionBlock&&
    head.participants===signed.participants&&head.signatureSlot===signed.signatureSlot,
    'conflicting signed histories');
  return {earlierLinks:path.parentLinks,earlierSkipped:path.skippedSlots,
    committeeFrom:steps(held.first.slot),committeeTo:active.period,rotations:rotations.length};
}

export function chronological(held,origin,first,now,historical){
  const e=held.uncertaintySeconds;
  assert(isTime(now)&&isTime(origin.began)&&isTime(first.at)&&first.at<=now&&
    held.at+e<origin.began-e&&origin.began-held.lastAt<=120&&
    origin.at<=first.at,'origin order');
  // The first header must still be recent when the first signature was
  // collected. The independently observed overlap governs the final expiry.
  timely(held.first.slot,held.at,first.at+e);
  const finish=historical?first.at:now;
  timely(held.held.slot,held.at,finish+e);
  assert(finish+e<held.expires,'no time left');
}

export async function checkStart(args){
  const [mode,...rest]=args;
  assert(['historical','current'].includes(mode)&&rest.length===25,'complete two-epoch input');
  const past=mode==='historical';
  const then=clock(),held=heldRecord(rest.slice(0,9));
  const [old,k,bridge,b,config,c,src,s,hdr,h,header,z,shortFile,j,parents,q]=rest.slice(9);
  assert((bridge==='-')===(b==='-'),'explicit rotation policy');
  const crossing=bridge==='-'?[]:open(bridge,b);
  if(bridge!=='-')assert(crossing.length===1,'unneeded transition');
  const providers=open(config,c,4096),origin=open(src,s),first=open(shortFile,j);
  chronological(held,origin,first,then,past);
  const point=await recover(origin,providers,then,past);
  const raw=open(header,z,16384);
  assert(raw.at<=first.at,'header after signature');
  const beacon=match(point,providers,open(hdr,h,4096),raw,then,past);
  assert.deepEqual(beacon,first.start.data.header.beacon,'source header');
  assert(same(point,held.held)&&point.finalized===held.last.slot&&point.expires===held.expires,'outside root');
  const head=await verifyOrigin(point,first,then,past);
  const forward=lineage(open(parents,q,131072),{...point,exactFinalizedSlot:held.last.slot,
    exactFinalizedRoot:held.last.root},head);
  const chain=carried(held,open(old,k),first,head,crossing);
  const done=clock();
  assert(done>=then,'clock rollback');
  chronological(held,origin,first,done,past);
  return {schema:'caw/sepolia/observed-handoff/1',network,scope:past?'HISTORICAL_ONLY':'CURRENT_RELATIVE_TO_OUTSIDE_PINS',
    reservation:rest[1],held,earlier:k,transition:b,policy:c,origin:s,headerPolicy:h,header:z,
    firstProof:j,firstPath:q,point,head,forward,...chain,archiveUsed:false,
    ...(past?{}:{checkedAt:done,remainingWithMargin:held.expires-done-held.uncertaintySeconds}),
    identityProved:false,independentCustody:false,initialTrustEstablished:false,
    publicFinality:false,signingEnabled:false,publicTransactions:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [mode,...args]=process.argv.slice(2);
  try{
    const out=mode==='reserve'?prepare(args):mode==='--collect'?await acquire(args):await checkStart([mode,...args]);
    console.log(JSON.stringify(out,null,2));
  }catch{
    console.error('INCOMPLETE. Check the earlier and later observations, pins, overlap, age and committee proofs.');
    process.exitCode=2;
  }
}
