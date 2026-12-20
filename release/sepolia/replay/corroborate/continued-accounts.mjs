// Link the earlier account proofs to the new state even if their providers
// are no longer available. There is no wallet, sender, key or recipient input.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {publicReader} from '../../pilot/funding.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {persist} from '../archive-recovery/rebuild.mjs';
import {later,pair,sources,collectOne} from './acquire-accounts.mjs';
import {walk} from './by-height.mjs';
import {continuedPath,comparePath} from './projected.mjs';
import {reading} from './continue.mjs';
import {request,withLineage} from './continued-receipts.mjs';

const providers=['publicnode','tenderly'];
const safe=new Set(['eth_chainId','eth_getBlockByHash','eth_getProof']);
const json=x=>Buffer.from(JSON.stringify(x)+'\n');
const sha=b=>createHash('sha256').update(b).digest('hex');
const sec=()=>Math.floor(Date.now()/1000);
const read=f=>snapshot(f,2<<20);
const has=p=>!!lstatSync(p,{throwIfNoEntry:false});
function folder(dir){
  const s=lstatSync(dir);
  assert(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'private directory required');
}

export function options(argv){
  const [action,location,retained,...args]=argv;
  assert(['--acquire','--resume','--reopen'].includes(action)&&location&&retained);
  const parsed=request(args);
  const dirs=[location,retained,...new Set(parsed.dirs)].map(x=>resolve(x));
  assert.equal(new Set(dirs).size,dirs.length,'separate evidence folders');
  assert(parsed.action!=='--fetch'||action==='--acquire','no accidental network on reopen');
  return {action,location,retained,args};
}

export function anchors(lineage,report,now){
  const pin=reading(lineage,now),old=lineage.seventhHeader;
  assert(lineage.seventh===pair&&old.slot===11833600&&old.height===later&&
    report.checkpointFingerprint===lineage.latest.checkpoint&&
    report.windowFingerprint===lineage.latest.proofSha256&&
    report.receipt.block===pin.height&&report.receipt.hash===pin.hash&&
    report.receipt.stateRoot===pin.stateRoot&&report.receiptsCheckedByTwoImplementations===true&&
    report.transactionAssociationCheckedByGeth===true&&
    pin.height>later&&pin.height-later<=4*8191&&lineage.latest.slot>old.slot&&
    lineage.latest.slot-old.slot<=4*8191,'pilot range or receipt mismatch');
  return {old,pin,start:{network:11155111,verifiedAncestry:true,signaturesAgree:true,
    parentHash:pin.hash,execution:pin.height,fingerprint:lineage.latest.checkpoint,checkpoint:lineage.latest.slot}};
}

function priorProof(bytes){
  const row=decode(bytes);
  assert.deepEqual(Object.keys(row).sort(),['accounts','checkpoint','headers','height','history','network','schema']);
  assert(row.schema==='caw/sepolia/by-height/1'&&row.network===11155111&&
    row.checkpoint===pair&&row.height===later&&row.accounts.length===4&&
    row.history.length===0&&row.headers.length===1,'previous pilot proof required');
  return row.accounts;
}

// Network reads never depend on the contents of a previous account packet.
// The new historical path is built from the signed parent and proved rings.
// No old proof is ever requested from a current account provider.
export async function historyPath(start,readOne,oldAccounts){
  const headers=[],history=[];
  assert.equal(await readOne('eth_chainId',[]),'0xaa36a7');
  const view=await walk(start,later,async hash=>{
    const {size,uncles,totalDifficulty,transactions,withdrawals,...header}=
      await readOne('eth_getBlockByHash',[hash,false]);
    headers.push(header);
    return header;
  },async(method,params)=>{
    const response=await readOne(method,params);
    history.push(response);
    return response;
  },async(_,target,j)=>{
    assert.equal(oldAccounts[j].address.toLowerCase(),target.toLowerCase());
    return oldAccounts[j];
  });
  return json({schema:view.schema,network:view.network,checkpoint:view.checkpoint,
    height:later,headers,history});
}

