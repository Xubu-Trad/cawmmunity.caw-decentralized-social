// Optional public-post pictures only. Work across the whole checked book.
// This module takes neither a username nor a URL. Image failure cannot
// change any ledger decision or turn an old receipt into a current one.
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {decodePhoto,journalJPEG,maxBytes} from '../../../../../integration/local-console/registration/post-media.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {rebuild,settings,openParts,bytes,encode,one,pin,privateDir,put} from './range-reader.mjs';

const names=['first','reserve'];
const states=['absent','refused','matches'];
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const wire='caw/local-photo-copy/1';
const limit=48<<10;

// No directory listing or scan of unreferenced material, including any
// private messages. One entry per digest even if many posts share it.
export function references(book){
  need(book.report.completeReceiptHistoryCompared===true&&book.report.terminalValuesCompared===true,
    'complete history first');
  const rows=new Map();
  let total=0;
  for(const account of book.accounts){
    for(const p of account.posts??[]){
      need(++total<=256&&typeof p.Body==='string','bounded posts');
      const {hash:h}=decodePhoto(p.Body);
      if(h!==undefined){
        need(hash(h),'digest');
        rows.set(h,1+(rows.get(h)??0));
      }
    }
  }
  need(total===book.report.posts,'missing post');
  return [...rows.keys()].sort().map(h=>[h,rows.get(h)]);
}

// A digest match plus the bounded JPEG envelope is not a decoder result.
// Fail the check on ambiguous filesystem access. A present bad JPEG is
// kept distinct from an absent JPEG and never copied or executed.
export function inspect(dir,h){
  need(hash(h),'digest');
  const file=join(dir,h+'.jpg');
  const s=lstatSync(file,{throwIfNoEntry:false});
  if(!s)return 'absent';
  need(s.isFile()&&s.nlink===1&&s.uid===process.getuid()&&(s.mode&0o077)===0,'unsafe media entry');
  if(!s.size||s.size>maxBytes)return 'refused';
  const b=one(file,maxBytes);
  return bytes(b)===h&&journalJPEG(b)?'matches':'refused';
}

export function record(held,role,entries){
  need(hash(held)&&names.includes(role)&&Array.isArray(entries)&&entries.length<=256,'photo copy');
  let n=0,prev='';
  for(const row of entries){
    need(Array.isArray(row)&&row.length===3&&hash(row[0])&&row[0]>prev&&
      Number.isSafeInteger(row[1])&&row[1]>0&&(n+=row[1])<=256&&states.includes(row[2]),'photo entry');
    prev=row[0];
  }
  return {schema:wire,receiptSHA256:held,role,entries};
}

function scan(held,role,dir,refs){
  privateDir(dir);
  return record(held,role,refs.map(([h,n])=>[h,n,inspect(dir,h)]));
}

export function readCopy(raw,kept,now){
  need(hash(kept)&&bytes(raw)===kept&&raw.length<=limit,'photo copy pin');
  const past=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),limit);
  const expected=record(now.receiptSHA256,now.role,past?.entries);
  need(encode(expected).equals(raw)&&expected.entries.length===now.entries.length&&
    expected.entries.every(([h,n],i)=>now.entries[i][0]===h&&now.entries[i][1]===n),
    'different archive, copy or posts');
  return expected;
}

export function compare(first,reserve){
  const {past,now}=first;
  const held=now.receiptSHA256;
  for(const [i,pair] of [first,reserve].entries()){
    if(i===1&&pair===undefined)continue;
    for(const rec of [pair.past,pair.now]){
      need(encode(record(held,names[i],rec.entries)).equals(encode(rec))&&
        rec.entries.length===now.entries.length&&
        rec.entries.every(([h,n],j)=>now.entries[j][0]===h&&now.entries[j][1]===n),'different photo copy');
    }
  }
  const counts={references:0,distinct:now.entries.length,firstLost:0,reserveLost:0,
    retainedOnFirst:0,retainedOnReserveOnly:0,seenOnlyAfter:0,unavailable:0,
    refusedNow:0,missingReferences:0};
  const rows=now.entries.map(([h,n,state],j)=>{
    const old=past.entries[j][2],alt=reserve?.now.entries[j][2]??null,prior=reserve?.past.entries[j][2]??null;
    const a=state==='matches',b=alt==='matches';
    const source=a&&old==='matches'?'retainedOnFirst':b&&prior==='matches'?'retainedOnReserveOnly':
      a||b?'seenOnlyAfter':'unavailable';
    counts.references+=n;
    counts[source]++;
    if(old==='matches'&&!a)counts.firstLost++;
    if(prior==='matches'&&!b)counts.reserveLost++;
    if(state==='refused'||alt==='refused')counts.refusedNow++;
    if(source==='unavailable')counts.missingReferences+=n;
    return [h,n,old,state,prior,alt,source];
  });
  const coverage=!counts.distinct?'NO_REFERENCES':counts.unavailable?'PARTIAL':
    counts.seenOnlyAfter?'LATE_BYTES':'ALL_REFERENCES_RECHECKED';
  return {schema:'caw/local-photo-comparison/1',receiptSHA256:held,coverage,counts,rows};
}

export function run(args){
  process.umask(0o077);
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal),'offline guest');
  const [op,n,parent,roles,round,reference,folder,kept,...rest]=args;
  need(op==='keep'?rest.length===3:op==='compare'&&[4,7].includes(rest.length),'photo inputs');
  const expected=pin(kept);
  const restored=rebuild(openParts(folder),settings(n,parent,roles),pin(round),pin(reference));
  need(bytes(encode(restored.receipt))===expected,'original receipt required');
  const refs=references(restored.book);
  const scope={scope:'PRIVATE_PHOTO_CHECK_ONLY',selectedNameRequested:false,ledgerChanged:false,
    decoded:false,independentCustody:false,builderOutageProved:false,publicFinality:false,
    eligibleForWitness:false,signingEnabled:false};
  const save=(path,data)=>{
    const raw=encode(data);
    need(raw.length<=limit,'local bound');
    put(path,raw);
    need(one(path,limit).equals(raw),'private write');
  };
  if(op==='keep'){
    const [role,dir,out]=rest;
    need(names.includes(role),'copy role');
    const stored=scan(expected,role,dir,refs);
    save(out,stored);
    return {...scope,role,distinct:refs.length,matches:stored.entries.filter(r=>r[2]==='matches').length,
      refused:stored.entries.filter(r=>r[2]==='refused').length};
  }
  const [out,dir,prior,key,alt,file,second]=rest;
  const read=(role,source,saved,pinFile)=>{
    const now=scan(expected,role,source,refs);
    return {past:readCopy(one(saved,limit),pin(pinFile),now),now};
  };
  if(alt!==undefined)need(dir!==alt&&prior!==file&&key!==second,'distinct copy paths');
  const result=compare(read('first',dir,prior,key),
    alt===undefined?undefined:read('reserve',alt,file,second));
  save(out,result);
  return {...scope,copies:alt===undefined?1:2,coverage:result.coverage,counts:result.counts};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(run(process.argv.slice(2)))}
  catch{
    console.error('INCOMPLETE. Check isolation, ledger, independent pins, copies and private paths.');
    process.exitCode=2;
  }
}
