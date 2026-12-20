// Optional read-only recovery of the two public pilot views. No endpoint,
// account, height, trust setting or command is accepted from a data file.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {publicReader} from '../../pilot/funding.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {persist} from '../archive-recovery/rebuild.mjs';
import {client,sources} from './acquire-accounts.mjs';
import {anchors,historyPath} from './continued-accounts.mjs';
import {request,withLineage} from './continued-receipts.mjs';
import {reading} from './continue.mjs';
import {place,missing,compareViews} from './shuffled-pilot.mjs';

const sec=()=>Math.floor(Date.now()/1000);
const pack=x=>Buffer.from(JSON.stringify(x)+'\n');
const sha=b=>createHash('sha256').update(b).digest('hex');
const services=['publicnode','tenderly',...sources];
const directory=path=>{
  const s=lstatSync(path);
  assert(s.isDirectory()&&s.uid===process.getuid()&&!(s.mode&0o077),'private inputs only');
};
const read=(input,name,file)=>{
  const path=join(input,name);
  directory(path);
  return decode(snapshot(join(path,file),2<<20));
};
const targetFree=p=>!lstatSync(p,{throwIfNoEntry:false});

export function parseFill([mode,provider,other,out,...args]){
  const resume=mode==='--resume-online';
  const cold=mode==='--start-online'||resume;
  const saved=resume?out:null;
  if(resume)out=args.shift();
  assert((cold||mode==='--repair-online')&&services.includes(provider));
  if(cold)assert(services.includes(other)&&provider!==other,'two fixed services required');
  const {action,dirs}=request(args);
  assert(action==='--join'&&args[4]==='verify','previously held historical receipts only');
  const paths=[...dirs,out,...(cold?[]:[other]),...(resume?[saved]:[])];
  assert(paths.every(p=>p&&typeof p==='string')&&
    new Set(paths.map(p=>resolve(p))).size===paths.length,'separate evidence folders');
  return {cold,provider,other,out:resolve(out),saved,args};
}

// An untrusted response can only reduce an outstanding need after it
// verifies at the exact requested root for the exact requested address.
// Recompute targets after every answer, including an absent pilot row.
export async function refill(initial,old,pin,ask,retain=()=>{}){
  assert(Array.isArray(initial)&&initial.length<=8&&old.height<pin.height);
  const rows=initial.slice(),fetched=[];
  let todo=missing(rows,old,pin);
  for(const [i,item] of rows.entries())retain(item,i);
  if(todo.length)assert.equal(await ask('eth_chainId',[]),'0xaa36a7');
  while(todo.length){
    assert(rows.length<8,'request budget');
    const {height,role,target,hash}=todo[0];
    const item=await ask('eth_getProof',[target,[],{blockHash:hash,requireCanonical:true}]);
    assert(item?.address===target,'unexpected account');
    rows.push(item);
    todo=missing(rows,old,pin);
    assert(!todo.some(v=>v.height===height&&v.target===target),'proof at wrong point');
    retain(item,rows.length-1);
    fetched.push({height,role});
  }
  assert(rows.length===8&&place(rows,old,pin).every(v=>v.accounts?.length===4));
  return {rows,fetched};
}

function reader(service){
  if(sources.includes(service))return client(service);
  const call=publicReader(service);
  return async(method,params)=>{
    assert(['eth_chainId','eth_getProof','eth_getBlockByHash'].includes(method));
    await delay(950);
    return call(method,params);
  };
}

// Persist only untrusted proof candidates. Do not read progress, labels,
// roots, URLs or selected results. Ignore interrupted scratch names. Use
// a fixed number of regular-file lookups rather than listing a directory.
export function priorRows(input){
  directory(input);
  const dir=join(input,'candidates');
  directory(dir);
  const rows=[];
  let n=0;
  for(let i=0;i<8;i++){
    const file=join(dir,i+'.json');
    if(targetFree(file))continue;
    const bytes=snapshot(file,2<<20);
    n+=bytes.length;
    assert(n<=2<<20,'proof candidate limit');
    rows.push(decode(bytes));
  }
  assert(rows.length>0,'no saved rows');
  return rows;
}

export function writer(out){
  const path=join(resolve(out),'candidates');
  mkdirSync(out,{mode:0o700});
  mkdirSync(path,{mode:0o700});
  let n=0;
  return (row,i)=>{
    const bytes=pack(row);
    n+=bytes.length;
    assert(Number.isInteger(i)&&i>=0&&i<8&&n<=2<<20,'candidate budget');
    persist(join(path,i+'.json'),bytes);
  };
}

export async function run(argv){
  const {cold,provider,other,out,args,saved}=parseFill(argv);
  assert(targetFree(out),'new destination required');
  if(!cold)directory(other);
  const original=saved?priorRows(saved):cold?[]:read(other,'proofs','unordered.json');
  assert(Array.isArray(original)&&(saved?original.length<=8:original.length<8));
  let route=cold?null:read(other,'path','path.json');
  const {lineage,report}=await withLineage(args);
  const {old,pin,start}=anchors(lineage,report,sec());
  const {rows,fetched}=await refill(original,old,pin,reader(provider),writer(out));
  const prepared=place(rows,old,pin);
  if(cold){
    const {headers,history}=decode(await historyPath(start,reader(other),prepared[0].accounts));
    route={headers,history};
  }
  const views=await compareViews(start,old,pin,prepared,route);
  reading(lineage,sec());
  const proof=pack(rows),path=pack(route);
  assert(proof.length<=2<<20&&path.length<=2<<20);
  // No published view from a half-filled directory. Never edit the source.
  mkdirSync(join(out,'path'),{mode:0o700});
  mkdirSync(join(out,'proofs'),{mode:0o700});
  persist(join(out,'path/path.json'),path);
  persist(join(out,'proofs/unordered.json'),proof);
  return {schema:'caw/sepolia/pilot-refill/1',network:11155111,scope:lineage.scope,
    checkpoints:lineage.checkpoints,checkpoint:start.fingerprint,receipts:report.receipt.transactionCount,
    accountService:fetched.length?provider:null,historyService:cold?other:null,retained:original.length,
    accountQueries:fetched.length,fetched,proofFile:sha(proof),historyFile:sha(path),
    views,accountReadersAgree:true,initialTrustEstablished:false,sourceIndependenceProved:false,
    independentCustody:false,currentBalanceProven:false,fundedUsernameRecovered:false,
    signingEnabled:false,publicTransactions:false,executionReplayed:false,spendingApprovedWei:'0'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the anchored history, account availability and output directory.');
    process.exitCode=1;
  });
}
