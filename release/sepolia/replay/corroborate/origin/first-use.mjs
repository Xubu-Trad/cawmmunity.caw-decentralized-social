// Optional, disconnected, read-only first-use check. No CAW receipt or
// earlier committee file required. Neither a proof nor this program can
// determine whether the two external readings were independently obtained.
import assert from 'node:assert/strict';
import {report as reportCompletion} from './completion.mjs';
import {execFileSync} from 'node:child_process';
import {fstatSync,readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {fields} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {beacon,clock,encode,stamp} from './collect.mjs';
import {age,chain,uint,period} from './common-window.mjs';
import {controls,isolate,only} from './common-private.mjs';
import {retainedFile} from './common-prepare.mjs';
import {bootstrapPin,chronology,linkedFromStart,reopenWindow} from './common-reader.mjs';
import {gethRows} from './direct-history.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
const error=15,advance=64;
const labels=['publicnode','lodestar'];
const before=(a,b)=>uint(a)&&uint(b)&&a+error<b-error;
const noAuthority=Object.freeze({externalConfirmations:0,initialTrustEstablished:false,
  independentCustody:false,sourceIndependenceEstablished:false,timestampAuthenticated:false,
  completeBlockHistory:false,releaseEnabled:false,signingEnabled:false});

// The two notes are private readings of standard finalized values. A separate
// control inventory can veto a known overlap. It cannot detect an omission.
export function inputWindow(first,witness,groups,now){
  controls(groups);
  return timing(first,witness,now);
}

function timing(first,witness,now){
  assert(fields(first,'schema chain observedAt slot root')&&first.chain===chain&&
    first.schema==='caw/sepolia/outside-recent/1'&&beacon(first.root),'beacon observation');
  assert(fields(witness,'schema chain observedAt height hash')&&witness.chain===chain&&
    witness.schema==='caw/sepolia/outside-execution/1'&&uint(witness.height)&&
    beacon(witness.hash)&&first.root!==witness.hash,'execution observation');
  const {slot,root}=first,target=slot+advance;
  const until=stamp(slot)+1800-error;
  assert(age(slot,first.observedAt,first.observedAt,error)&&period(slot)===period(target)&&
    age(target,witness.observedAt,witness.observedAt,error),'observation age or period');
  assert(before(first.observedAt,witness.observedAt)&&uint(now)&&
    witness.observedAt<=now&&now<until,'missing order or expired');
  return {point:{slot,root},target,until};
}

// This Geth process receives no beacon header, starting root, selected slot,
// timestamp, committee, source identities or earlier builder data.
export function executionParents(witness,execution,proof){
  offline();
  const bytes=encode({hash:witness.hash,height:witness.height,execution,proof});
  assert(bytes.length<=1048576);
  const file=s=>fileURLToPath(new URL(s,import.meta.url));
  return decode(execFileSync('go',['run','-mod=readonly',file('../lineage.go'),'--execution-parents'],{
    cwd:file('../../geth/'),input:bytes,timeout:90000,killSignal:'SIGKILL',maxBuffer:4096,
    stdio:['pipe','pipe','pipe'],
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}
  }));
}

export function arrival(first,witness,window,packets,now,example){
  assert(Array.isArray(packets)&&packets.length===2);
  const schema=example?'caw/sepolia/window-linked-hold/1':'caw/sepolia/window-linked/1';
  for(const [i,p] of packets.entries()){
    assert(p.schema===schema&&before(witness.observedAt,p.began),'proof before receipt');
    // A signed update can already be known to the execution observer.
    // It must postdate the earlier beacon reading. Both readings must
    // predate acquisition of either proposed proof, including uncertainty.
    const time=chronology(p,labels[i],window.point,first.observedAt,error,now,
      example?'public-example':'outside');
    assert(time.slot===window.target&&p.end<window.until,'wrong target or late proof');
    assert(p.execution.hash===witness.hash&&Number(p.execution.number)===witness.height,
      'wrong execution observation');
  }
  assert(Math.max(...packets.map(p=>p.end))-Math.min(...packets.map(p=>p.began))<=90,
    'joint proof window');
}

async function verifyLinked(p,window,bootstrap,witness,rows){
  const end=linkedFromStart(window.point,bootstrap,p);
  const anchor=bootstrapPin(p.tip);
  assert(end.slot===window.target&&anchor.slot===end.slot&&anchor.root===end.root&&
    end.hash===witness.hash&&end.height===witness.height&&
    p.tip.data.header.execution_block_hash===end.hash,'different signed result');
  assert.deepEqual(bootstrap.data.current_sync_committee,p.tip.data.current_sync_committee);
  const tip={finalizedSlot:end.slot,executionHash:end.hash,stateRoot:end.stateRoot};
  const signed=await reopenWindow(tip,p.proof,window.point);
  assert.deepEqual(signed,rows);
  assert.deepEqual(gethRows(p,end),rows);
  const {signatureSlot,participants,...state}=end;
  return {signatureSlot,participants,state};
}

