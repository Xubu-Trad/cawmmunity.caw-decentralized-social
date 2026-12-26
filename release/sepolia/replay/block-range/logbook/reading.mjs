// Standalone private reading. No external fonts, storage, RPC, service
// worker, URL lookups, wallet provider, embedded raw transaction or key.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {rebuild,openParts,one,settings,put,pin,encode} from './range-reader.mjs';
import {associated} from './associated-reader.mjs';
import {journalJPEG,maxBytes} from '../../../../../integration/local-console/registration/post-media.mjs';
import {paint} from './reading-client.mjs';
import {project} from './reading-model.mjs';

const digest=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
// The receipt, the two stations' agreed bytes and the selector are unchanged.
// Presentation receives only the times of visible blocks, after verification.
export function dated(view,clock){
  if(clock===undefined)return view;
  need(Array.isArray(clock)&&clock.length===view.blocks&&clock.length>0&&clock.length<=4096,
    'one verified header time per block');
  let prior=0n;
  for(const x of clock){
    need(typeof x==='string'&&/^[1-9][0-9]{0,19}$/.test(x)&&BigInt(x)>prior&&
      BigInt(x)<(1n<<64n),'header time order');
    prior=BigInt(x);
  }
  const visible=new Set([view.blocks]);
  for(const row of [...view.posts,...view.changes,...view.actions,...(view.checkpoints??[])]){
    need(Number.isSafeInteger(row.height)&&row.height>=1&&row.height<=view.blocks,'block outside view');
    visible.add(row.height);
  }
  return {...view,blockTimes:[...visible].sort((a,b)=>a-b).map(n=>[n,clock[n-1]])};
}

// Supply the same reference Keccak used by selected() without an RPC,
// dependency download, additional name digest or a copy of the spelling.
// Pin the reviewed checkout source. No archive path is consulted for code.
function browserLibrary(){
  const raw=readFileSync(new URL('../../../../../reference/keccak256.mjs',import.meta.url),'utf8')
    .replaceAll('\r\n','\n');
  need(createHash('sha256').update(raw).digest('hex')===
    '6ed8268eb811eddb3345ebb47e824346c00585d6bed2ec3767e1783d31615edf','review the local name reader');
  const body=raw.slice(raw.indexOf('const MASK =')).replace('export function keccak256Hex','function keccak256Hex');
  return '(()=>{const Buffer=('+nameBytes.toString()+')();\n'+body+'\nreturn keccak256Hex})()';
}
// Only the byte operations used by the pinned reference. Hex input is
// validated there. Only lowercase ASCII names pass the local control.
function nameBytes(){
  const hex=n=>n.toString(16).padStart(2,'0');
  class Bytes extends Uint8Array{
    static alloc(n){return new Bytes(n)}
    static from(value,encoding){
      if(encoding!=='hex')throw Error();
      const out=new Bytes(value.length/2);
      for(let i=0;i<out.length;i++)out[i]=parseInt(value.slice(2*i,2*i+2),16);
      return out;
    }
    copy(target){target.set(this)}
    toString(encoding){
      if(encoding!=='hex')throw Error();
      return Array.from(this,hex).join('');
    }
  }
  return Bytes;
}

export function render(view,clock){
  view=dated(view,clock);
  const past=view.schema==='caw/past-reading/1';
  need(past?view.scope==='PAST_ONLY_INCOMPLETE':view.schema==='caw/private-reading/1','private page type');
  const joint=view.jointRecovery===true;
  need(!joint||(!past&&!view.reopenedComparison&&!view.linked),'different evidence classes');
  const label=past?'Incomplete history':joint?'Joint reconstruction':'Recovered Journal';
  const script='const maxBytes='+maxBytes+';('+paint.toString()+')('+journalJPEG.toString()+','+browserLibrary()+');';
  const css=readFileSync(new URL('./reading.css',import.meta.url),'utf8');
  need(!/<\/script/i.test(script)&&!/<\/style/i.test(css),'reviewed static code');
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; "+
    "connect-src 'none'; img-src blob:; script-src "+digest(script)+"; style-src "+digest(css);
  const content=encode(view);
  need(content.length<=1<<20,'private file bound');
  return Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${label} · Community.CAW</title><style>${css}</style></head>
<body><div class="shell">
<div class="top"><div class="brand">
<svg viewBox="0 0 100 100" aria-hidden="true" fill="currentColor">
<circle cx="50" cy="50" r="47" stroke="currentColor" fill="none" stroke-width="3.5"/>
<g id="bird"><path d="M45 17Q50 16 55 17L53 26Q56 30 61 29L77 27 68 40 61 40Q56 41 53 38L50 46 47 38Q44 41 39 40L32 40 23 27 39 29Q44 30 47 26Z"/></g>
<use href="#bird" transform="rotate(120 50 50)"/><use href="#bird" transform="rotate(240 50 50)"/></svg>
cawmmunity.caw</div><button id="locale" type="button">日本語</button></div>
<div class="title"><span id="scope" class="over"></span>
<h1 id="heading" tabindex="-1">${label}</h1><p id="limit" class="muted"></p></div>
<noscript>Open offline with scripts enabled to read the private copy.</noscript>
<p class="gap" id="gap" role="note"${past||joint?'':' hidden'}>${joint?'Two damaged copies were needed. / 2つの資料を組み合わせて復元しました。':past?'Earlier posts only. Current holder and balance unknown. / 過去の投稿のみ。現在の保有者と残高は不明です。':''}</p>
<main><aside id="record"></aside><section>
<div class="bar"><nav id="tools"></nav><span id="found" role="status"></span></div>
<input type="search" id="find" maxlength="512" autocomplete="off" spellcheck="false" autocapitalize="none">
<div id="coverage" hidden></div><div id="pictures" hidden></div><div id="list"></div></section></main></div>
<template id="view">${content.toString('base64')}</template>
<script>${script}</script></body></html>`);
}

export function page([mode,n,parent,roles,round,outside,folder,receipt,out,...rest]){
  need(['linked-page','page'].includes(mode)&&out&&!rest.length&&
    Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated page');
  const opts=settings(n,parent,roles);
  const args=[openParts(folder),opts,pin(round),pin(outside)];
  const archive=mode==='linked-page'?associated(...args,one('/bodies.rlp',8<<20),'/inspect'):rebuild(...args);
  need(one(receipt,1024).equals(encode(archive.receipt)),'different private seal');
  const selected=archive.byName(selection());
  const view=project(archive.book,selected,opts.binding);
  put(out,render(view,archive.blockTimes));
  return archive.report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(page(process.argv.slice(2)))}
  catch{console.error('INCOMPLETE. Check the archive, independent pins, receipt and private request.');process.exitCode=2}
}
