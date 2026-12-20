// Shared disk identifiers. Only local pins and locally planned paths choose
// records. Neither a cache nor an RPC reply chooses a different destination.
import {createHash} from 'node:crypto';
import {data,need} from './trie.mjs';
import {verifyRoles} from './read.mjs';

const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const proofName=request=>'storage-'+digest(request.params)+'.json';
export function scopeFor(options){
  const {point,end,tip,binding,roles,name,compact}=options;
  need(Number.isSafeInteger(point)&&Number.isSafeInteger(end)&&point>=5&&point<=end&&end<=4096,'height');
  data(tip,32);
  verifyRoles(roles,binding);
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name)&&typeof compact==='boolean','selection');
  // Scope reusable across names, but never across different external pins.
  // File keys derive from the *locally regenerated* request, never a remote URL.
  return Buffer.from(digest(['holdings-refill-v1',point,end,tip,binding])+'\n');
}