export function onTime(start,finish,until,elapsed){
  assert(uint(start)&&uint(finish)&&uint(until)&&start<=finish&&finish<until&&
    typeof elapsed==='bigint'&&elapsed>=0n&&elapsed<90000000000n,'clock or deadline');
  // Wall samples are whole seconds. A wall-clock step must not extend the run.
  assert(Math.abs(finish-start-Number(elapsed)/1e9)<1.1,'wall clock changed');
}

// Public examples have their own input schema and result. The private CLI
// never selects them, never takes a time argument and has no historical mode.
export async function inspectStart({first,witness,groups,bootstrap,packets},mode){
  offline();
  const begin=clock(),tick=process.hrtime.bigint();
  assert(['check','public-test','public-replay'].includes(mode));
  const historical=mode==='public-replay';
  const now=historical?Math.max(...packets.map(p=>p.end)):begin;
  if(mode!=='check')assert.equal(groups,null,'public routes have shared control');
  const window=mode==='check'?inputWindow(first,witness,groups,now):timing(first,witness,now);
  arrival(first,witness,window,packets,now,mode!=='check');
  const [a,b]=packets.map(p=>executionParents(witness,p.execution,p.proof));
  assert.deepEqual(a,b);
  // Index one is the exact two-epoch lookback. The timestamp authenticates
  // a parent root, not its slot. Require an occupied header at that root.
  assert.equal(a.length,4);
  assert.deepEqual(a[1],window.point,'execution and beacon observations differ');
  const held=bootstrapPin(bootstrap);
  assert(held.slot===window.point.slot&&held.root===window.point.root,'unoccupied or different start');
  const reports=[];
  for(const p of packets)reports.push(await verifyLinked(p,window,bootstrap,witness,a));
  assert.deepEqual(reports[0].state,reports[1].state);
  offline();
  const finish=clock();
  if(!historical)onTime(begin,finish,window.until,process.hrtime.bigint()-tick);
  const common={...noAuthority,olderReceiptUsed:false,historyRowsPerRoute:a.length};
  if(mode==='check')return {scope:'OFFLINE_CONSISTENCY_ONLY',...common};
  return {scope:historical?'PUBLIC_HISTORICAL_ONLY':'PUBLIC_TIMING_TEST_ONLY',...common,
    sharedPublicSources:true,checkedAt:historical?null:finish,expiresExclusive:window.until,first:window.point,
    end:reports[0].state,signatures:reports.map(r=>r.signatureSlot),
    votes:reports.map(r=>r.participants)};
}

// Read private descriptors by position twice. Refuse pipes, shared files,
// aliased inputs, writable descriptors and unexpected working files.
const descriptors=[[0,512],[3,512],[4,32768],[5,131072],[6,1048576],[7,1048576]];
function read(){
  isolate();
  only([]);
  const seen=new Set(),parts=[];
  for(const [fd,cap] of descriptors){
    const info=readFileSync('/proc/self/fdinfo/'+fd,'utf8');
    const flags=info.match(/^flags:\s+([0-7]+)$/m);
    assert(flags&&(parseInt(flags[1],8)&3)===0);
    const {dev,ino}=fstatSync(fd,{bigint:true});
    const key=dev+'/'+ino;
    assert(!seen.has(key));
    seen.add(key);
    const raw=retainedFile(fd,cap),item=decode(raw);
    assert(encode(item).equals(raw));
    parts.push(item);
    if(parts.length===3)inputWindow(...parts,clock());
  }
  const [first,witness,groups,bootstrap,...packets]=parts;
  return {first,witness,groups,bootstrap,packets};
}

export async function readOnly(){
  assert.equal(process.argv.length,2);
  const start=clock(),tick=process.hrtime.bigint();
  const inputs=read();
  const check=await inspectStart(inputs,'check');
  assert.equal(check.scope,'OFFLINE_CONSISTENCY_ONLY');
  assert(encode(read()).equals(encode(inputs)),'file content changed');
  const {until}=inputWindow(inputs.first,inputs.witness,inputs.groups,start);
  isolate();
  only([]);
  onTime(start,clock(),until,process.hrtime.bigint()-tick);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await reportCompletion(async()=>{
    await readOnly();
    return 'Records agree. Independent origin and custody remain unconfirmed.';
  },'INCOMPLETE. No starting point accepted.');
}
