// Offline comparison of historical pilot snapshots. Only a fresh in-process
// check of the checkpoint chain, block and receipts can authorize the output.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {check} from './by-height.mjs';
import {earlier,later,pair,sources} from './acquire-accounts.mjs';
import {settled} from './settled.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const buf=x=>Buffer.from(JSON.stringify(x)+'\n');
const location=f=>fileURLToPath(new URL(f,import.meta.url));
const exact=(row,keys)=>assert.deepEqual(Object.keys(row).sort(),keys.split(' ').sort(),'unrecognized packet');
const read=f=>snapshot(f,2<<20);
const write=(name,obj)=>writeFileSync(name,buf(obj),{flag:'wx',mode:0o600,flush:true});
const selector=h=>h===earlier||h===later;
const separate=(a,b)=>assert.notEqual(resolve(a),resolve(b),'two distinct destinations required');

function full(dir,source,height){
  assert(sources.includes(source)&&selector(height));
  const bytes=read(join(dir,source+'-'+height+'.json'));
  const row=decode(bytes);
  exact(row,'schema network checkpoint height headers history accounts');
  assert.equal(row.height,height);
  return {row,pin:sha(bytes)};
}

// A copy tool only. Does not issue commands or assert any proof result.
// One directory retains only headers and history. The other retains only
// the account proofs. No original archive is needed by the --pieces reader.
export function split(original,paths,proofs,which,other){
  assert(sources.includes(which)&&sources.includes(other)&&which!==other);
  separate(paths,proofs);
  mkdirSync(paths,{mode:0o700});
  mkdirSync(proofs,{mode:0o700});
  for(const h of [earlier,later]){
    const {accounts,...path}=full(original,which,h).row;
    const part=full(original,other,h).row;
    write(join(paths,'path-'+h+'.json'),path);
    write(join(proofs,'accounts-'+h+'.json'),{height:h,checkpoint:part.checkpoint,accounts:part.accounts});
  }
  return {copied:true,verified:false};
}

function load(oper,a,b,h){
  if(oper==='--all'){
    const rows=sources.map(s=>full(a,s,h));
    return {paths:rows.map(({row:{accounts,...rest}})=>rest),parts:rows.map(x=>x.row.accounts),
      fingerprints:rows.map(x=>x.pin)};
  }
  assert.equal(oper,'--pieces');
  separate(a,b);
  const data=read(join(a,'path-'+h+'.json'));
  const proofs=read(join(b,'accounts-'+h+'.json'));
  const x=decode(data),y=decode(proofs);
  exact(x,'schema network checkpoint height headers history');
  exact(y,'checkpoint height accounts');
  assert(x.height===h&&y.height===h&&x.checkpoint===pair&&y.checkpoint===pair,'wrong split boundary');
  return {paths:[x],parts:[y.accounts],fingerprints:[sha(data),sha(proofs)]};
}

// Neither reader receives the other's historical block hash, state root,
// owner nonce, address predictions or account existence results.
export function goPath(start,row){
  return pathReader(start,row,false);
}

export function continuedPath(start,row){
  assert(start.execution>later&&start.execution<=later+4*8191&&
    (row.height===later||row.height===start.execution),'continuation heights');
  return pathReader(start,row,true);
}

function pathReader(start,row,continued){
  const sample={parent:start.parentHash,slot:start.checkpoint,height:row.height,
    headers:row.headers,history:row.history,accounts:row.accounts};
  const input=buf(continued?{Start:start.execution,Input:sample}:sample);
  assert(input.length<=2<<20,'packet limit');
  return decode(execFileSync('go',['run','-mod=readonly',location('lineage.go'),continued?'--continued-pilot':'--pilot'],{
    input,cwd:location('../geth/'),timeout:160000,maxBuffer:8192,killSignal:'SIGKILL',
    stdio:['pipe','pipe','pipe'],env:{...process.env,CGO_ENABLED:'0',GOTOOLCHAIN:'local',
      GOWORK:'off',GOFLAGS:'',GOPROXY:'off',GOSUMDB:'off'}}));
}

