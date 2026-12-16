// Reopen the two archived examples from a newly witnessed execution parent.
// Only heights are used to select the evidence. Old block hashes, receipt
// digests, bootstrap answers and publisher reports are never search inputs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {verify} from './witness.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {publicReader} from '../../pilot/funding.mjs';
import {word,proveSlots} from '../../observer/state.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';

const span=8191;
const genesis=1655733600;
const clock=()=>Math.floor(Date.now()/1000);
const hash=b=>createHash('sha256').update(b).digest('hex');
const json=o=>Buffer.from(JSON.stringify(o)+'\n');
const scheme='caw/sepolia/from-finality/1';
const ring='0x0000f90827f1c53a10cb7a02335b175320002935';
const code='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const providers=['panda','publicnode','tenderly'];
const limit=2*1024*1024;
const block=n=>Number.isSafeInteger(n)&&n>0;
export const examples=Object.freeze([12332195,12333044]);
export const donors=Object.freeze([12333074,12333097]);
// Prove both sides of each state transition, as well as the adjacent
// beacon commitments (h+2) and the two separate candidate donor headers.
const heights=Object.freeze([...examples.flatMap(n=>[n-1,n,n+1,n+2]),...donors]);
const key=n=>word(n%span);
const path=f=>fileURLToPath(new URL(f,import.meta.url));

function meta(tip){
  assert(tip.network===11155111 && tip.verifiedAncestry===true && tip.signaturesAgree===true);
  assert(block(tip.execution)&&block(tip.checkpoint)&&/^[0-9a-f]{64}$/.test(tip.fingerprint));
  assert(tip.execution>heights.at(-1)&&tip.execution-heights[0]<=4*span,'outside history window');
  return {schema:scheme,chain:11155111,checkpoint:tip.fingerprint};
}
function header(raw,n,h,before){
  for(const field of ['uncles','size','totalDifficulty','transactions','withdrawals'])
    assert(!Object.hasOwn(raw,field),'unexpected field');
  const now=clock();
  const item=verifySepoliaHeader(raw,{number:n,hash:h,now,maxAgeSeconds:now,maxFutureSeconds:0});
  assert(item.profile==='amsterdam-23'&&item.timestamp<before,'wrong fork or timestamp');
  return item;
}

// Each of the two implementations builds its own route. Only the execution
// parent, timestamps and raw headers/nodes enter the Geth reader.
function second(input,expected){
  const b=execFileSync('go',['run','-mod=readonly',path('./lineage.go')],{
    cwd:path('../geth/'),input:json(input),timeout:180000,killSignal:'SIGKILL',
    maxBuffer:65536,stdio:['pipe','pipe','pipe'],env:{...process.env,GOPROXY:'off',
      GOFLAGS:'',GOWORK:'off',CGO_ENABLED:'0',GOTOOLCHAIN:'local'}});
  assert.deepEqual(decode(b),expected,'independent history walk differs');
}

