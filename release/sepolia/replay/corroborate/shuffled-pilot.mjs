// Recover two Sepolia pilot views from one historical path and eight
// ordinary, unordered eth_getProof responses. No source or height labels.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {address} from '../../pilot/roots.mjs';
import {projection} from '../../pilot/plan.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {later} from './acquire-accounts.mjs';
import {comparePath,continuedPath} from './projected.mjs';
import {anchors} from './continued-accounts.mjs';
import {withLineage,request} from './continued-receipts.mjs';
import {reading} from './continue.mjs';

const now=()=>Math.floor(Date.now()/1000);
const bytes=x=>Buffer.from(JSON.stringify(x)+'\n');
const hash=x=>createHash('sha256').update(x).digest('hex');
const get=path=>snapshot(path,2<<20);
const save=(path,data)=>writeFileSync(path,data,{flag:'wx',mode:0o600,flush:true});
const privateInput=dir=>{
  const s=lstatSync(dir);
  assert(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'private folder');
};
function different(paths){
  assert(paths.every(x=>typeof x==='string'&&x)&&
    new Set(paths.map(d=>resolve(d))).size===paths.length,'distinct input folders');
}

// Convenience copy only. A survivor can also assemble the same two data
// types directly without full provider directories or the original command.
export function divide([current,prior,point,paths,proofs,...extra]){
  assert(!extra.length&&/^\d{8}$/.test(point)&&+point>later&&+point<=later+4*8191);
  different([current,prior,paths,proofs]);
  const a=decode(get(join(current,'publicnode-'+later+'.json')));
  const b=decode(get(join(prior,'thirdweb-'+later+'.json')));
  const c=decode(get(join(current,'tenderly-'+point+'.json')));
  const {headers,history}=a;
  assert(a.height===later&&b.height===later&&c.height===+point&&
    Array.isArray(headers)&&Array.isArray(history)&&b.accounts.length===4&&c.accounts.length===4);
  const shuffled=[b.accounts[2],c.accounts[0],b.accounts[3],c.accounts[1],
    c.accounts[2],b.accounts[1],b.accounts[0],c.accounts[3]];
  mkdirSync(paths,{mode:0o700});
  mkdirSync(proofs,{mode:0o700});
  save(join(paths,'path.json'),bytes({headers,history}));
  save(join(proofs,'unordered.json'),bytes(shuffled));
  return {copied:true,verified:false};
}

// The two roots have already been checked independently. Reject ambiguous,
// duplicate, unused and malformed rows rather than choosing by file order.
function inventory(rows,old,pin){
  assert(Array.isArray(rows)&&rows.length<=8&&old.stateRoot!==pin.stateRoot);
  const views=[old,pin],received=[new Map(),new Map()];
  for(const item of rows){
    const who=item?.address;
    assert(typeof who==='string'&&/^0x[0-9a-f]{40}$/.test(who),'invalid address');
    const matches=[];
    for(const [i,{stateRoot}] of views.entries()){
      try{
        const facts=inspectEthereumStateProof(item,{stateRoot,address:who,storageKeys:[]});
        matches.push({i,facts});
      }catch{/* not usable under this root */}
    }
    assert(matches.length===1,'unknown or ambiguous account path');
    const [{i,facts}]=matches;
    assert(!received[i].has(who),'repeated path');
    received[i].set(who,{facts,item});
  }
  return received.map((set,i)=>{
    assert(set.size<=4,'too many paths for one point');
    const payer=set.get(address);
    const height=views[i].height;
    if(!payer)return {height,need:['pilot'],projectionsKnown:false,targets:[address]};
    const nonce=BigInt(payer.facts.nonce);
    assert(payer.facts.accountExists&&nonce<=4294967292n,'projection bounds');
    const entries=[['pilot',address],...Object.entries(projection(Number(nonce)))];
    const keys=entries.map(([,v])=>v.toLowerCase());
    assert(keys.length===4&&new Set(keys).size===4&&
      [...set.keys()].every(k=>keys.includes(k)),'unrequested account');
    const need=entries.filter((_,i)=>!set.has(keys[i])).map(([role])=>role);
    return {height,need,projectionsKnown:true,targets:keys.filter(k=>!set.has(k)),
      ...(need.length?{}:{accounts:keys.map(k=>set.get(k).item)})};
  });
}

