// Public traffic follows the latest signed head, never a reader's private slot.
import assert from 'node:assert/strict';
import {stamp,beacon} from './collect.mjs';
import {word} from '../../../observer/state.mjs';

export const chain=11155111;
export const historyAddress='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
export const period=slot=>Math.floor(slot/8192);
export const uint=n=>Number.isSafeInteger(n)&&n>0&&n<10000000000;
export const boundary=s=>uint(s)&&s>=11296768&&s%32===0;
export function slots(slot){
  assert(boundary(slot),'unexpected Sepolia slot');
  return [32,64,96,128].map(n=>slot-n);
}
export function keys(slot){
  return slots(slot).flatMap(s=>{
    const i=stamp(s+1)%8191;
    return [word(i),word(i+8191)];
  });
}
export function age(slot,began,end,error){
  return boundary(slot)&&[began,end,error].every(uint)&&error<=60&&
    began<=end&&end-began<=90&&began-error>=stamp(slot)&&end+error<stamp(slot)+1800;
}

// Diagnostics only for the explicit public integration samples. Some
// endpoints omit optimism. Never promote these examples to a private source.
export function checkPublicHead(record,{root,slot}){
  const f=record?.data?.finalized;
  assert(boundary(slot)&&beacon(root)&&f&&typeof f.epoch==='string'&&
    /^[1-9][0-9]{0,9}$/.test(f.epoch)&&beacon(f.root),'malformed public reference');
  assert(!Object.hasOwn(record,'execution_optimistic')||record.execution_optimistic===false,
    'optimistic or invalid execution status');
  assert(f.epoch===String(slot/32),'public finalized epochs differ');
  assert(f.root===root,'different roots at the same public epoch');
}