export function fragments(dir,point,src,counts,readOne){
  assert(providers.includes(src)&&/^[0-9a-f]{64}$/.test(point));
  return async(method,params)=>{
    assert(safe.has(method),'unapproved method');
    const id=sha(json([point,src,method,params])),file=join(dir,id+'.json');
    if(has(file)){
      const x=decode(read(file));
      assert(x.request===id&&Object.hasOwn(x,'response'),'wrong retained request');
      counts.cached++;
      return x.response;
    }
    const response=await readOne(method,params),bytes=json({request:id,response});
    assert(bytes.length<=2<<20,'response budget');
    persist(file,bytes);counts.fetched++;
    return response;
  };
}

function unpack(bytes,height,checkpoint){
  const x=decode(bytes);
  const fields=['checkpoint','headers','height','history','network','schema'];
  if(height!==later)fields.unshift('accounts');
  assert.deepEqual(Object.keys(x).sort(),fields);
  assert(x.network===11155111&&x.height===height&&x.checkpoint===checkpoint&&
    x.schema==='caw/sepolia/by-height/1');
  const {accounts,...path}=x;
  return {accounts,path};
}

async function verifyHeight(start,expected,paths,sets){
  assert(paths.length===2&&sets.length===2);
  let result,count=0;
  for(const path of paths)for(const accounts of sets){
    const check=await comparePath(start,expected.height,{...path,accounts},continuedPath);
    assert(check.hash===expected.hash&&check.stateRoot===expected.stateRoot,'wrong authenticated end');
    if(result)assert.deepEqual(result,check,'different readings');
    else result=check;
    count++;
  }
  return {...result,combinations:count};
}

export async function readPilot(argv){
  const {action,location,retained,args}=options(argv);
  const online=action!=='--reopen';
  if(action==='--acquire')assert(!has(location),'choose an empty destination');
  else folder(location);
  const prior=sources.map(src=>read(join(retained,src+'-'+later+'.json')));
  const sets=prior.map(priorProof);
  const {report,lineage}=await withLineage(args);
  const {old,pin,start}=anchors(lineage,report,sec());
  const counts={cached:0,fetched:0,retained:0};
  const past=[],present=[],currentSets=[],hashes=[];
  if(action==='--acquire')mkdirSync(location,{mode:0o700});
  folder(location);
  const parts=join(location,'parts');
  if(online){
    if(!has(parts))mkdirSync(parts,{mode:0o700});
    folder(parts);
  }
  for(const src of providers){
    const rpc=publicReader(src);
    const obtain=fragments(parts,start.fingerprint,src,counts,async(method,params)=>{
      assert(online);
      await delay(950);
      return rpc(method,params);
    });
    for(const height of [pin.height,later]){
      const file=join(location,src+'-'+height+'.json');
      let bytes;
      if(has(file)){
        bytes=read(file);
        counts.retained++;
      }else{
        assert(online,'missing record');
        reading(lineage,sec());
        bytes=height===later?await historyPath(start,obtain,sets[0]):
          (await collectOne(start,height,obtain)).bytes;
        assert(bytes.length<=2<<20,'packet budget');
        persist(file,bytes);
      }
      const {accounts,path}=unpack(bytes,height,start.fingerprint);
      hashes.push({sourceSlot:src,height,digest:sha(bytes)});
      if(height===later)past.push(path);
      else {present.push(path);currentSets.push(accounts)}
    }
  }
  const priorControl=await verifyHeight(start,old,past,sets);
  const latestControl=await verifyHeight(start,pin,present,currentSets);
  reading(lineage,sec());
  return {schema:'caw/sepolia/continued-accounts/1',scope:lineage.scope,network:11155111,
    checkpoints:lineage.checkpoints,earlierCheckpoint:lineage.seventh,latestCheckpoint:start.fingerprint,
    latestReceipt:report.receipt,priorControl,latestControl,
    historicalProofDigests:prior.map(sha),hashes,counts,
    previousAccountRequests:0,previousAccountProvidersQueriedForProofs:false,accountProofsReverified:true,
    independentCustody:false,initialTrustEstablished:false,sourceIndependenceProved:false,
    signingEnabled:false,spendingApprovedWei:'0',publicTransactions:false,
    fundedUsernameRecovered:false,executionReplayed:false,currentBalanceProven:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  readPilot(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check custody, age, retained proofs, scope and receipt sources.');
    process.exitCode=1;
  });
}