export function place(rows,old,pin){
  return inventory(rows,old,pin).map(({targets,...entry})=>entry);
}

// Only the reviewed public pilot and projections of its proven nonce.
// If the pilot is absent its projections must wait for a second pass.
export function missing(rows,old,pin){
  return inventory(rows,old,pin).flatMap(({height,need,targets},i)=>
    targets.map((target,j)=>({height,role:need[j],target,hash:[old,pin][i].hash})));
}

export function splitRequest([mode,paths,proofs,...args]){
  assert(['--needs','--read'].includes(mode)&&args[0]==='--join','offline split inputs only');
  const {dirs}=request(args);
  different([paths,proofs,...dirs]);
  return {mode,paths,proofs,args};
}

export async function compareViews(start,old,pin,prepared,route){
  assert.deepEqual(Object.keys(route).sort(),['headers','history']);
  assert(Array.isArray(route.headers)&&route.headers.length>=2&&route.headers.length<=5&&
    route.history.length===route.headers.length-1);
  const views=[];
  for(const [i,item] of [old,pin].entries()){
    const record={schema:'caw/sepolia/by-height/1',checkpoint:start.fingerprint,network:11155111,
      height:item.height,headers:i?[route.headers[0]]:route.headers,history:i?[]:route.history,
      accounts:prepared[i].accounts};
    const result=await comparePath(start,item.height,record,continuedPath);
    assert(result.hash===item.hash&&result.stateRoot===item.stateRoot,'wrong authenticated point');
    views.push(result);
  }
  return views;
}

export async function recoverSplit(argv){
  if(argv[0]==='--divide')return divide(argv.slice(1));
  const {mode,paths,proofs,args}=splitRequest(argv);
  privateInput(paths);privateInput(proofs);
  const raw=get(join(proofs,'unordered.json'));
  const rows=decode(raw);
  assert(Array.isArray(rows)&&rows.length<=8);
  const {report,lineage}=await withLineage(args);
  const {old,pin,start}=anchors(lineage,report,now());
  const prepared=place(rows,old,pin);
  const common={network:11155111,scope:lineage.scope,checkpoint:start.fingerprint,
    checkpoints:lineage.checkpoints,prior:lineage.seventh,proofFile:hash(raw),responses:rows.length,
    sourceIndependenceProved:false,independentCustody:false,initialTrustEstablished:false,
    executionReplayed:false,currentBalanceProven:false,fundedUsernameRecovered:false,
    signingEnabled:false,spendingApprovedWei:'0',publicTransactions:false};
  reading(lineage,now());
  if(mode==='--needs'){
    return {schema:'caw/sepolia/pilot-needs/1',...common,historyPathChecked:false,
      completeViewReturned:false,requests:prepared.map(({height,need,projectionsKnown})=>
        ({height,need,projectionsKnown}))};
  }
  assert(prepared.every(v=>v.accounts?.length===4),'more proofs needed');
  const data=get(join(paths,'path.json'));
  const route=decode(data);
  const views=await compareViews(start,old,pin,prepared,route);
  reading(lineage,now());
  return {schema:'caw/sepolia/pilot-from-pieces/1',...common,
    receipts:report.receipt.transactionCount,receiptRoot:report.receipt.receiptRoot,
    transactionsRoot:report.receipt.transactionRoot,historyFile:hash(data),views,
    completeViewReturned:true,historyPathChecked:true,accountReadersAgree:true};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  recoverSplit(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check proof coverage, path, receipt data and outside pins.');
    process.exitCode=1;
  });
}