async function follow(tip,fetchHeader,fetchProof){
  const info=meta(tip);
  let n=tip.execution,digest=tip.parentHash,before=genesis+12*tip.checkpoint;
  const trace=[],trail=[],records=[],leaves=[],heads=[],commitments=[];
  const g={start:n,hash:digest,before,route:[],leaves:[]};
  for(let hop=0;hop<4;hop++){
    const r=await fetchHeader(digest,trace.length);
    const item=header(r,n,digest,before);
    if(!hop)assert.equal(item.timestamp,before-12,'unlinked parent');
    trace.push(r);
    const last=n-heights[0]<=span;
    const targets=last?heights:[Math.max(n-span,heights.at(-1)+1)];
    assert(targets.every(v=>v<n&&n-v<=span));
    const keys=targets.map(key);
    const step={header:item.rlp,accounts:[],paths:[]};
    const values=await proveSlots({executionHash:digest,stateRoot:item.stateRoot},
      async (method,params)=>{
        assert.equal(method,'eth_getProof');
        const proof=await fetchProof(params,trail.length);
        assert.equal(proof.storageProof.length,params[1].length);
        trail.push(proof);
        // Pass only raw proof nodes, in the request's key order.
        step.accounts.push(proof.accountProof);
        for(const k of params[1]){
          const entry=proof.storageProof.find(p=>word(BigInt(p.key))===k);
          assert(entry,'missing history word');
          step.paths.push(entry.proof);
        }
        return proof;
      },ring,code,keys);
    const next=keys.map(k=>word(values(k)));
    assert(next.every(x=>x!==word(0))&&new Set(next).size===next.length,'empty or repeated history entry');
    heads.push({number:n,hash:digest,stateRoot:item.stateRoot});
    g.route.push(step);
    if(last){
      for(const [i,height] of heights.entries()){
        const leaf=await fetchHeader(next[i],trace.length);
        const got=header(leaf,height,next[i],item.timestamp);
        trace.push(leaf);
        g.leaves.push(got.rlp);
        leaves.push({number:height,hash:got.hash,stateRoot:got.stateRoot});
        records.push({number:height,hash:got.hash,parent:got.parentHash,stateRoot:got.stateRoot,
          timestamp:got.timestamp,transactionsRoot:got.transactionsRoot,receiptsRoot:got.receiptsRoot,
          gasUsed:String(BigInt(leaf.gasUsed)),parentBeaconBlockRoot:leaf.parentBeaconBlockRoot});
      }
      break;
    }
    [n]=targets;[digest]=next;before=item.timestamp;
  }
  assert.equal(records.length,heights.length,'truncated history');
  for(const h of examples){
    const [parent,body,previous,child]=records.filter(x=>x.number>=h-1&&x.number<=h+2);
    for(const [i,left] of [parent,body,previous].entries()){
      const right=[body,previous,child][i];
      assert.equal(right.parent,left.hash,'adjacent blocks disagree');
      assert(right.timestamp>left.timestamp);
    }
    const slot=(previous.timestamp-genesis)/12;
    assert.equal(slot%32,0);
    assert.equal(child.timestamp,previous.timestamp+12);
    commitments.push({block:h,slot,beacon:child.parentBeaconBlockRoot,hash:body.hash,childHash:child.hash});
  }
  second(g,{route:heads,leaves});
  return {packet:{...info,headers:trace,proofs:trail},result:{
    ...info,slot:tip.checkpoint,beacon:tip.beacon,route:heads,historyResponses:trail.length,
    historySlots:heads.length-1+leaves.length,headers:records,commitments,
    implementationAgreement:['JavaScript','Geth'],scope:'SEPOLIA_HEADER_LINKS_ONLY',
    executionReplayed:false,donorExecutionVerified:false,archiveIndependenceEstablished:false,
    initialTrustEstablished:false,fundedAccountRecovered:false,signingEnabled:false,publicTransactions:false}};
}

// This low-level test entry point requires a previously verified tip. Neither
// CLI accepts an on-disk object as a substitute for witness verification.
export async function check(tip,packet){
  const {headers,proofs,...given}=packet;
  assert.deepEqual(given,meta(tip),'different history selection');
  assert(Array.isArray(headers)&&Array.isArray(proofs));
  let n=tip.execution,k=1;
  while(n-heights[0]>span){n=Math.max(n-span,heights.at(-1)+1);k++}
  assert.equal(headers.length,k+heights.length);
  assert.equal(proofs.length,k+1);
  const r=await follow(tip,(_h,i)=>headers[i],(_q,i)=>proofs[i]);
  assert.deepEqual(packet,r.packet,'unbound or unused packet data');
  return r.result;
}
export async function verifyBundle(args){
  const [policy,periods,witness,pin,file,sha,...extras]=args;
  assert(!extras.length&&/^[0-9a-f]{64}$/.test(sha),'use two separate fingerprints');
  const raw=snapshot(file,limit);
  assert.equal(hash(raw),sha,'history fingerprint');
  const tip=await verify(witness,policy,periods,pin,false);
  return {...await check(tip,decode(raw)),packetSha256:sha};
}
export async function collect(args){
  const [policy,periods,witness,pin,file,provider,historyProvider,...extras]=args;
  assert(!extras.length&&providers.includes(provider)&&providers.includes(historyProvider),'providers');
  const tip=await verify(witness,policy,periods,pin,true);
  const reader=publicReader(provider),archive=publicReader(historyProvider);
  for(const fn of [reader,archive])assert.equal(await fn('eth_chainId',[]),'0xaa36a7');
  let stage='start';
  try{
    const {packet,result}=await follow(tip,async(h,i)=>{
      stage='header '+i;
      const {size,totalDifficulty,transactions,withdrawals,uncles,...r}=await reader('eth_getBlockByHash',[h,false]);
      return r;
    },async(params,i)=>{
      stage='history '+i;
      return archive('eth_getProof',params);
    });
    stage='validation';
    const raw=json(packet);
    assert(raw.length<=limit);
    assert.deepEqual(await check(tip,decode(raw)),result);
    const age=clock()-(genesis+12*tip.checkpoint);
    assert(age>=0&&age<=3600,'new observation required');
    writeFileSync(file,raw,{flag:'wx',mode:0o600,flush:true});
    return {...result,packetSha256:hash(raw)};
  }catch(e){
    throw Error(stage+' / '+String(e.message).split('\n')[0].slice(0,145));
  }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,...args]=process.argv.slice(2);
  (mode==='--online'?collect(args):mode==='verify'?verifyBundle(args):Promise.reject(Error('mode')))
    .then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{
      console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,195));
      process.exitCode=1;
    });
}
