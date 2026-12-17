// Compare complete views rather than aggregate counts alone.
// Share only for approved test fixtures. A hash links repeat observations.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {recover} from './recover.mjs';
import {transfer} from './verify.mjs';

function canonical(x){
  if(Array.isArray(x))return x.map(canonical);
  if(x!==null&&typeof x==='object'){
    need(Object.getPrototypeOf(x)===Object.prototype,'plain fields');
    return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
  }
  need(x===null||typeof x==='string'||typeof x==='boolean'||Number.isSafeInteger(x),'scalar');
  return x;
}

export function fingerprint(history){
  const views=[];
  for(const [height,v] of history.views){
    const records=Array.from(v.records.values()).sort((a,b)=>a.tokenId<b.tokenId?-1:a.tokenId>b.tokenId?1:0);
    views.push([height,v.head,v.gas,v.receipts,v.reverted,v.walletTokens,
      v.pool.totalCredit,v.pool.totalStaked,v.pool.escrow,v.transfers,records]);
  }
  const body=canonical(['caw/receipt-views/1',history.tip,history.binding,views]);
  const text=JSON.stringify(body).replace(/[\x7f-\uffff]/g,
    c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  return createHash('sha256').update(text,'ascii').digest('hex');
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [tip,binding,...paths]=process.argv.slice(2);
    need(paths.length===3,'three complete files');
    const h=recover(paths.map(p=>input(p)),{end:170,tip,binding,points:[7,13,17,19,20,25,97,98,99,169,170]});
    transfer(h,19,20);
    console.log(fingerprint(h));
  }catch{
    console.error('INCOMPLETE. Check the archive, handoff and independent pins.');
    process.exitCode=2;
  }
}
