// A veto under two pre-held checkpoints and a fresh, independently selected
// stop. An execution hash chain does not establish fork choice or finality.
import assert from 'node:assert/strict';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {fields,readHeader} from '../../beacon/header.mjs';
import {width,network,stamp,good,root,bytes,fingerprint,acceptLines} from './parent-line.mjs';

export const shape='caw/sepolia/held-execution/1';
export const span=width-64;
const names='hash parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot requestsHash blockAccessListHash slotNumber';

// Hash the actual provider header. Keep no transactions, withdrawals, client
// metadata or non-header fields. No lookup by address, name or storage key.
export function compact(block,number,hash,now){
  assert(good(number)&&root(hash)&&good(now),'outside height and hash');
  const h=verifySepoliaHeader(block,{number,hash,now,maxFutureSeconds:0,maxAgeSeconds:width*12+1800});
  assert(h.profile==='amsterdam-23'&&root(h.parentHash)&&root(h.stateRoot)&&
    root(block.parentBeaconBlockRoot),'execution header profile');
  return Object.fromEntries(names.split(' ').map(k=>[k,block[k]]));
}

export function matches(block,message){
  assert(message&&Number(message.slot)===Number(block.slotNumber)&&
    message.parent_root===block.parentBeaconBlockRoot,'execution and consensus parents diverge');
}

export function checkpoints(older,current){
  const rows=[current.point,...[...older].sort((a,b)=>b.slot-a.slot)];
  assert(rows.length===3&&new Set(rows.map(r=>r.hash)).size===3&&root(rows[0].stateRoot)&&
    current.tip.hash===rows[0].hash&&current.tip.height===rows[0].height&&
    current.tip.stateRoot===rows[0].stateRoot,'independent execution stops');
  for(const [i,r] of rows.entries()){
    const newer=rows[i-1];
    assert(root(r.hash)&&good(r.height)&&good(r.finalized)&&r.finalized===r.slot+64&&
      (!i||(newer.height>r.height&&newer.height-r.height<=newer.finalized-r.finalized)),
      'impossible execution stop order');
  }
  assert(rows[0].finalized-rows[2].finalized<=span,'bounded execution walk');
  return rows;
}

function follow(copy,parents,rows,current,side,now){
  const {point,at,error:e}=current;
  const [first,,last]=rows;
  assert(fields(copy,'meta blocks')&&fields(copy.meta,'schema network side began at count')&&
    copy.meta.schema===shape&&copy.meta.network===network&&copy.meta.side===side&&
    Array.isArray(copy.blocks)&&copy.blocks.length===copy.meta.count&&
    copy.meta.count===first.height-last.height+1,'missing or extra execution blocks');
  const m=copy.meta;
  assert(good(m.began)&&good(m.at)&&m.at>=m.began&&m.at-m.began<=120&&at+e<m.began-e&&
    m.began-e>=stamp(first.finalized)&&m.at<=now&&m.at<point.expires,'execution window');
  const beacon=new Map(parents.headers.map(row=>{
    const {slot,message}=readHeader(row);
    return [slot,message];
  }));
  const retained=new Map(rows.map(r=>[r.height,r]));
  const seen=new Set(),line=[];
  let hash=first.hash,above=first.finalized,withoutPayload=0;
  for(const [i,b] of copy.blocks.entries()){
    assert(fields(b,names),'store only header fields');
    const n=first.height-i;
    compact(b,n,hash,m.at);
    const slot=Number(b.slotNumber);
    assert(slot<above&&slot>=last.finalized-1&&!seen.has(hash),'unordered payloads');
    matches(b,beacon.get(slot));
    if(retained.has(n)){
      const r=retained.get(n);
      assert(slot===r.finalized-1&&hash===r.hash&&
        (i!==0||b.stateRoot===point.stateRoot),'different payload at a retained height');
      retained.delete(n);
    }
    seen.add(hash);
    line.push([n,slot,hash]);hash=b.parentHash;above=slot;
  }
  assert(!retained.size&&!seen.has(hash),'missing retained payload or cycle');
  // An occupied beacon slot need not have an execution payload on this line.
  const payloadSlots=new Set(line.map(x=>x[1]));
  for(const slot of beacon.keys())if(slot>=last.finalized-1&&slot<first.finalized&&
    !payloadSlots.has(slot))++withoutPayload;
  return {high:first.height,low:last.height,blocks:line.length,withoutPayload,
    commitment:fingerprint(bytes(line))};
}

export function joined(older,current,parents,copies,now,live){
  const parentLine=acceptLines(older,current,parents,now,live);
  const rows=checkpoints(older,current);
  assert(Array.isArray(copies)&&copies.length===2,'both execution walks required');
  const [a,b]=copies.map((c,i)=>follow(c,parents[i],rows,current,'ab'[i],now));
  assert.deepEqual(a,b,'different execution histories');
  return {parentLine,executionLine:{...a,retained:rows.length,
    at:Math.max(...copies.map(c=>c.meta.at))}};
}
