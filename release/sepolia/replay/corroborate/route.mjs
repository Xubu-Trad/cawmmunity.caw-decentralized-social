// Only the operator can schedule a change, by supplying the ordinal of the
// first new checkpoint (initial observation = 1). No URLs in archive inputs.
import assert from 'node:assert/strict';

const standard=Object.freeze({providers:Object.freeze(['publicnode','panda']),
  mode:'--window',schema:'caw/sepolia/two-rings/1',byHash:false});
const replacement=Object.freeze({providers:Object.freeze(['publicnode','tenderly']),
  mode:'--window-tenderly',schema:'caw/sepolia/two-rings-by-hash/1',byHash:true});

export function route(ordinal,from){
  assert(Number.isSafeInteger(ordinal)&&ordinal>=1&&ordinal<=5,'checkpoint ordinal');
  if(from===undefined)return standard;
  assert(Number.isSafeInteger(from)&&from>=2&&from<=5,'first replacement checkpoint');
  return ordinal>=from?replacement:standard;
}

export function executionChoice(p,ordinal,from){
  if(!route(ordinal,from).byHash)return p;
  assert.equal(p.execution,'https://rpc.sepolia.ethpandaops.io','unexpected previous execution origin');
  const execution='https://sepolia.gateway.tenderly.co';
  assert(![p.consensus,p.archive,...p.authorities.map(x=>x.origin)].includes(execution),
    'duplicate origin');
  return {...p,execution};
}

export function selector(s,expected){
  return expected.byHash?{blockHash:s.current.parentHash,requireCanonical:true}:s.selector;
}
