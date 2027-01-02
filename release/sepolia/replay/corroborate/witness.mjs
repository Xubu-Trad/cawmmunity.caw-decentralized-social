// A human-chosen prior root is an input, never read from the recovery packet.
// The live command reads public consensus and execution endpoints. No key or wallet.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {acquire,external} from '../diverse/checkpoint.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';
import {snapshot,source} from '../independent/acquire.mjs';
import {read} from '../../observer/transport.mjs';
import {startCommittee} from '../../observer/finality.mjs';

const now=()=>Math.floor(Date.now()/1000);
const period=slot=>Math.floor(slot/8192);
const genesis=1655733600;
// Additional groups extend the locked 1102..1439 history. Each update is
// still checked in order by Go. This does not widen the four-period jump,
// change initial trust, or accept a partial batch.
const historyStop=1440,extraCap=20;
export function recentGroups(selected){
  assert(Number.isSafeInteger(selected)&&selected>=historyStop&&
    selected<=historyStop+extraCap,'historical coverage');
  const out=[];
  for(let start=historyStop;start<selected;start+=10)
    out.push({start,count:Math.min(10,selected-start)});
  return out;
}
const slotTime=slot=>genesis+12*slot;
// Local admission rule. Even the earliest time allowed by the observer's
// uncertainty must be in or after the signing slot. The receipt or a later
// storage proof cannot stand in for the time the signed update was observed.
export function signatureObserved(slot,at,error){
  return Number.isSafeInteger(slot)&&slot>0&&Number.isSafeInteger(slotTime(slot))&&
    Number.isSafeInteger(at)&&Number.isSafeInteger(error)&&error>=1&&error<=60&&
    at-error>=slotTime(slot);
}
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=v=>Buffer.from(JSON.stringify(v)+'\n');
const hash=s=>typeof s==='string' && /^0x[0-9a-f]{64}$/.test(s);
const fingerprint=s=>typeof s==='string' && /^[0-9a-f]{64}$/.test(s);
const readJson=(file,max=1<<20)=>decode(snapshot(file,max));
const save=(file,x)=>writeFileSync(file,bytes(x),{flag:'wx',mode:0o600,flush:true});
const schema='caw/sepolia/dual-path/1';

function policy(path){
  const p=readJson(path,4096);
  assert(p.network===11155111 && hash(p.root) && p.slot%32===0 &&
    Number.isSafeInteger(p.slot) && p.slot>=353024*32 && p.slot<2**30 &&
    Number.isSafeInteger(p.child) && p.child>0 && p.child<2**40,'prior checkpoint');
  assert(Array.isArray(p.authorities) && p.authorities.length===3 &&
    p.authorities.every(x=>fingerprint(x.spkiSha256)),'chosen TLS pins');
  const urls=[...p.authorities.map(x=>x.origin),p.consensus,p.execution,p.archive];
  assert.equal(new Set(urls.map(source)).size,6);
  return p;
}

// The best period update sometimes precedes the operator's root. Verify that
// the exact SAME set of 512 keys is proved by each header. Only the next-key
// proof may travel back inside a period. Never choose that old header as a tip.
export function rotate(p,start,steps,at) {
  let active=startCommittee(p.root,start);
  assert.equal(active.base,p.slot,'prior slot');
  assert(Array.isArray(steps) && steps.length<=4,'bounded rotation');
  const rotations=[];
  for(const [i,{update,bridge}] of steps.entries()){
    const fin=Number(update.data.finalized_header.beacon.slot);
    if(i===0 && fin<p.slot){
      assert(bridge && period(fin)===period(p.slot),'bridge required within original period');
      assert.deepEqual(bridge.bootstrap.data.current_sync_committee,start.data.current_sync_committee,'other keys');
      active=startCommittee(bridge.root,bridge.bootstrap);
      assert.equal(active.base,fin,'wrong bridge slot');
    }else assert.equal(bridge,null,'superfluous bridge');
    const {next,rotation}=active.advance(update,at);
    assert.equal(rotation.from,period(p.slot)+i);
    if(bridge)assert.equal(rotation.finalizedRoot,bridge.root,'bridge not finalized');
    rotations.push(rotation);
    active=next;
  }
  return {active,rotations};
}

