// Anchor an earlier signed point using only the *new* state. The historical
// account from the body witness need not remain in an RPC server's proof window.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {route,selector} from './route.mjs';
import {checkedAdvance} from './advance.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {publicReader} from '../../pilot/funding.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';

const genesis=1655733600,span=8191,clock=()=>Math.floor(Date.now()/1000);
const history='0x0000f90827f1c53a10cb7a02335b175320002935';
const histCode='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const beacon='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const beaconCode='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=x=>Buffer.from(JSON.stringify(x)+'\n');
const quantity=n=>'0x'+n.toString(16);
const path=f=>fileURLToPath(new URL(f,import.meta.url));

function selection(reopened) {
  const [prior,current]=reopened.chain.slice(-2);
  assert.equal(current.prior.root,prior.signedRoot);
  assert.equal(current.prior.slot,prior.signedSlot);
  assert.equal(current.priorRoute.length,2,'one execution history window required');
  const [height,child]=current.priorRoute;
  const t=genesis+12*(prior.signedSlot+1);
  assert(height===current.execution&&height>child&&height-child<=span,'block window');
  assert(current.checkpoint>prior.signedSlot+1&&current.checkpoint-prior.signedSlot<=span,'beacon window');
  return {prior,current,height,child,t,selector:quantity(height),
    historyKeys:[word(child%span)],beaconKeys:[word(t%span),word(t%span+span)]};
}
function headers(folder,s){
  const link=decode(snapshot(join(folder,'checkpoint','pki','link.json')));
  assert.equal(link.headers.length,2);
  const [head,prior]=link.headers;
  const now=clock();
  const inspect=(h,n,d)=>verifySepoliaHeader(h,{number:n,hash:d,now,maxAgeSeconds:now,maxFutureSeconds:0});
  const current=inspect(head,s.height,s.current.parentHash);
  assert.equal(current.timestamp,genesis+12*(s.current.checkpoint-1));
  const child=inspect(prior,s.child,prior.hash);
  assert.equal(child.timestamp,s.t);
  assert.equal(prior.parentBeaconBlockRoot,s.prior.signedRoot);
  return {head,prior,tip:{stateRoot:current.stateRoot,executionHash:s.current.parentHash}};
}
async function obtain(s,expected){
  const {schema,providers:policy}=expected;
  const atBlock=selector(s,expected);
  const at=clock();
  const sources=await Promise.all(policy.map(async provider=>{
    const read=publicReader(provider);
    try{
      assert.equal(await read('eth_chainId',[]),'0xaa36a7');
      const blocks=await read('eth_getProof',[history,s.historyKeys,atBlock]);
      const roots=await read('eth_getProof',[beacon,s.beaconKeys,atBlock]);
      return {provider,blocks,roots};
    }catch(e){throw Error(provider+' / '+e.message)}
  }));
  return {schema,at,fingerprint:s.current.fingerprint,sources};
}
function bridgeInput(s,h,record) {
  return {older:{slot:s.prior.signedSlot,root:s.prior.signedRoot},checkpoint:s.current.checkpoint,
    parent:s.current.parentHash,head:h.head,earlier:h.prior,sources:record.sources};
}
function crossCheck(s,h,record,expected) {
  const input=json(bridgeInput(s,h,record));
  const raw=execFileSync('go',['run','-mod=readonly',path('lineage.go'),expected.mode],{
    cwd:path('../geth/'),input,timeout:180000,killSignal:'SIGKILL',
    maxBuffer:65536,stdio:['pipe','pipe','pipe'],env:{...process.env,GOFLAGS:'',
      GOWORK:'off',GOPROXY:'off',CGO_ENABLED:'0',GOTOOLCHAIN:'local'}});
  assert.deepEqual(decode(raw),{height:s.height,stateRoot:h.tip.stateRoot,child:s.child,
    childHash:h.prior.hash,timestamp:s.t,beacon:s.prior.signedRoot},'second window reader');
}
async function compare(s,h,record,expected){
  const {providers:policy,schema}=expected;
  assert.equal(record.schema,schema);
  assert.equal(record.fingerprint,s.current.fingerprint);
  assert(Number.isSafeInteger(record.at)&&record.at>=s.current.observedAt&&record.at<=clock()&&
    record.at<=genesis+12*s.current.checkpoint+3600,'observation time');
  assert.deepEqual(record.sources.map(x=>x.provider),policy,'two prescribed sources');
  const ends=[];
  for(const {blocks,roots} of record.sources){
    const bh=await proveSlots(h.tip,()=>blocks,history,histCode,s.historyKeys);
    const br=await proveSlots(h.tip,()=>roots,beacon,beaconCode,s.beaconKeys);
    const hash=word(bh(s.historyKeys[0]));
    assert.equal(hash,h.prior.hash,'adjacent execution hash');
    assert.equal(br(s.beaconKeys[0]),BigInt(s.t),'adjacent timestamp');
    assert.equal(word(br(s.beaconKeys[1])),s.prior.signedRoot,'earlier signed root');
    ends.push({child:hash,beacon:s.prior.signedRoot,historyStorage:blocks.storageHash,beaconStorage:roots.storageHash});
  }
  assert.deepEqual(ends[0],ends[1]);
  crossCheck(s,h,record,expected);
  return {schema,checkpoint:s.current.fingerprint,slot:s.current.checkpoint,observedAt:record.at,
    header:s.current.parentHash,height:s.height,stateRoot:h.tip.stateRoot,
    earlierSlot:s.prior.signedSlot,earlierRoot:s.prior.signedRoot,child:s.child,
    childHash:h.prior.hash,timestamp:s.t,proofs:4,storageWordsPerSource:3,providers:policy,
    previousStateQueries:0,readersAgree:true,priorCustodyProved:false,offlineProofOfTLS:false,
    initialTrustEstablished:false,publicTransactions:false};
}

