// Prove a historical Sepolia block by number, then request the pilot's
// four public account proofs at the recovered hash. No preselected answer
// for the old header or historical accounts enters this reader.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {verify} from './witness.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {word,proveSlots} from '../../observer/state.mjs';
import {readAccount,publicReader} from '../../pilot/funding.mjs';
import {address} from '../../pilot/roots.mjs';
import {projection} from '../../pilot/plan.mjs';

const schema='caw/sepolia/by-height/1';
const bytes=p=>Buffer.from(JSON.stringify(p)+'\n');
const hash=b=>createHash('sha256').update(b).digest('hex');
const clock=()=>Math.floor(Date.now()/1000);
const ring='0x0000f90827f1c53a10cb7a02335b175320002935';
const code='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const span=8191;
const limit=2*1024*1024;

function keys(o,fields){
  assert(o&&!Array.isArray(o)&&typeof o==='object');
  assert.deepEqual(Object.keys(o).sort(),fields.split(' ').sort());
}
function request(start,height){
  assert(start.network===11155111&&start.verifiedAncestry===true&&start.signaturesAgree===true);
  assert(Number.isSafeInteger(height)&&height>0&&height<=start.execution&&
    start.execution-height<=4*span,'target outside proven history window');
  return {schema,network:11155111,checkpoint:start.fingerprint,height};
}

// Pass only a verifier-derived start. Sender, contract and trial answers
// never go to the header service. The account reader asks for no slots.
export async function walk(start,height,headerAt,historyAt,proofAt){
  const meta=request(start,height);
  let number=start.execution,expected=start.parentHash,time=1655733600+12*start.checkpoint;
  const route=[];
  for(let i=0;i<=4;i++){
    const header=await headerAt(expected,i);
    const h=verifySepoliaHeader(header,{hash:expected,number,now:clock(),maxAgeSeconds:clock(),maxFutureSeconds:0});
    assert(h.profile==='amsterdam-23' && h.timestamp<time && (i||h.timestamp===time-12),'unrelated header');
    route.push(number);
    if(number===height){
      const readOne=async(target,j)=>{
        const proof=await proofAt(h.hash,target,j);
        assert(Array.isArray(proof.storageProof)&&proof.storageProof.length===0);
        return readAccount(h.stateRoot,proof,target);
      };
      const payer=await readOne(address,0);
      assert(payer.exists && BigInt(payer.nonce)<=4294967292n,'outside projection bounds');
      const accounts=Object.entries(projection(Number(payer.nonce)));
      assert.equal(accounts.length,3);
      const targets=[];
      for(const [index,[role,raw]] of accounts.entries()){
        const target=raw.toLowerCase();
        const data=await readOne(target,index+1);
        targets.push({role,address:target,exists:data.exists,codeHash:data.codeHash});
      }
      return {...meta,route,blockHash:h.hash,stateRoot:h.stateRoot,timestamp:h.timestamp,
        account:{address,...payer},targets,accountProofs:4,historyProofs:i,
        scope:'HISTORICAL_SEPOLIA_PILOT_PROJECTION',independentCustody:false,
        initialTrustEstablished:false,fundedUsernameRecovered:false,signingEnabled:false,
        currentBalanceProven:false,spendingApprovedWei:'0',publicTransactions:false};
    }
    const next=Math.max(height,number-span),key=word(next%span);
    const values=await proveSlots({executionHash:h.hash,stateRoot:h.stateRoot},
      (method,params)=>historyAt(method,params,i),ring,code,[key]);
    expected=word(values(key));
    assert.notEqual(expected,word(0),'empty history entry');
    time=h.timestamp;
    number=next;
  }
  throw Error('missing history');
}
export async function check(start,height,packet){
  const choice=request(start,height);
  keys(packet,'schema network checkpoint height headers history accounts');
  const {headers,history,accounts,...supplied}=packet;
  assert.deepEqual(supplied,choice);
  const hops=Math.ceil((start.execution-height)/span);
  for(const [list,n] of [[headers,hops+1],[history,hops],[accounts,4]])
    assert(Array.isArray(list)&&list.length===n,'incomplete or unused input');
  return walk(start,height,(_,i)=>headers[i],(_m,_p,i)=>history[i],(_h,_a,i)=>accounts[i]);
}
export async function run(args){
  const [mode,choice,periods,folder,pin,target,file,source,donor,...extra]=args;
  assert(file&&!extra.length&&/^[1-9][0-9]{0,9}$/.test(target));
  const online=mode==='--online';
  const providers=['panda','publicnode','tenderly'];
  if(online)assert(providers.includes(source)&&providers.includes(donor));
  else assert(mode==='verify'&&/^[a-f0-9]{64}$/.test(source)&&!donor);
  const start=await verify(folder,choice,periods,pin,online);
  const height=Number(target);
  const meta=request(start,height);
  if(!online){
    const raw=snapshot(file,limit);
    assert.equal(hash(raw),source,'packet fingerprint');
    return {...await check(start,height,decode(raw)),packetSha256:source};
  }
  const main=publicReader(source),archive=publicReader(donor);
  for(const fn of [main,archive])assert.equal(await fn('eth_chainId',[]),'0xaa36a7');
  const headers=[],history=[],accounts=[];
  const a=await walk(start,height,async h=>{
    const {size,uncles,totalDifficulty,transactions,withdrawals,...header}=
      await main('eth_getBlockByHash',[h,false]);
    headers.push(header);
    return header;
  },async(method,params)=>{
    const proof=await main(method,params);
    history.push(proof);
    return proof;
  },async(blockHash,to)=>{
    const proof=await archive('eth_getProof',[to,[],{blockHash,requireCanonical:true}]);
    accounts.push(proof);
    return proof;
  });
  const raw=bytes({...meta,headers,history,accounts});
  assert(raw.length<=limit);
  assert.deepEqual(await check(start,height,decode(raw)),a);
  const age=clock()-(1655733600+start.checkpoint*12);
  assert(age>=0&&age<=3600,'new observation needed');
  writeFileSync(file,raw,{flag:'wx',mode:0o600,flush:true});
  return {...a,packetSha256:hash(raw)};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,160));
    process.exitCode=1;
  });
}
