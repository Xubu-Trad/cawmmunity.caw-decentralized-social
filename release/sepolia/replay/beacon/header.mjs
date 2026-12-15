// Derive the SSZ BeaconBlockHeader root from the five fields, independently
// of the bootstrap and the execution provider. The proposer signature is
// not an authority in this check. Finality is verified by the two readers.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';

export const origin='https://ethereum-sepolia-beacon-api.publicnode.com';
export const schema='community.caw/sepolia/beacon-first/1';
const genesis={
  genesis_time:'1655733600',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078',
  genesis_fork_version:'0x90000069'
};
export function check(ok,reason){
  if(!ok)throw Error(reason);
}
export const pin=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
export const fields=(x,names)=>!!x && typeof x==='object' && !Array.isArray(x) &&
  equal(Object.keys(x).sort(),names.split(' ').sort());
const nonzero=x=>x!=='0x'+'0'.repeat(64);
const root=x=>typeof x==='string' && /^0x[0-9a-f]{64}$/.test(x) && nonzero(x);
const time=slot=>Number(genesis.genesis_time)+slot*12;
const chunk=bytes=>createHash('sha256').update(bytes).digest();
const pair=(a,b)=>chunk(Buffer.concat([a,b]));
const word=x=>{
  check(typeof x==='string' && /^(?:0|[1-9][0-9]{0,19})$/.test(x) && BigInt(x)<2n**64n,'uint64');
  const b=Buffer.alloc(32);
  b.writeBigUInt64LE(BigInt(x));
  return b;
};
const raw=x=>{
  check(root(x),'header field');
  return Buffer.from(x.slice(2),'hex');
};

export function tree(header){
  check(fields(header,'slot proposer_index parent_root state_root body_root'),'header schema');
  const a=pair(word(header.slot),word(header.proposer_index));
  const b=pair(raw(header.parent_root),raw(header.state_root));
  const zero=Buffer.alloc(32);
  const c=pair(raw(header.body_root),zero);
  return '0x'+pair(pair(a,b),pair(c,pair(zero,zero))).toString('hex');
}

export function readHeader(record){
  check(fields(record,'execution_optimistic finalized data') && record.finalized===true &&
    record.execution_optimistic===false,'header finality flags');
  const row=record.data;
  check(fields(row,'root canonical header') && row.canonical===true && fields(row.header,'message signature') &&
    typeof row.header.signature==='string' && /^0x[0-9a-f]{192}$/.test(row.header.signature),'header response');
  const message=row.header.message;
  check(tree(message)===row.root,'SSZ root');
  const slot=Number(message.slot);
  check(Number.isSafeInteger(slot) && Number.isSafeInteger(time(slot)) && slot>0,'slot');
  return {slot,root:row.root,message};
}

export function clock(tip,now){
  check(Number.isSafeInteger(now) && time(tip.slot)<=now && now-time(tip.slot)<=3600,'tip age');
  // Gloas finality here commits the execution block at slot N-1. The
  // checkpoint is the epoch boundary before the epoch of that execution slot.
  const slot=32*(Math.floor((tip.slot-1)/32)-1);
  check(slot>0 && now-time(slot)<=3600,'checkpoint age');
  return slot;
}

export function before(data,observed){
  check(fields(data,'schema origin spki chain finalized checkpoint child at') &&
    data.schema===schema && data.origin===origin && pin(data.spki),'first source');
  check(Number.isSafeInteger(observed) && Number.isSafeInteger(data.at) && data.at<=observed,'first time');
  check(equal(data.chain,{data:genesis}),'Sepolia genesis');
  const tip=readHeader(data.finalized), slot=clock(tip,data.at);
  const start=readHeader(data.checkpoint), child=readHeader(data.child);
  check(start.slot===slot && child.slot===slot+1 && child.message.parent_root===start.root &&
    child.slot<tip.slot,'beacon ancestry');
  return {tip,start,child};
}