async function observe(p,dir,attestation) {
  const prefix=p.consensus+'/eth/v1/beacon/';
  // A rejected or incomplete proof never becomes an accepted observation.
  // Share one bounded rate-limit budget across the reads in this collection.
  const opened=now();
  let delays=0;
  async function fetchRecord(what,url,body){
    for(;;){
      try{return await read(url,body)}
      catch(e){
        if(e.message!=='Provider returned 429'||delays>=2)
          throw Error(what+' / '+e.message);
        const wait=[20000,40000][delays++];
        if(now()+wait/1000-opened>240)throw Error(what+' / retry window');
        await pause(wait);
      }
    }
  }
  const consensus=path=>fetchRecord('beacon '+path.split('/').slice(0,2).join('/').split('?')[0],prefix+path);
  const bootstrap=root=>consensus('light_client/bootstrap/'+root);
  let id=0;
  async function rpc(method,params){
    const reply=await fetchRecord('execution '+method,p.execution,{jsonrpc:'2.0',id:++id,method,params});
    assert(reply.id===id && reply.jsonrpc==='2.0' && reply.result && !reply.error,method);
    return reply.result;
  }
  const head=async root=>{
    const {transactions,uncles,size,totalDifficulty,withdrawals,...header}=
      await rpc('eth_getBlockByHash',[root,false]);
    return header;
  };
  const [start,tip,network]=await Promise.all([
    bootstrap(p.root),consensus('light_client/finality_update'),rpc('eth_chainId',[])]);
  assert.equal(network,'0xaa36a7');
  const steps=[],preceding=[];
  const last=period(Number(tip.data.signature_slot)),first=period(p.slot);
  assert(last>=first && last-first<=4,'checkpoint outside rotation window');
  for(const {start:j,count} of recentGroups(first)){
    const group=await consensus('light_client/updates?start_period='+j+'&count='+count);
    assert(Array.isArray(group) && group.length===count,'period coverage');
    for(const [i,step] of group.entries())
      assert.equal(period(Number(step.data.signature_slot)),j+i,'recent period order');
    preceding.push(...group);
  }
  for(let j=first;j<last;j++) {
    const list=await consensus('light_client/updates?start_period='+j+'&count=1');
    assert(Array.isArray(list) && list.length===1);
    const update=list[0],fin=Number(update.data.finalized_header.beacon.slot);
    let bridge=null;
    if(j===first && fin<p.slot){
      const response=await consensus('headers/'+fin);
      const root=response.data.root;
      assert(hash(root));
      bridge={root,bootstrap:await bootstrap(root)};
    }
    steps.push({update,bridge});
  }
  const execution=await head(tip.data.finalized_header.execution_block_hash);
  const time=now();
  const {active}=rotate(p,start,steps,time);
  const proof=active.verify(tip,execution,time);
  assert(proof.finalizedSlot>=attestation.checkpoint && proof.finalizedSlot>p.slot,'old signed tip');
  // The provider agreement normally trails the signed tip by two epochs.
  // Prove that exact earlier root with EIP-4788 under the newer state.
  const follow=join(dir,'follow.json');
  if(proof.finalizedSlot>attestation.checkpoint){
    const parent=readJson(join(dir,'pki/link.json')).headers[0];
    const child=Number(parent.number)+2;
    execFileSync(process.execPath,[realpathSync(fileURLToPath(new URL('../independent/anchor.mjs',import.meta.url))),
      'collect',proof.finalizedBeaconRoot,proof.executionHash,follow,p.consensus,p.execution,
      String(attestation.checkpoint),String(child),String(child+1)],
      {timeout:135000,stdio:['ignore','pipe','pipe'],maxBuffer:65536});
  }
  const record={schema,policy:sha(bytes(p)),time,external:attestation.externalFingerprint,
    follow:proof.finalizedSlot===attestation.checkpoint?null:sha(snapshot(follow)),
    start,steps,tip,execution,...(preceding.length?{preceding}:{})};
  save(join(dir,'witness.json'),record);
  return sha(bytes(record));
}

