// Historical corroboration under an older local checkpoint. No root is
// installed. This later signed state cannot move the original deadline.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {proveSlots,word} from '../../../observer/state.mjs';
import {decode} from '../../independent/anchor.mjs';
import {hash,encode} from './collect.mjs';
import {chain,uint,age} from './common-window.mjs';
import {readPoint} from './outside-return.mjs';
import {bootstrapPin,chronology,linkedFromStart,reopenWindow} from './common-reader.mjs';
import {gethRows} from './direct-history.mjs';
import {reproduceFirst} from './rejoin/replay.mjs';
import {original,readSaved} from './first-evidence/replay.mjs';
import {historicalLink,historicalMaterial} from './first-archive.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
const address='0x0000f90827f1c53a10cb7a02335b175320002935';
const code='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const file=name=>fileURLToPath(new URL(name,import.meta.url));

// Derive the stored block hashes from the signed state. Both implementations
// check the parent-child relationship and the supplied header hashes.
export async function javascriptExecution(state,tip,earlier,child,proof,observedAt){
  offline();
  const height=Number(earlier.number);
  assert(Number.isSafeInteger(height)&&height>0&&state.height>height+1&&state.height-height<=8191);
  const keys=[word(height%8191),word((height+1)%8191)];
  const read=await proveSlots({executionHash:state.hash,stateRoot:state.stateRoot},async(method,args)=>{
    assert.equal(method,'eth_getProof');
    assert.deepEqual(args,[address,keys,{blockHash:state.hash,requireCanonical:true}]);
    return proof;
  },address,code,keys);
  const expected=keys.map(key=>word(read(key)));
  const check=(header,n,h)=>verifySepoliaHeader(header,{hash:h,number:n,now:observedAt,
    maxFutureSeconds:0,maxAgeSeconds:3600});
  const a=check(earlier,height,expected[0]),b=check(child,height+1,expected[1]);
  const t=check(tip,state.height,state.hash);
  assert.equal(t.stateRoot,state.stateRoot);
  assert(a.timestamp<b.timestamp&&b.timestamp<t.timestamp&&b.parentHash===a.hash);
  return expected;
}

export async function executionLink(state,tip,earlier,child,proof,observedAt){
  const expected=await javascriptExecution(state,tip,earlier,child,proof,observedAt);
  const go=independentExecution(state,tip,earlier,child,proof);
  assert.deepEqual(go,expected);
  return {height:Number(earlier.number),hash:go[0],nextHash:go[1]};
}

// The second reader receives no prior answer from the first reader.
export function independentExecution(state,tip,earlier,child,proof){
  offline();
  const height=Number(earlier.number);
  const input=encode({finalHash:state.hash,final:tip,earlier,next:child,height,proof});
  assert(input.length<=1048576);
  const go=decode(execFileSync('go',['run','-mod=readonly',file('../lineage.go'),'--observed-execution'],{
    cwd:file('../../geth/'),timeout:90000,killSignal:'SIGKILL',input,maxBuffer:2048,
    stdio:['pipe','pipe','pipe'],
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}
  }));
  return go;
}

const pins=Object.freeze({
  earlier:'5e07a7e08de75b979c2f2c818e5ee7d3a7a2a4086aa3848e99a808992a2d9115',
  publicnode:'483e859e2a5d9225672e71988f0a9f43d73463160349d4919f2af2e8dd5b294c',
  lodestar:'b08021815f2d7650081d643a236e03b5f4c7ec6a5bd561254d8887ff5c726c26'
});
export function readLater(label){
  assert(Object.hasOwn(pins,label));
  const b=readPoint(file(label==='earlier'?'rejoin/reference.json':'first-evidence/'+label+'-later.json'));
  assert.equal(hash(b),pins[label]);
  return decode(b);
}

export async function verifyHistoryRow(value,label,previous,bootstrap){
  offline();
  const {packet:p,blocks,next,began,end}=value;
  const saved=original();
  assert(value.scope==='HISTORICAL_DESCENDANT_ONLY'&&value.chain===chain&&p.label===label);
  assert(p.schema==='caw/sepolia/window-linked-hold/1');
  assert(uint(began)&&uint(end)&&began-15>saved.cutoff&&began<=p.began&&p.end<=end&&end-began<=90);
  assert(end<=saved.cutoff+600);
  const timing=chronology(p,label,saved.first,saved.firstAt,15,end,'public-example');
  assert([11918816,11918848].includes(timing.slot)&&age(timing.slot,began,end,15));
  const base=bootstrapPin(bootstrap);
  assert.equal(previous.root,base.root);assert.equal(previous.slot,base.slot);
  const signed=linkedFromStart(previous,bootstrap,p);
  const {signatureSlot,participants,...state}=signed;
  assert.equal(signed.slot,timing.slot);
  const final=bootstrapPin(p.tip);
  assert.equal(final.slot,state.slot);assert.equal(final.root,state.root);
  assert.deepEqual(bootstrap.data.current_sync_committee,p.tip.data.current_sync_committee);
  const tip={finalizedSlot:state.slot,executionHash:state.hash,stateRoot:state.stateRoot};
  const anchors=await reopenWindow(tip,p.proof,saved.first);
  assert.deepEqual(gethRows(p,signed),anchors);
  const {block}=readSaved('execution');
  const path=await executionLink(state,p.execution,block,next,blocks,end);
  assert.equal(path.hash,saved.later.hash);
  assert.equal(path.height,saved.later.height);
  return {state,path,anchors,signatureSlot,participants};
}

export async function corroborate(){
  offline();
  const initial=original(),material=historicalMaterial();
  const local=await historicalLink(material);
  const retained=reproduceFirst(),{slot,root}=retained.first;
  assert.equal(retained.rotations,2);
  const {bootstrap}=readLater('earlier');
  const routes=[];
  for(const label of ['publicnode','lodestar']){
    routes.push(await verifyHistoryRow(readLater(label),label,{slot,root},bootstrap));
  }
  const [a,b]=routes;
  for(const k of ['state','path','anchors'])assert.deepEqual(a[k],b[k]);
  const overlap=a.anchors.filter(r=>local.positions.some(p=>p.lookup===r.slot));
  assert.equal(overlap.length,4-(a.state.slot-initial.returnSlot)/32);
  for(const row of overlap){
    const old=local.positions.find(r=>r.lookup===row.slot);
    assert.equal(old.root,row.root);
  }
  assert.deepEqual(initial.first,local.first);
  offline();
  return {scope:'POST_CUTOFF_SIGNED_HISTORY_ONLY',originalOutcome:initial.originalOutcome,
    first:local.first,execution:a.path,signedState:a.state,priorSlot:slot,
    priorRotations:retained.rotations,signatures:routes.map(r=>r.signatureSlot),
    participants:routes.map(r=>r.participants),originalCompleted:false,externalConfirmations:0,
    independentCustody:false,initialTrustEstablished:false,timestampAuthenticated:false,
    originalFailureCauseKnown:false,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(await corroborate()));
  }catch{
    console.error('INCOMPLETE. No corroborating signed history.');
    process.exitCode=2;
  }
}
