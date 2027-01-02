// One fixed public comparison. There is no interactive choice of a new slot.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hash,stamp} from '../collect.mjs';
import {age,chain} from '../common-window.mjs';

export const planPin='99d2e8d42d84a9ee77e1c3f8c5ef5f21da468fd61f2b245662622f011cf070ae';
export function selection(){
  const raw=readFileSync(new URL('plan.json',import.meta.url));
  assert.equal(hash(raw),planPin);
  const p=JSON.parse(raw);
  assert(p.chain===chain&&p.attempts===1&&p.slot===p.transitionPeriod*8192&&p.error===15&&
    p.returnSlot===p.slot+64&&p.expiresExclusive===stamp(p.slot)+1800-p.error);
  return p;
}

export function timeAllowed(plan,stage,now){
  assert(['beacon','execution','proof'].includes(stage),'public stage');
  const n=stage==='beacon'?plan.slot:plan.returnSlot;
  assert(plan.marked+30<now&&age(n,now,now,plan.error)&&now<plan.expiresExclusive);
}