export async function one(start,height,packet,reader=goPath){
  assert(selector(height)&&start.fingerprint===pair&&start.checkpoint===11833600&&
    start.execution===later&&packet.height===height,'restricted history');
  return comparePath(start,height,packet,reader);
}

export async function comparePath(start,height,packet,reader){
  const a=await check(start,height,packet);
  const other=reader(start,packet);
  assert.deepEqual(other,{Route:a.route,BlockHash:a.blockHash,StateRoot:a.stateRoot,Timestamp:a.timestamp,
    Nonce:Number(a.account.nonce),Targets:a.targets.map(v=>v.address)},'history or projected addresses disagree');
  // Do not label a funded or previously occupied projection as available.
  return {height,route:a.route,hash:a.blockHash,stateRoot:a.stateRoot,accountProofs:a.accountProofs,
    testAccountWei:a.account.wei,nonce:a.account.nonce,accountCode:a.account.codeHash,
    projected:a.targets.map(t=>({role:t.role,exists:t.exists,codeHash:t.codeHash})),
    addressesDigest:sha(buf(a.targets.map(t=>t.address)))};
}

export async function compare(start,op,a,b){
  const results=[];
  for(const height of [earlier,later]){
    const {paths,parts,fingerprints}=load(op,a,b,height);
    let value;
    for(const path of paths)for(const accounts of parts){
      const reading=await one(start,height,{...path,accounts});
      if(value)assert.deepEqual(value,reading,'archives disagree');
      else value=reading;
    }
    results.push({...value,combinations:paths.length*parts.length,fingerprints});
  }
  return results;
}

export async function run([mode,...args]){
  if(mode==='--split'){
    assert.equal(args.length,5);
    return split(...args);
  }
  assert(['--all','--pieces'].includes(mode));
  const a=args.shift(),b=mode==='--pieces'?args.shift():null;
  assert(a&&['--join','--both'].includes(args[0])&&args[args[0]==='--join'?4:3]==='verify','offline input only');
  const signed=await settled(args);
  assert(signed.checkpointFingerprint===pair&&signed.checkpointSlot===11833600&&
    signed.receipt.block===later&&signed.network===11155111&&signed.scope==='HISTORICAL_ONLY'&&
    signed.receiptsCheckedByTwoImplementations&&signed.transactionAssociationCheckedByGeth,'receipt anchor');
  const start={network:signed.network,fingerprint:signed.checkpointFingerprint,checkpoint:signed.checkpointSlot,
    execution:signed.receipt.block,parentHash:signed.receipt.hash,
    verifiedAncestry:true,signaturesAgree:true};
  const snapshots=await compare(start,mode,a,b);
  const [first,last]=snapshots;
  assert(last.hash===signed.receipt.hash&&last.stateRoot===signed.receipt.stateRoot&&
    first.height<last.height&&first.hash!==last.hash,'wrong state boundary');
  return {schema:'caw/sepolia/historical-pilot-states/1',network:signed.network,scope:signed.scope,
    checkpoint:pair,slot:start.checkpoint,inventory:signed.rotationInventory??'original-locked-history',
    receipts:signed.receipt.transactionCount,receiptRoot:signed.receipt.receiptRoot,
    snapshots,sameNonce:first.nonce===last.nonce,sameTestBalance:first.testAccountWei===last.testAccountWei,
    samePredictions:first.addressesDigest===last.addressesDigest,
    independentCustody:false,initialTrustEstablished:false,executionReplayed:false,
    currentBalanceProven:false,fundedUsernameRecovered:false,deploymentApproved:false,
    publicTransactions:false,signingEnabled:false,spendingApprovedWei:'0'};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check both boundaries, the separate packet stores and the signed chain.');
    process.exitCode=1;
  });
}
