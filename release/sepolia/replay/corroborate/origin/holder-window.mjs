// Reopen a different reader's two occupied beacon slots and finalized
// execution block directly under a later, signed Sepolia state. A message
// sender and its date still need authenticating outside the archive.
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {fields} from '../../beacon/header.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {proveSlots,word} from '../../../observer/state.mjs';
import {publicReader} from '../../../pilot/funding.mjs';
import {snapshot} from '../../independent/acquire.mjs';
import {decode} from '../../independent/anchor.mjs';
import {open,store,encode,hash,digest,beacon,stamp,clock} from './collect.mjs';
import {resume,parse,reading} from '../continue.mjs';

const history='0x0000f90827f1c53a10cb7a02335b175320002935';
const histCode='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const roots='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const rootsCode='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const schema='caw/sepolia/holder-window/1',network=11155111,span=8191;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const providers=['publicnode','tenderly'];

export function reference(peer){
  assert(fields(peer,'network slot root finalized signedRoot height hash checkpoint')&&
    peer.network===network&&[peer.slot,peer.finalized,peer.height].every(positive)&&
    peer.slot%32===0&&peer.finalized===peer.slot+64&&peer.finalized<1e9&&
    peer.height<1e9&&[peer.root,peer.signedRoot,peer.hash].every(beacon)&&
    digest(peer.checkpoint)&&new Set([peer.root,peer.signedRoot,peer.hash,'0x'+peer.checkpoint]).size===4,
    'different holder statement required');
  return peer;
}

export function selection(peer,head,expected,now){
  reference(peer);
  assert(beacon(expected)&&positive(now),'external header');
  const h=verifySepoliaHeader(head,{hash:expected,now,maxAgeSeconds:now,maxFutureSeconds:0});
  const slot=(h.timestamp-stamp(0))/12+1;
  assert(positive(slot)&&slot%32===0&&h.profile==='amsterdam-23'&&
    slot>peer.finalized+1&&slot-peer.slot<=span&&h.number>peer.height&&h.number-peer.height<=span,
    'outside both retained windows');
  const seconds=[stamp(peer.slot+1),stamp(peer.finalized+1)];
  const positions=seconds.map(x=>x%span);
  assert(new Set(positions).size===2,'ring overlap');
  return {slot,header:h.hash,height:h.number,stateRoot:h.stateRoot,
    blocks:[word(peer.height%span)],roots:positions.flatMap(i=>[word(i),word(i+span)]),
    seconds,expires:stamp(slot)+3600};
}

export async function verifyWindow(peer,head,expected,row,now,live){
  const s=selection(peer,head,expected,now);
  assert(typeof live==='boolean'&&fields(row,'schema network holder header at sources')&&
    row.schema===schema&&row.network===network&&row.holder===hash(encode(peer))&&row.header===expected&&
    positive(row.at)&&row.at>=stamp(s.slot)&&row.at<=now&&row.at<s.expires&&
    (!live||now<s.expires)&&Array.isArray(row.sources)&&row.sources.length===2,'window, time or holder');
  const tip={executionHash:s.header,stateRoot:s.stateRoot};
  let first;
  for(const [i,r] of row.sources.entries()){
    assert(fields(r,'provider blocks roots')&&r.provider===providers[i],'source order');
    const b=await proveSlots(tip,async()=>r.blocks,history,histCode,s.blocks);
    const v=await proveSlots(tip,async()=>r.roots,roots,rootsCode,s.roots);
    assert.equal(word(b(s.blocks[0])),peer.hash,'execution mismatch');
    for(const j of [0,1]){
      assert.equal(v(s.roots[2*j]),BigInt(s.seconds[j]),'missing occupied successor');
      assert.equal(word(v(s.roots[2*j+1])),j?peer.signedRoot:peer.root,'beacon mismatch');
    }
    const pair=[r.blocks.storageHash,r.roots.storageHash];
    if(i)assert.deepEqual(pair,first,'storage root disagreement');
    first=pair;
  }
  return s;
}

// Acquisition only. The selected header hash is supplied by the caller and
// must already be known. Verification later derives it from the full replay.
export async function acquire(peer,head,expected){
  const at=clock(),s=selection(peer,head,expected,at);
  assert(at>=stamp(s.slot)&&at<s.expires,'stale reference');
  const point={blockHash:s.header,requireCanonical:true};
  const sources=await Promise.all(providers.map(async provider=>{
    const read=publicReader(provider);
    assert.equal(await read('eth_chainId',[]),'0xaa36a7','network');
    const blocks=await read('eth_getProof',[history,s.blocks,point]);
    const rootsProof=await read('eth_getProof',[roots,s.roots,point]);
    return {provider,blocks,roots:rootsProof};
  }));
  const record={schema,network,holder:hash(encode(peer)),header:s.header,at:clock(),sources};
  assert(record.at>=at&&record.at-at<=120,'acquisition clock');
  await verifyWindow(peer,head,expected,record,clock(),true);
  return record;
}