export async function windowProof(argv,alternateFrom){
  return (await checkedWindow(argv,alternateFrom)).report;
}

// A continuation needs the exact signed observation behind the proved window.
// Do not infer the signed head from the (sometimes earlier) agreed checkpoint.
export async function checkedWindow(argv,alternateFrom){
  const [mode,...args]=argv;
  assert(['--online','verify','current'].includes(mode));
  const live=mode==='--online';
  const digest=live?null:args.shift();
  assert(live||/^[0-9a-f]{64}$/.test(digest));
  const {report:reopened,last,lastPath}=await checkedAdvance([mode,...args],alternateFrom);
  const expected=route(reopened.chain.length,alternateFrom);
  const dir=live?args[2]:args.at(-2);
  const report=await provePair(mode,dir,reopened.chain.slice(-2),expected,digest);
  return {report,last,lastPath};
}

// Both signed observations must already have been verified in this process.
// This helper checks only their storage relationship. It cannot authorize a tip.
export async function provePair(mode,dir,chain,expected,digest){
  assert(['--online','verify','current'].includes(mode)&&chain.length===2);
  const live=mode==='--online',file=join(dir,'window.json');
  const s=selection({chain}),h=headers(dir,s);
  const raw=live?json(await obtain(s,expected)):snapshot(file);
  assert(raw.length<=(1<<20));
  if(!live)assert.equal(sha(raw),digest,'outside storage fingerprint');
  const out=await compare(s,h,decode(raw),expected);
  if(live){
    assert(clock()-(genesis+12*s.current.checkpoint)<=3600,'repeat with a fresh observation');
    writeFileSync(file,raw,{mode:0o600,flag:'wx',flush:true});
  }
  return {...out,scope:mode==='verify'?'HISTORICAL_ONLY':'RECENT_RELATIVE_TO_CALLER_ROOT',proofSha256:sha(raw)};
}

// Check every stored state bridge in the suffix, including the intermediate
// ones, under a single independently reopened consensus lineage. Callers
// supply the expected number and order of checkpoints, and every fingerprint.
export async function retainedWindows(argv,alternateFrom){
  return (await checkedWindows(argv,alternateFrom)).report;
}

// Supply the original operator policy and last verified leaf only after
// all required state links pass the same tests as the public reader.
export async function checkedWindows(argv,alternateFrom){
  const [mode,source,history,start,startPin,next,nextPin,...suffix]=argv;
  assert(mode==='verify'||mode==='current','offline verification only');
  assert(suffix.length===6||suffix.length===9,'two or three consecutive proof triples');
  const steps=[],seen=new Set(),pairs=[start,startPin,next,nextPin];
  for(let i=0;i<suffix.length;i+=3){
    const [folder,pin,digest]=suffix.slice(i,i+3);
    assert(typeof folder==='string'&&folder&&/^[0-9a-f]{64}$/.test(digest)&&!seen.has(digest),
      'a distinct proof fingerprint for each step');
    seen.add(digest);
    pairs.push(folder,pin);
    // Capture the exact bytes now. No second read after consensus verification.
    const raw=snapshot(join(folder,'window.json'));
    assert.equal(sha(raw),digest,'outside storage fingerprint');
    steps.push({folder,pin,digest,raw});
  }
  const context=await checkedAdvance([mode,source,history,...pairs],alternateFrom);
  const lineage=context.report;
  assert.equal(lineage.chain.length,steps.length+2);
  const windows=[];
  for(const [i,{folder,pin,digest,raw}] of steps.entries()){
    const s=selection({chain:lineage.chain.slice(i+1,i+3)});
    assert.equal(s.current.fingerprint,pin);
    const row=await compare(s,headers(folder,s),decode(raw),route(i+3,alternateFrom));
    if(i)assert.equal(row.earlierSlot,windows[i-1].slot,'consecutive state links');
    windows.push({...row,proofSha256:digest});
  }
  if(mode==='current'){
    const age=clock()-(genesis+12*windows.at(-1).slot);
    assert(age>=0&&age<=3600,'new observation required');
  }
  const report={schema:'caw/sepolia/retained-windows/1',scope:lineage.scope,
    checkpoints:lineage.chain.length,latestFingerprint:lineage.latestFingerprint,
    olderLinksHistorical:true,windows,initialTrustEstablished:false,
    distinctOperatorsProved:false,fundedDeployment:false,publicTransactions:false};
  const {original,last,lastPath}=context;
  return {report,original,last,lastPath};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  windowProof(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{
    console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,150));
    process.exitCode=1;
  });
}
