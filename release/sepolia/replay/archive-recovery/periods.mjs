// Restore the missing historical bootstrap or any of the 34 known batches.
// The operator selects this historical anchor explicitly. No current head,
// weak subjectivity, or freshness claim is inferred from matching bytes.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {snapshot} from '../independent/acquire.mjs';
import {anchor} from '../onboard/history.mjs';
import {limits,sha} from './references.mjs';
import {directory,persist} from './rebuild.mjs';

const service='https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/';
const manifest=fileURLToPath(new URL('../checkpoint-cases/periods.sha256',import.meta.url));
const digest='9fa0cae359f3f066b277e2db4e0d7fb14799049a9458a4272eb1eb7745f9be05';

export function list(selected){
  assert.equal(selected,anchor,'different historical root');
  const bytes=snapshot(manifest,8192);
  assert.equal(sha(bytes),digest);
  const table=new Map(bytes.toString().trimEnd().split('\n').map(line=>{
    const [,hash,name]=/^([0-9a-f]{64})  ((?:base|[0-9]{4})\.json)$/.exec(line);
    return [name,hash];
  }));
  const entries=[];
  function add(file,uri) {
    assert(table.has(file));
    entries.push({file,uri,expected:table.get(file)});
  }
  add('base.json','bootstrap/'+selected);
  for(let p=1102;p<1440;p+=10)
    add(p+'.json','updates?start_period='+p+'&count='+Math.min(10,1440-p));
  assert.equal(table.size,entries.length);
  return entries;
}
async function get(item,record){
  const res=await fetch(service+item.uri,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(30000),headers:{accept:'application/json'}});
  record.http=res.status;
  if(res.status!==200){
    const retry=res.headers.get('retry-after');
    if(retry && /^[0-9]{1,9}$/.test(retry))record.retryAfterSeconds=Number(retry);
    await res.body?.cancel();
    throw Error('refused');
  }
  let n=0;
  const parts=[];
  for await(const b of res.body){
    n+=b.length;
    assert(n<=1048576);
    parts.push(b);
  }
  return Buffer.concat(parts);
}
export async function recoverPeriods(selected,dest,paths,online=false,read=get,progress=()=>{}){
  const wanted=list(selected);
  const result={status:'INCOMPLETE',historicalRoot:selected,rootSource:'operator-selected historical control',
    networkAllowed:online,attempts:[],completed:0,...limits};
  dest=resolve(dest);
  directory(dest,true);
  assert(paths.length<=4);
  const sources=[dest,...paths.map(v=>resolve(v))];
  assert.equal(new Set(sources).size,sources.length);
  let contacted=0;
  for(const item of wanted){
    const {file,expected}=item;
    let ready=false;
    for(const [i,source] of sources.entries()){
      const path=join(source,file);
      const a={file,source:i===0?'retained':'copy-'+i};
      result.attempts.push(a);
      if(!existsSync(path)){a.status='MISSING';continue;}
      try{
        directory(source);
        const raw=snapshot(path);
        a.sha256=sha(raw);
        // collect.mjs writes one LF. Accept only the exact locked bytes,
        // optionally followed by that single LF in a separate input copy.
        const drop=i!==0 && a.sha256!==expected && raw.at(-1)===10;
        const checked=drop?raw.subarray(0,-1):raw;
        assert.equal(sha(checked),expected);
        if(drop) a.removedTrailingLF=true;
        if(i!==0)persist(join(dest,file),checked);
        a.status='MATCH';
        a.storedSha256=expected;
        ready=true;
        break;
      }catch{
        a.status='REJECTED';
        if(i===0) {result.firstUnavailable=file;return result;}
      }
    }
    if(!ready && online){
      const a={file,source:service+item.uri,status:'INCOMPLETE'};
      result.attempts.push(a);
      try {
        if(contacted)await wait(Math.max(0,contacted+4800-Date.now()));
        const bytes=await read(item,a);
        contacted=Date.now();
        a.sha256=sha(bytes);
        assert.equal(a.sha256,expected);
        persist(join(dest,file),bytes);
        a.status='MATCH';
        ready=true;
      }catch{
        // No automatic retry or switch of operator after a refusal.
        result.firstUnavailable=file;
        return result;
      }
    }
    if(!ready){result.firstUnavailable=file;return result;}
    assert.equal(sha(snapshot(join(dest,file))),expected);
    progress(file,++result.completed);
  }
  result.status='LOCKED_HISTORY_INPUTS_ONLY';
  return result;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,selected,dest,...paths]=process.argv.slice(2);
  assert(['--files','--online'].includes(mode) && dest);
  const result=await recoverPeriods(selected,dest,paths,mode==='--online',get,
    (file,n)=>console.error(n,file));
  console.log(JSON.stringify(result,null,2));
  if(result.status!=='LOCKED_HISTORY_INPUTS_ONLY')process.exitCode=2;
}