export function withGeth(peer,head,row,s){
  const url=x=>fileURLToPath(new URL(x,import.meta.url));
  const check=decode(execFileSync('go',['run','-mod=readonly',url('../lineage.go'),'--held-window'],{
    cwd:url('../../geth/'),input:encode({parent:s.header,head,peer,sources:row.sources}),
    env:{...process.env,GOFLAGS:'',GOWORK:'off',GOPROXY:'off',CGO_ENABLED:'0',GOTOOLCHAIN:'local'},
    timeout:180000,killSignal:'SIGKILL',maxBuffer:65536,stdio:['pipe','pipe','pipe']
  }));
  assert.deepEqual(check,{slot:s.slot,header:s.header,height:s.height,stateRoot:s.stateRoot,
    timestampWords:2,verifiedRoots:3},'readers disagree');
  return check;
}


// A receipt for the bytes is a caller assertion, never an identity proof.
// Keep acquisition, verification and the wall-clock decision separate.
export function order(peer,received,error,s,row,now,live){
  assert(positive(received)&&positive(error)&&error<=60&&positive(now)&&
    received-error>stamp(peer.finalized)&&received+error<stamp(s.slot)&&
    row.at-error>=stamp(s.slot)&&row.at+error<s.expires&&row.at<=now&&
    (!live||now+error<s.expires),'unordered, stale or overlapping observation');
}
export function joinReplay(peer,received,error,s,row,report,started,now,live){
  assert(now>=started&&typeof live==='boolean','clock regression');
  order(peer,received,error,s,row,now,live);
  const ref=reading(report,now),last=report.additional.at(-1);
  const delta=Math.floor(last.signatureSlot/8192)-Math.floor(last.priorSignedSlot/8192);
  assert(report.network===network&&report.scope===(live?'RECENT_RELATIVE_TO_CALLER_ROOT':'HISTORICAL_ONLY')&&
    last.slot===s.slot&&last.signedSlot>=s.slot&&last.signatureSlot>last.signedSlot&&
    last.signatureSlot<1e9&&last.participants>=342&&last.participants<=512&&
    last.checkpoint===report.latest.checkpoint&&last.checkpoint!==peer.checkpoint&&
    last.rotations===delta&&delta>=0&&delta<=4&&last.observedAt===report.latest.observedAt&&
    last.observedAt<=row.at&&ref.hash===s.header&&ref.stateRoot===s.stateRoot&&
    ref.height===s.height&&ref.timestamp===stamp(s.slot)-12,'different authenticated execution state');
  return {schema:'caw/sepolia/holder-result/1',network,
    scope:live?'RECENT_RELATIVE_TO_SUPPLIED_ROOTS':'HISTORICAL_ONLY',received,error,
    refSlot:peer.slot,refRoot:peer.root,refFinalized:peer.finalized,refSignedRoot:peer.signedRoot,
    refHeight:peer.height,refHash:peer.hash,
    head:last,execution:ref,expiresExclusive:s.expires-error,
    checkedAt:live?now:null,checkpoints:report.checkpoints,
    independentReaders:['javascript','go-ethereum'],storageProofs:4,wordsPerReaderPerProvider:5,
    sourceIdentityProved:false,independentCustody:false,initialTrustEstablished:false,
    earlierFileContentsVerified:false,publicTransactions:false,fundedDeployment:false};
}

function seconds(x){
  assert(typeof x==='string'&&/^[1-9][0-9]{0,9}$/.test(x),'integer seconds');
  return Number(x);
}
function header(dir){
  const link=decode(snapshot(join(dir,'checkpoint/pki/link.json'),1<<20));
  assert(Array.isArray(link.headers)&&link.headers.length,'execution headers');
  return link.headers[0];
}
export async function check(args){
  const [op,file,pin,date,margin,proof,proofPin,sep,...argv]=args,started=clock();
  const peer=reference(open(file,pin,1024));
  if(op==='--online'){
    // --online PEER PIN DIR EXECUTION_HASH NEW_OUTPUT
    assert(args.length===6,'acquisition arguments');
    const head=header(date),data=await acquire(peer,head,margin);
    withGeth(peer,head,data,selection(peer,head,margin,clock()));
    return {scope:'ACQUISITION_ONLY',sha256:store(proof,encode(data)),at:data.at};
  }
  const live=op==='current';
  assert((live||op==='historical')&&sep==='--'&&argv[0]===(live?'current':'verify'),
    'offline verification only');
  const received=seconds(date),error=seconds(margin);
  const endpoint=parse(argv).steps.at(-1),head=header(endpoint.dir);
  const row=open(proof,proofPin);
  const s=await verifyWindow(peer,head,row.header,row,started,live);
  order(peer,received,error,s,row,started,live);
  withGeth(peer,head,row,s);
  const report=await resume(argv);
  const result=joinReplay(peer,received,error,s,row,report,started,clock(),live);
  assert(result.head.checkpoint===endpoint.pin&&result.head.proof===endpoint.storage,'head fingerprint');
  return {...result,referenceSha256:pin,proofSha256:proofPin};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  check(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check independently held reference, clock, history and paired proof files.');
    process.exitCode=1;
  });
}