// An independent implementation rechecks the same signed tip, starting at
// the checkpoint compiled into the pinned Go client. There is no Go program,
// path to execute, URL, shell command or public key supplied by the packet.
async function corroborate(dir,record,javascript,checkBinding) {
  const locked=snapshot(fileURLToPath(new URL('../checkpoint-cases/periods.sha256',import.meta.url)),8192);
  assert.equal(sha(locked),'9fa0cae359f3f066b277e2db4e0d7fb14799049a9458a4272eb1eb7745f9be05','history manifest');
  const manifest=new Map(locked.toString().trim().split('\n').map(row=>row.split('  ').reverse()));
  const rotations=dir.startsWith('rotations-v1:')?(await import('./stitch.mjs')).reopen(dir):null;
  const checked=rotations?.checked??(name=>{
    const data=snapshot(join(dir,name));
    assert.equal(sha(data),manifest.get(name),'history file '+name);
    return data;
  });
  const base=decode(checked('base.json'));
  const history=[base.data],segments=[];
  const first=period(Number(base.data.header.beacon.slot));
  const stop=historyStop,selected=period(Number(record.start.data.header.beacon.slot));
  const extra=record.preceding ?? [];
  recentGroups(selected);
  assert(first===1102 && Array.isArray(extra) &&
    extra.length===selected-stop,'unsupported historical range');
  for(let n=first;n<stop;n+=10) {
    const data=checked(n+'.json');
    const group=decode(data);
    assert(Array.isArray(group) && group.length===Math.min(10,stop-n),'incomplete period group');
    for(const [i,step] of group.entries()){
      assert(period(Number(step.data.signature_slot))===n+i,'period order');
      history.push(step.data);
    }
    segments.push(sha(data));
  }
  for(const [i,step] of extra.entries()){
    assert.equal(period(Number(step.data.signature_slot)),stop+i,'recent period order');
    history.push(step.data);
  }
  for(const entry of record.steps)history.push(entry.update.data);
  history.push(record.tip.data);
  const input=Buffer.concat(history.map(bytes));
  assert(input.length<32*1024*1024,'history bound');
  const cwd=fileURLToPath(new URL('../onboard/chain/',import.meta.url));
  const result=decode(execFileSync('go',['run','-mod=readonly','.'],{cwd,input,timeout:170000,
    stdio:['pipe','pipe','pipe'],maxBuffer:65536,env:{...process.env,GOTOOLCHAIN:'local',
      GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
  assert.equal(result.Beacon,javascript.finalizedBeaconRoot,'signed roots');
  assert.equal(result.Slot,javascript.finalizedSlot,'slots');
  assert.equal(result.SignatureSlot,javascript.signatureSlot,'signature slots');
  assert.equal(result.Participants,javascript.participants,'signer counts');
  assert.equal(result.Rotations,history.length-2,'rotations');
  checkBinding(result);
  return {start:result.Start,root:result.Source,periods:result.Rotations,
    ...(rotations?{alternateHistory:rotations.manifest,committees:rotations.committees}:{}),
    minParticipants:result.MinParticipants,segments:segments.length,historyInput:sha(input)};
}


// Check the raw consensus-to-execution evidence again. The independently
// verified tip is the only later root sent in as a trust input. No JS header
// hashes, expected node values or routing decisions are used to build a path.
function binding(prior,r,sub,live,x,signed,root,tail){
  const check=(name,pin)=>{
    const b=snapshot(name);
    assert.equal(sha(b),pin,'link changed');
    return decode(b);
  };
  const receipt=check(join(sub,'receipt.json'),live.receiptSha256);
  const link=check(join(sub,'link.json'),receipt.linkSha256);
  const input=bytes({
    prior:{slot:prior.slot,root:prior.root},child:prior.child,
    signed:{slot:root.Slot,root:root.Beacon},start:r.start.data.header,
    tip:r.tip.data.finalized_header,execution:r.execution,link,
    carry:tail?check(tail.file,r.follow):null
  });
  const path=f=>fileURLToPath(new URL(f,import.meta.url));
  const got=decode(execFileSync('go',['run','-mod=readonly',path('lineage.go'),'--consensus'],{
    cwd:path('../geth/'),input,timeout:180000,maxBuffer:65536,killSignal:'SIGKILL',
    stdio:['pipe','pipe','pipe'],env:{...process.env,GOPROXY:'off',GOFLAGS:'',
    GOWORK:'off',CGO_ENABLED:'0',GOTOOLCHAIN:'local'}}));
  const expected=item=>({slot:item.checkpoint,root:item.beacon,parent:item.execution,
    route:item.route,neighbor:item.blocks[item.route.at(-1)+1]});
  assert.deepEqual(got,{link:expected(x),carry:tail?expected(tail.proof):null,
    signedHeight:signed.executionBlock,signedParent:signed.executionHash},'independent execution binding');
}

async function checkedWitness(dir,policyPath,fingerprintFromOutside) {
  const p=policy(policyPath);
  const file=snapshot(join(dir,'witness.json'),3<<20);
  assert(fingerprint(fingerprintFromOutside) && sha(file)===fingerprintFromOutside,'separate fingerprint');
  const r=decode(file);
  assert(r.schema===schema && r.policy===sha(bytes(p)) && fingerprint(r.external),'operator policy');
  const start=startCommittee(p.root,r.start);
  assert.equal(start.base,p.slot,'prior root and slot');
  const sub=join(dir,'pki');
  const x=await external(sub,r.external);
  const live=readJson(join(sub,'external.json'),32768);
  assert.equal(sha(bytes(live)),r.external,'external record');
  for(const field of ['authorities','execution','consensus','archive'])assert.deepEqual(live[field],p[field],field);
  assert(readJson(join(sub,'link.json')).slot===p.slot && x.startingRoot===p.root && x.route.at(-1)===p.child && p.slot<x.checkpoint &&
    x.blocks[p.child+1] && x.checkpoint-p.slot<=4*8192,'wrong prior ancestry');
  assert(Number.isSafeInteger(r.time) && r.time>=live.at && r.time<=now() &&
    r.time-live.at<=300 && r.time-slotTime(x.checkpoint)<=3600,'collection time');
  const {active,rotations}=rotate(p,r.start,r.steps,r.time);
  const signed=active.verify(r.tip,r.execution,r.time);
  assert(signed.finalizedSlot>=x.checkpoint && signed.finalizedSlot>p.slot &&
    signed.finalizedSlot%32===0,'finalized epoch order');
  const trace=[];
  let carry=null;
  if(signed.finalizedSlot===x.checkpoint){
    assert(r.follow===null && signed.finalizedBeaconRoot===x.beacon &&
      signed.executionHash===x.execution,'checkpoint does not match signed tip');
  }else{
    const tail=join(dir,'follow.json');
    assert(fingerprint(r.follow) && sha(snapshot(tail))===r.follow,'carry fingerprint');
    const link=await verifyLink(signed.finalizedBeaconRoot,signed.executionHash,tail);
    assert(link.startingRoot===x.beacon && link.slot===x.checkpoint &&
      link.route.at(-1)===x.route[0]+2 && sha(snapshot(tail))===r.follow,'wrong carry ancestor');
    trace.push(...link.route);
    carry={file:tail,proof:link};
  }
  return {p,r,sub,live,x,signed,trace,rotations,carry};
}

// This comparison starts with the previous reader's *computed* signed root.
// Do not let an archive's choice.json or its historical period list choose it.
// This is a veto on conflicting history. It never returns a current checkpoint.
export async function heldSegment(dir,policyPath,fingerprintFromOutside,old){
  const {p,r,sub,live,x,signed,rotations,carry}=await checkedWitness(dir,policyPath,fingerprintFromOutside);
  assert(p.slot===old.slot&&p.root===old.root&&p.child===old.height+2&&
    r.start.data.header.execution_block_hash===old.hash&&
    x.checkpoint===signed.finalizedSlot&&!carry&&x.route[0]===signed.executionBlock,
    'wrong ancestor or indirect checkpoint');
  const packets=[r.start.data,...r.steps.map(item=>item.update.data),r.tip.data];
  const input=Buffer.concat(packets.map(bytes));
  const count=rotations.length;
  assert(input.length<2<<20&&count===period(signed.signatureSlot)-period(p.slot),'bounded span');
  const cwd=fileURLToPath(new URL('../onboard/chain/',import.meta.url));
  const command=count>1?'--held-span':'--held-root';
  const g=decode(execFileSync('go',['run','-mod=readonly','.',command,String(old.slot),old.root],{
    cwd,input,timeout:170000,killSignal:'SIGKILL',stdio:['pipe','pipe','pipe'],maxBuffer:65536,
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
  assert(g.Start===old.slot&&g.Source===old.root&&g.Beacon===signed.finalizedBeaconRoot&&
    g.Slot===signed.finalizedSlot&&g.SignatureSlot===signed.signatureSlot&&g.MinParticipants>=342&&
    g.Participants===signed.participants&&g.Rotations===count,'held committee disagreement');
  binding(p,r,sub,live,x,signed,g,null);
  return {fingerprint:fingerprintFromOutside,prior:{slot:p.slot,root:p.root},observedAt:live.at,
    signedAt:r.time,checkpoint:x.checkpoint,signedSlot:g.Slot,signedRoot:g.Beacon,
    signatureSlot:g.SignatureSlot,participants:g.Participants,rotations:count,minimum:g.MinParticipants,
    execution:x.route[0],parentHash:x.execution,stateRoot:r.execution.stateRoot,priorRoute:x.route};
}

export async function verify(dir,policyPath,history,fingerprintFromOutside,current=false,uncertainty) {
  const {p,r,sub,live,x,signed,trace,rotations,carry}=await checkedWitness(dir,policyPath,fingerprintFromOutside);
  const geth=await corroborate(history,r,signed,result=>binding(p,r,sub,live,x,signed,result,carry));
  // The aligned reader supplies a bound. Use the time in the exact checked
  // witness, before the later storage proof is considered.
  if(uncertainty!==undefined)assert(signatureObserved(signed.signatureSlot,r.time,uncertainty),
    'signature time overlaps clock uncertainty');
  const age=now()-slotTime(x.checkpoint);
  if(current)assert(age>=0 && age<=3600,'stale observation');
  return {scope:current?'RECENT_RELATIVE_TO_CALLER_ROOT':'HISTORICAL_ONLY',
    schema,network:11155111,fingerprint:fingerprintFromOutside,
    prior:{slot:p.slot,root:p.root},observedAt:live.at,checkpoint:x.checkpoint,beacon:x.beacon,
    parentHash:x.execution,execution:x.route[0],priorRoute:x.route,carry:trace,rotations,
    signedSlot:signed.finalizedSlot,signedRoot:signed.finalizedBeaconRoot,
    signatureSlot:signed.signatureSlot,participants:signed.participants,geth,
    verifiedAncestry:true,signaturesAgree:true,initialTrustEstablished:false,
    offlineProofOfTLS:false,distinctOperatorsProved:false,signingEnabled:false,
    fundedDeployment:false,publicTransactions:false};
}

export async function run(args) {
  const [command,choice,history,dir,pin,...extra]=args;
  assert(dir && !extra.length && ['--online','verify','current'].includes(command));
  if(command!=='--online')return verify(dir,choice,history,pin,command==='current');
  assert(pin===undefined);
  const p=policy(choice);
  mkdirSync(dir,{mode:0o700});
  const x=await acquire(['--online',join(dir,'pki'),
    ...p.authorities.flatMap(row=>[row.origin,row.spkiSha256]),p.consensus,p.execution,p.archive,
    String(p.slot),String(p.child),String(p.child+1)]);
  assert.equal(x.startingRoot,p.root,'published ancestor');
  const digest=await observe(p,dir,x);
  return verify(dir,choice,history,digest,true);
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(error=>{
    console.error('INCOMPLETE. '+String(error.message).split('\n')[0].slice(0,135));
    process.exitCode=1;
  });
}
