// Separate read process. Example only. Deliberately imports no fixture,
// server, keys, stored HTML, account export or pre-outage picture folder.
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {one,openParts,settings,pin,bytes,encode,privateDir,put,rebuild} from './range-reader.mjs';
import {run as media} from './photo-copies.mjs';
import {render} from './reading.mjs';
import {project} from './reading-model.mjs';

// Public example identifiers only. Never use as personal trust anchors.
const reference='71f012ff73fe61fd046f396420a4555cb123f0b5d060c5bb9bcbbf903825d61f';
const receipts=['3323d6ce83fd5f85f9f077dd8a3ca4a2be6a5e363578317b14cdffe21dfa6ca0',
  'bb5231d2001787425f33943de8baec1f25f6276fd52efc7eb58843e39f54635a'];
export function recoverSample([role,station,out,...extra]){
  process.umask(0o077);
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal)&&
    !extra.length&&['a','b'].includes(role),'example only');
  privateDir(station);privateDir(out);
  need(!readdirSync(out).length,'fresh private directory');
  const file=k=>join(station,k),p=k=>join(station,'pins',k);
  const ordinary=file('ordinary'),opts=settings('14',p('parent'),p('programs'));
  const id=receipts[role==='a'?0:1];
  const round=pin(p('round'));
  need(pin(p('reference'))===reference&&pin(p('receipt'))===id,'example only');
  function full(){
    const result=rebuild(openParts(ordinary),opts,round,reference);
    need(bytes(encode(result.receipt))===id,'wrong original');
    return result;
  }
  const {book,blockTimes}=full();
  const args=['compare','14',p('parent'),p('programs'),p('round'),p('reference'),ordinary,p('receipt')];
  const source=k=>[file(k+'-after'),file(k+'.json'),p(k)];
  const single=media([...args,join(out,'single.json'),...source('first')]);
  const combined=media([...args,join(out,'combined.json'),...source('first'),...source('reserve')]);
  need(single.counts.unavailable===2&&combined.counts.retainedOnReserveOnly===1&&
    combined.counts.unavailable===1&&combined.counts.firstLost===1&&
    combined.counts.refusedNow===(role==='a'?0:1)&&combined.coverage==='PARTIAL',
    'example media results');
  // Rebuild again before each local choice. No selection at a source.
  const read=name=>project(book,full().byName(name),opts.binding);
  const mist=read('mist'),fern=read('fern');
  const early=mist.posts.find(x=>x.sequence===1),later=mist.posts.find(x=>x.sequence===3);
  const like=mist.actions.find(x=>x.kind==='like');
  need(like.post===early.id&&like.recipientAtAction===early.originalWriter&&
    like.recipientNow===later.originalWriter&&early.originalWriter!==later.originalWriter&&
    mist.owner===later.originalWriter&&mist.receipts===21&&
    fern.posts.some(x=>!x.replyTo&&x.reference==='unchecked'),'example roles');
  for(const [name,view] of [['mist',mist],['fern',fern]]){
    const page=render(view,blockTimes);
    const path=join(out,name+'.html');
    put(path,page);need(page.equals(one(path,2<<20)),'example output');
  }
  return {scope:'INVENTED_EXAMPLE_ONLY',blocks:14,receipts:21,role,posts:book.report.posts,
    beforeReserve:single.counts.unavailable,afterReserve:combined.counts.unavailable,
    refusedNow:combined.counts.refusedNow,media:combined.coverage,independentCustody:false,
    verifiedOutage:false,transactionReplay:false,publicFinality:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(recoverSample(process.argv.slice(2))))}
  catch{console.error('INCOMPLETE. Only the pinned invented control is supported. Use new output.');process.exitCode=2}
}
