// A disconnected holder may have ordinary responses on removable media
// instead of a running node. No URL, archive command, credentials or name.
import {lstatSync,readdirSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {file} from './private-files.mjs';
import {collect} from './acquire.mjs';
import {allTrialViews,unpack} from './recover.mjs';
import {main as match} from './custody-reference.mjs';
import {directory,fromDisk,rolesFrom} from './custody-intake.mjs';
import {nextPaths} from './custody-paths.mjs';

const hex=n=>'0x'+n.toString(16);
const decode=bytes=>new TextDecoder('utf8',{fatal:true}).decode(bytes);
function result(line){
  const row=parseBoundedJson(line,1024*1024);
  if(row===null||typeof row!=='object'||Array.isArray(row))return row;
  if(!Object.hasOwn(row,'jsonrpc')&&!Object.hasOwn(row,'result'))return row;
  need(row.jsonrpc==='2.0'&&Object.hasOwn(row,'result')&&
    Object.keys(row).every(k=>['jsonrpc','result','id'].includes(k)),'response');
  return row.result;
}
function rows(bytes,max){
  const values=[];
  for(const line of decode(bytes).split(/\r?\n/)){
    if(!line)continue;
    need(values.length<max,'row budget');
    values.push(result(line));
  }
  need(values.length,'empty input');
  return values;
}

export function sealedSource(root,points){
  directory(root);
  const allowed=['chain-id.json','blocks.ndjson','receipts.ndjson','proofs.ndjson',
    ...points.map(n=>'slots-'+n+'.ndjson')];
  const names=readdirSync(root).sort();
  need(names.length<=allowed.length&&names.every(name=>allowed.includes(name)),'unexpected file');
  const seen=new Map();
  function take(name){
    const path=join(root,name);
    need(names.includes(name)&&lstatSync(path).nlink===1,'one private copy');
    const buf=file(path);
    need(!seen.has(name)||seen.get(name).equals(buf),'bytes changed');
    seen.set(name,buf);
    return buf;
  }
  return {take,slot(n){
    const key='slots-'+n+'.ndjson';
    if(!names.includes(key))return [];
    const buf=take(key);
    need(buf.length<=2*1024*1024,'proof bytes');
    return rows(buf,32);
  },again(){
    directory(root);
    need(seen.size===names.length&&JSON.stringify(names)===JSON.stringify(readdirSync(root).sort()),
      'directory changed');
    for(const [name,b] of seen)need(b.equals(take(name)),'bytes changed');
  }};
}

// Use exactly one candidate per required answer. Normal collection still
// rebuilds every header, receipt root and program path from these data.
export function source(store,end){
  const [chain]=rows(store.take('chain-id.json'),1);
  need(chain==='0xaa36a7','wrong exercise network');
  const base=['blocks.ndjson','receipts.ndjson','proofs.ndjson'].map(store.take);
  const [{blocks},{batches},{proofs}]=base.map(b=>unpack([b],end));
  need(blocks.size===end&&proofs.length===4&&new Set(proofs.map(p=>p.address)).size===4&&
    [...blocks.values(),...batches.values()].every(list=>list.length===1),'duplicate or missing');
  // A bare [] has no authenticated height. Allow all results or only
  // nonempty results. Only the header can excuse an absent receipt set.
  const receipts=rows(base[1],end);
  need(receipts.every(Array.isArray)&&(receipts.length===end||receipts.length===batches.size)&&
    receipts.filter(r=>r.length).length===batches.size,'unexpected records');
  const used=new Set();
  const reader=async(method,params)=>{
    const [n,slots,point]=params;
    if(method==='eth_chainId'&&!params.length)return chain;
    if(method==='eth_getBlockByNumber'&&slots===false)return blocks.get(Number(n))?.[0];
    if(method==='eth_getBlockReceipts'&&params.length===1){
      used.add(Number(n));
      return batches.get(Number(n))?.[0];
    }
    need(method==='eth_getProof'&&point===hex(end)&&Array.isArray(slots)&&!slots.length,'read');
    return proofs.find(x=>x.address===n);
  };
  return {reader,complete:()=>need(used.size===batches.size,'unused receipts')};
}

export async function main(args){
  const [action,kind,mode,round,fp,programs,inbox,out]=args;
  const plan=action==='questions',example=kind==='example-paths';
  need(process.platform==='linux'&&(plan?args.length===7:
    args.length===8&&['start','resume'].includes(action)),'action');
  need((example||kind==='trial-paths'||kind==='trial-legacy-zero')&&
    ['records','held'].includes(mode),'policy');
  need(resolve(inbox)===inbox&&resolve(programs)===programs&&
    !programs.startsWith(inbox+sep)&&(!out||resolve(out)===out&&out!==inbox&&
    !inbox.startsWith(out+sep)&&!out.startsWith(inbox+sep)&&!programs.startsWith(out+sep)),
    'separate paths');
  const points=example?[11,12]:[97,170];
  const policy=kind==='trial-legacy-zero'?'legacy-zero':'paths';
  const store=sealedSource(inbox,points);
  const reference=['blocks.ndjson','proofs.ndjson'].map(k=>join(inbox,k));
  store.take('blocks.ndjson');
  store.take('proofs.ndjson');
  // The caller supplies the round, program order and outside fingerprint.
  // There is deliberately no "trust this inbox" mode.
  const {tip,binding,end}=await match(['match',example?'example':'trial',round,programs,fp,
    'records',...reference]);
  const roles=rolesFrom(programs),options={end,tip,binding,roles};
  const {reader,complete}=source(store,end);
  const {files}=await collect([reader],options);
  complete();
  const history=allTrialViews(files,options);
  const packets=new Map(),pending=[];
  let id=0;
  for(const point of points){
    const step=nextPaths(history,point,policy,store.slot(point));
    if(step.complete)packets.set(point,step.packet);
    else pending.push({height:point,round:step.stage,requests:step.missing.map(r=>({...r,id:++id}))});
  }
  store.again();
  if(plan)return {scope:'PRIVATE_STORAGE_QUESTIONS_ONLY',privateOutput:true,
    next:pending,readyToImport:pending.length===0,independentCustody:false,
    networkRequests:0,selectedNameSent:false,signingEnabled:false};
  need(!pending.length,'unanswered storage questions');
  const report=await fromDisk([action,kind,mode,round,fp,programs,out],{reference,reader,packets});
  return {...report,networkRequests:0};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check separate reference, response files, outstanding proofs and private destination.');
    process.exitCode=2;
  });
}
