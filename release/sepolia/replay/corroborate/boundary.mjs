// Resolve an epoch at or before its boundary from a *later* finalized state.
// Never substitute this answer for the chosen trust input in witness.mjs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot,source} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {read} from '../../observer/transport.mjs';
import {publicReader} from '../../pilot/funding.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {windowProof} from './window.mjs';

const schema='caw/sepolia/historical-boundary/1';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sum=(a,b)=>createHash('sha256').update(a).update(b).digest();
const json=x=>Buffer.from(JSON.stringify(x)+'\n');
const providers=['publicnode','panda'];
const target='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const contract='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const time=n=>1655733600+n*12;
const u=n=>{
  assert(typeof n==='string'&&/^(0|[1-9][0-9]{0,15})$/.test(n)&&Number.isSafeInteger(+n),'unsigned integer');
  return +n;
};
const chunk=n=>{const v=Buffer.alloc(32);v.writeBigUInt64LE(BigInt(u(n)));return v};
const field=x=>{assert(typeof x==='string'&&/^0x[0-9a-f]{64}$/.test(x));return Buffer.from(x.slice(2),'hex')};
function root(header){
  assert.deepEqual(Object.keys(header).sort(),['body_root','parent_root','proposer_index','slot','state_root']);
  const z=Buffer.alloc(32);
  const a=sum(sum(chunk(header.slot),chunk(header.proposer_index)),sum(field(header.parent_root),field(header.state_root)));
  const b=sum(sum(field(header.body_root),z),sum(z,z));
  return '0x'+sum(a,b).toString('hex');
}
function limits(tip,b,at){
  assert(b%32===0&&b>=353024*32&&b<2**30&&b<tip.slot&&tip.slot-b<=8191,'boundary outside history');
  assert(at>b+1&&at<tip.slot&&at<=b+16,'parent locator outside proof window');
}
async function recoverRoot(tip,at,sources){
  assert.deepEqual(sources.map(x=>x.provider),providers);
  const t=time(at), i=t%8191, keys=[word(i),word(i+8191)];
  const hashes=[];
  for(const {roots} of sources){
    const get=await proveSlots({stateRoot:tip.stateRoot,executionHash:tip.header},()=>roots,target,contract,keys);
    assert.equal(get(keys[0]),BigInt(t),'history timestamp mismatch');
    hashes.push(word(get(keys[1])));
  }
  assert.equal(hashes[0],hashes[1]);
  return hashes[0];
}
async function gather(tip,b,at,policy){
  const i=time(at)%8191;
  const sources=await Promise.all(providers.map(async provider=>{
    const get=publicReader(provider);
    assert.equal(await get('eth_chainId',[]),'0xaa36a7');
    const roots=await get('eth_getProof',[target,[word(i),word(i+8191)],'0x'+tip.height.toString(16)]);
    return {provider,roots};
  }));
  const anchor=await recoverRoot(tip,at,sources);
  const origin=source(decode(snapshot(policy,4096)).consensus);
  async function header(id){
    field(id);
    const reply=await read(origin+'/eth/v1/beacon/headers/'+id);
    assert(reply.finalized===true&&reply.execution_optimistic===false&&reply.data.canonical===true);
    assert.equal(reply.data.root,id);
    const h=reply.data.header.message;
    assert.equal(root(h),id);
    return h;
  }
  const after=await header(anchor),before=await header(after.parent_root);
  return {schema,window:tip.proofSha256,boundary:b,at,before,after,sources};
}
export function boundaryInput(tip,b,at,record){
  const {before,after,sources}=record;
  return {state:tip.stateRoot,checkpoint:tip.slot,boundary:b,at,before,after,sources};
}
export async function validateBoundary(tip,b,at,record){
  limits(tip,b,at);
  assert.equal(record.schema,schema);
  assert.equal(record.window,tip.proofSha256);
  assert.equal(record.boundary,b);
  assert.equal(record.at,at);
  const slot=u(record.before.slot),next=u(record.after.slot);
  assert(slot>=353024*32&&slot<=b&&b-slot<=8&&b<next&&next<=b+8&&next<at&&at-next<=8,'headers do not bracket boundary');
  const prev=root(record.before),later=root(record.after);
  assert.equal(prev,record.after.parent_root,'direct parent required');
  assert.equal(later,await recoverRoot(tip,at,record.sources),'uncommitted child');
  return {slot,root:prev,next,nextRoot:later};
}
function runGo(v) {
  const path=name=>fileURLToPath(new URL(name,import.meta.url));
  return decode(execFileSync('go',['run','-mod=readonly',path('lineage.go'),'--boundary'],{
    cwd:path('../geth/'),input:json(v),timeout:180000,killSignal:'SIGKILL',
    stdio:['pipe','pipe','pipe'],maxBuffer:65536,env:{...process.env,GOWORK:'off',GOFLAGS:'',
      GOPROXY:'off',GOTOOLCHAIN:'local',CGO_ENABLED:'0'}}));
}
// --online FILE BOUNDARY PARENT_LOCATOR WINDOW_SHA POLICY HISTORY DIR PIN ...
// verify FILE BOUNDARY PARENT_LOCATOR FILE_SHA WINDOW_SHA POLICY HISTORY DIR PIN ...
export async function resolveBoundary(argv) {
  const [mode,file,targetSlot,locator,...args]=argv;
  assert(mode==='--online'||mode==='verify');
  const online=mode==='--online';
  const digest=online?null:args.shift();
  assert(online||/^[0-9a-f]{64}$/.test(digest));
  const b=u(targetSlot),at=u(locator);
  const tip=await windowProof([online?'current':'verify',...args]);
  limits(tip,b,at);
  const raw=online?json(await gather(tip,b,at,args[1])):snapshot(file);
  assert(raw.length<=(1<<20));
  if(!online)assert.equal(sha(raw),digest,'separate fingerprint');
  const record=decode(raw);
  const answer=await validateBoundary(tip,b,at,record);
  const independent=runGo(boundaryInput(tip,b,at,record));
  assert.deepEqual(independent,answer,'boundary disagreement');
  if(online)writeFileSync(file,raw,{flag:'wx',mode:0o600,flush:true});
  return {schema,boundary:b,epoch:b/32,locator:at,...answer,missingAtBoundary:b-answer.slot,
    verifiedUnderSlot:tip.slot,executionHeight:tip.height,windowSha256:tip.proofSha256,
    packetSha256:sha(raw),scope:'FINALIZED_ANCESTOR_ONLY',directCommitteeVoteProved:false,
    independentInitialTrust:false,automaticPromotion:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  resolveBoundary(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,140));process.exitCode=1;
  });
}
