// Work only on the holder's own local files, separately retained hashes and
// new destinations. No copying from another station during a solo recovery.
import {networkInterfaces} from 'node:os';
import {dirname,join} from 'node:path';
import {readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {privateDir,one,pin,put} from './range-reader.mjs';
import {index,limit,plan,repair,size} from './row-index.mjs';

function distinct(other,dir){
  need(typeof other==='string'&&typeof dir==='string'&&other!==dir&&
    !other.startsWith(dir+'/')&&!dir.startsWith(other+'/'),'separate paths');
}
function load(source,dir,required){
  privateDir(dir);
  const present=readdirSync(dir);
  need(present.length>0&&present.every(x=>source.files.includes(x))&&
    (!required||present.length===source.files.length),'ordinary files only');
  return source.files.map((name,i)=>present.includes(name)?one(join(dir,name),size(i)):null);
}

export function run([op,receipt,held,...args]){
  process.umask(0o077);
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal),
    'isolated Linux reader');
  need((op==='keep'&&args.length===2)||(op==='check'&&args.length===4)||
    (op==='restore'&&args.length===5),'explicit operation');
  distinct(receipt,held);
  const source=plan(one(receipt,2048),pin(held));
  if(op==='keep'){
    const [dir,output]=args;
    for(const p of [output,receipt,held])distinct(p,dir);
    privateDir(dirname(output));
    const layout=index(source,load(source,dir,true));
    put(output,layout);
    need(one(output,limit).equals(layout),'index readback');
    return {scope:'PRIVATE_INDEX_ONLY',files:source.files.length,semanticReplay:false,
      selectedNameRequested:false,independentCustody:false,signingEnabled:false};
  }
  const [file,external,first,reserve,out]=args;
  distinct(file,external);distinct(first,reserve);
  for(const p of [receipt,held,file,external]){
    distinct(p,first);distinct(p,reserve);
  }
  const raw=one(file,limit),expected=pin(external);
  const {report,parts}=repair(source,raw,expected,load(source,first,false),load(source,reserve,false));
  if(!report.complete||op==='check')return {...report,written:0};
  for(const path of [file,external,first,reserve,receipt,held])distinct(out,path);
  privateDir(out);
  need(readdirSync(out).length===0,'new, empty private destination');
  for(const [i,name] of source.files.entries())put(join(out,name),parts[i]);
  const result=load(source,out,true);
  need(result.every((b,i)=>b.equals(parts[i]))&&index(source,result).equals(raw),'reopen output');
  return {...report,written:parts.length};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const report=run(process.argv.slice(2));
    console.log(JSON.stringify(report));
    if(report.complete===false)process.exitCode=2;
  }catch{
    console.error('INCOMPLETE. Preserve all inputs. Check the original receipt, inventory, missing rows and private paths.');
    process.exitCode=2;
  }
}
