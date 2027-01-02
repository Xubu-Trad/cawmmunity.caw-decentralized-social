// Optional, operator-local Sepolia source. No discovery, external clients,
// control labels or visitor identifier. This process never contacts an archive.
// It cannot prove that a node, its startup root or its clock is independent.
import assert from 'node:assert/strict';
import {report as reportCompletion} from './completion.mjs';
import {Agent,request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {constants,closeSync,fsyncSync,fstatSync,readSync,lstatSync,openSync,readdirSync,realpathSync,linkSync,unlinkSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {fields,readHeader} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {genesis} from './parent-line.mjs';
import {collect,inspect,synced} from './operator.mjs';
import {beacon,clock,digest,encode,hash,stamp,store} from './collect.mjs';
import {chain,age,uint} from './common-window.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {readPoint} from './outside-return.mjs';

const local='127.0.0.1',limit=131072;
const format='caw/sepolia/local-source/1';
const checkpoints='/eth/v1/beacon/states/head/finality_checkpoints';
const bootstrap='/eth/v1/beacon/light_client/bootstrap/';
async function localGet(port,path,fixed=false){
  assert(typeof port==='string'&&/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<65536);
  assert(fixed?fixedPaths.includes(path):path===checkpoints||path.startsWith(bootstrap)&&beacon(path.slice(bootstrap.length)));
  const agent=new Agent({keepAlive:false,proxyEnv:{}});
  let res;
  try{
    res=await new Promise((resolve,reject)=>{
      const req=request({host:local,port:+port,method:'GET',agent,path,...(fixed?{maxHeaderSize:8192}:{}),
        signal:AbortSignal.timeout(6000),
        headers:{accept:'application/json','accept-encoding':'identity','cache-control':'no-store'}},resolve);
      req.on('error',reject);req.end();
    });
    assert(res.socket.remoteAddress===local&&res.socket.remotePort===+port&&res.statusCode===200&&
      /^application\/json(?:\s*;|$)/i.test(res.headers['content-type']||'')&&
      (res.headers['content-encoding']??'identity')==='identity','local response');
    if(fixed)assert(res.headersDistinct['content-type']?.length===1&&
      (res.headersDistinct['content-encoding']?.length??0)<=1,'ambiguous local response');
    const parts=[];let size=0;
    for await(const chunk of res){
      size+=chunk.length;
      assert(size<=(fixed||path===checkpoints?8192:limit),'record too large');
      parts.push(chunk);
    }
    assert(res.complete,'incomplete response');
    const bytes=Buffer.concat(parts);
    if(fixed)assert(!bytes.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf])),'unexpected byte order mark');
    return decode(bytes);
  }finally{res?.destroy();agent.destroy()}
}

export function matches(data,tip){
  assert(fields(data,'execution_optimistic finalized data')&&data.execution_optimistic===false&&
    typeof data.finalized==='boolean'&&fields(data.data,'previous_justified current_justified finalized'));
  for(const c of Object.values(data.data))assert(fields(c,'epoch root')&&beacon(c.root)&&
    typeof c.epoch==='string'&&/^[1-9][0-9]{0,9}$/.test(c.epoch));
  const {finalized:f,current_justified:c,previous_justified:p}=data.data;
  assert(f.root===tip.root&&f.epoch===String(tip.slot/32)&&
    +p.epoch>=+f.epoch&&+p.epoch<=+c.epoch&&+c.epoch<=+f.epoch+4,'different local finality');
  for(const a of [f,p,c])for(const b of [f,p,c])if(a.epoch===b.epoch)assert(a.root===b.root);
}
export function examine(bundle,at,mode){
  assert(['current','historical'].includes(mode)&&uint(at));
  assert(fields(bundle,'schema chain first state second reference salt')&&bundle.schema===format&&
    bundle.chain===chain&&digest(bundle.salt));
  const {first,state,second,reference:r}=bundle;
  const historical=mode==='historical';
  for(const capture of [first,second]){
    assert(fields(capture.before,'data')&&fields(capture.after,'data'));
  }
  const a=inspect(first,at,historical),b=inspect(second,at,historical);
  assert(first.at<=second.began&&first.began<=second.at&&second.at<=at&&second.at-first.began<=45&&
    Number(first.after.data.head_slot)<=Number(second.before.data.head_slot),'source clock or head moved backwards');
  assert.deepEqual(a,b,'local finalized history changed');
  matches(state,a.tip);
  assert(fields(r,'schema chain error began at header bootstrap')&&r.schema==='caw/sepolia/window-local/1'&&
    r.chain===chain&&r.error===15&&r.began===first.began&&r.at===second.at&&
    age(a.tip.slot,r.began,r.at,r.error)&&
    (historical||at+r.error<stamp(a.tip.slot)+1800),'observation interval');
  assert.deepEqual(readHeader(r.header),a.tip,'local header');
  const recent=bootstrapPin(r.bootstrap);
  assert(recent.slot===a.tip.slot&&recent.root===a.tip.root,'different bootstrap');
  return {scope:historical?'HISTORICAL_ONLY':'LOCAL_OBSERVATION_ONLY',recent,
    referencePin:hash(encode(r)),independentCustody:false,initialTrustEstablished:false,releaseEnabled:false};
}
export async function observe(port){
  const first=await collect(port);
  const {tip}=inspect(first,clock());
  const state=await localGet(port,checkpoints);
  matches(state,tip);
  const boot=await localGet(port,bootstrap+tip.root);
  const second=await collect(port);
  const reference={schema:'caw/sepolia/window-local/1',chain,error:15,began:first.began,
    at:second.at,header:first.first,bootstrap:boot};
  const value={schema:format,chain,first,state,second,reference,salt:randomBytes(32).toString('hex')};
  examine(value,clock(),'current');
  return value;
}

// An outside reader who already independently trusts a different local
// client can observe it without requesting ANY root, slot or bootstrap.
// The same six ordinary reads cover every possible successful result.
// This does not alter observe(port), public examples, or finality checks.
const fixedPaths=Object.freeze([
  '/eth/v1/beacon/genesis','/eth/v1/node/syncing',
  '/eth/v1/beacon/headers/finalized',checkpoints,
  '/eth/v1/beacon/headers/finalized','/eth/v1/node/syncing'
]);
const fixedSchema='caw/sepolia/local-outside-view/1';
const outsideError=15;
// Integer monotonic time matters even if the wall clock rounds down.
export function checkSampleTime(began,previous,at,elapsedNs){
  assert([began,previous,at].every(uint)&&began<=previous&&previous<=at&&at-began<=45,'sampling clock');
  assert(typeof elapsedNs==='bigint'&&elapsedNs>=0n&&elapsedNs<=45_000_000_000n,'sampling clock');
  const drift=BigInt(at-began)*1_000_000_000n-elapsedNs;
  assert(drift>=-2_000_000_000n&&drift<=2_000_000_000n,'sampling clock');
}
export async function observeOutside(port){
  const began=clock(),observations=[],times=[];
  const start=process.hrtime.bigint();
  let previous=began;
  for(const path of fixedPaths){
    observations.push(await localGet(port,path,true));
    const at=clock();
    checkSampleTime(began,previous,at,process.hrtime.bigint()-start);
    times.push(at);previous=at;
  }
  const view=encode({schema:fixedSchema,chain,began,times,observations,salt:randomBytes(32).toString('hex')});
  outsideNote(view,Buffer.from(hash(view)+'\n'),clock());
  return view;
}

// No historical override. A pin binds bytes, never origin or custody.
export function outsideNote(view,pin,now){
  assert(Buffer.isBuffer(view)&&view.length>0&&view.length<=65536&&uint(now));
  assert(Buffer.isBuffer(pin)&&pin.equals(Buffer.from(hash(view)+'\n')),'outside bytes');
  const row=decode(view);
  assert(encode(row).equals(view)&&fields(row,'schema chain began times observations salt')&&
    row.schema===fixedSchema&&row.chain===chain&&digest(row.salt)&&uint(row.began));
  const {began,times,observations}=row;
  assert(Array.isArray(times)&&Array.isArray(observations)&&
    times.length===fixedPaths.length&&observations.length===fixedPaths.length);
  const end=times.at(-1);
  assert(times.every((t,i)=>uint(t)&&t>=(i?times[i-1]:began))&&end<=now&&end-began<=45);
  const [origin,before,first,state,last,after]=observations;
  assert.deepEqual(origin,{data:genesis},'outside chain');
  assert(fields(before,'data')&&fields(after,'data'));
  const a=synced(before,times[1]),b=synced(after,end);
  const tip=readHeader(first),repeat=readHeader(last);
  assert(a>=tip.slot&&b>=a&&tip.root===repeat.root&&tip.slot===repeat.slot,'outside history changed');
  assert.deepEqual(first.data.header,last.data.header,'outside header changed');
  matches(state,tip);
  assert(age(tip.slot,began,end,outsideError)&&now+outsideError<stamp(tip.slot)+1800,'outside age');
  return encode({schema:'caw/sepolia/outside-recent/1',chain,observedAt:end,slot:tip.slot,root:tip.root});
}

const viewFile='outside-view.json',viewPin='keep-apart.txt',noteFile='recent.json';
const readSeparate=()=>{
  const status=()=>fstatSync(0,{bigint:true});
  const f=status();
  assert(f.isFile()&&f.nlink===1n&&f.size===65n&&f.uid===BigInt(process.getuid())&&(f.mode&0o077n)===0n);
  const bytes=Buffer.alloc(65);
  assert(readSync(0,bytes,0,65,0)===65);
  const after=status();
  for(const key of ['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'])assert(f[key]===after[key]);
  return bytes;
};
function syncDirectory(){
  const dir=openSync('.',constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{fsyncSync(dir)}finally{closeSync(dir)}
}
// Single writer, fresh private local directory. No deletion of inputs.
// Until validation finishes, keep a durable warning next to the pending
// files. This cannot certify a successful process exit after a crash.
function checkedOutput(inputs,outputs,verify){
  const warning='UNCONFIRMED.txt';
  const caution=Buffer.from('Unconfirmed local files. Do not use or share them. Start in a new private directory.\n');
  owned(inputs);
  store(warning,caution);
  const guard=lstatSync(warning,{bigint:true});
  syncDirectory();
  let warningRemoved=false;
  const entries=outputs.map(([name,data])=>({name,data,pending:name+'.pending'}));
  const same=(v,f)=>{
    const t=lstatSync(f,{bigint:true});
    return t.isFile()&&t.dev===v.dev&&t.ino===v.ino;
  };
  const inspect=key=>{
    owned([...inputs,warning,...entries.map(e=>e[key])]);
    assert(same(guard,warning)&&loadLocal(warning).equals(caution));
    for(const e of entries)assert(same(e.id,e[key])&&loadLocal(e[key]).equals(e.data));
    verify();
  };
  try{
    for(const e of entries){
      store(e.pending,e.data);
      e.id=lstatSync(e.pending,{bigint:true});
    }
    syncDirectory();
    inspect('pending');
    for(const e of entries){
      // A hard link cannot replace any file that appeared at the destination.
      linkSync(e.pending,e.name);
      e.linked=true;
      unlinkSync(e.pending);
    }
    syncDirectory();
    inspect('name');
    assert(same(guard,warning));
    unlinkSync(warning);
    warningRemoved=true;
    syncDirectory();
  }catch{
    // The final directory sync can fail after unlink. Try to restore the
    // caution exclusively, never replacing a file that appeared in its place.
    // Recovery and withdrawal can both fail. An unmarked file proves nothing.
    if(warningRemoved)try{store(warning,caution);syncDirectory()}catch{}
    // Withdraw only names that still identify files from this attempt.
    for(const e of entries)if(e.id){
      for(const path of e.linked?[e.pending,e.name]:[e.pending]){
        try{if(same(e.id,path))unlinkSync(path)}catch{}
      }
    }
    try{syncDirectory()}catch{}
    throw Error('unconfirmed output');
  }
}
async function fixedCommand(mode,port){
  if(mode==='observe-outside'){
    assert(process.argv.length===4);
    owned([]);
    const raw=await observeOutside(port);
    const pin=Buffer.from(hash(raw)+'\n');
    let previous=clock();
    outsideNote(raw,pin,previous);
    checkedOutput([],[[viewFile,raw],[viewPin,pin]],()=>{
      const finish=clock();
      assert(finish>=previous);
      outsideNote(raw,pin,finish);
      previous=finish;
    });
    return 'LOCAL OUTSIDE VIEW ONLY. Retain the pin separately. No trust claim.';
  }
  assert(process.argv.length===3&&mode==='extract-outside');
  const away=()=>assert(Object.values(networkInterfaces()).flat().every(x=>x.internal));
  away();owned([viewFile]);
  const start=clock(),pin=readSeparate(),view=loadLocal(viewFile);
  const note=outsideNote(view,pin,start);
  let previous=start;
  function unchanged(){
    away();
    assert(readSeparate().equals(pin)&&loadLocal(viewFile).equals(view));
    const end=clock();
    assert(end>=previous&&outsideNote(view,pin,end).equals(note));
    previous=end;
  }
  unchanged();
  checkedOutput([viewFile],[[noteFile,note]],unchanged);
  return 'LOCAL NOTE ONLY. No sender, origin or custody authenticated.';
}

const book='source.json',file='reference.json',receipt='separate.txt';
function owned(expected){
  const info=lstatSync('.');
  assert(process.platform==='linux'&&info.isDirectory()&&info.uid===process.getuid()&&
    (info.mode&0o077)===0&&realpathSync('.')===process.cwd());
  assert.deepEqual(readdirSync('.').sort(),[...expected].sort());
}
function loadLocal(path){
  const st=lstatSync(path);
  assert(st.isFile()&&st.uid===process.getuid()&&st.nlink===1&&(st.mode&0o077)===0&&st.size<=limit);
  return readPoint(path);
}
export function compareLocal(bytes,reference,separate,at,mode){
  assert(Buffer.isBuffer(bytes)&&bytes.length<=limit&&Buffer.isBuffer(reference)&&reference.length<=limit);
  assert(Buffer.isBuffer(separate)&&separate.equals(Buffer.from(hash(bytes)+'\n')),'separate pin');
  const value=decode(bytes);
  assert(encode(value).equals(bytes)&&encode(value.reference).equals(reference),'different bytes');
  return examine(value,at,mode);
}
async function main([mode,port]){
  process.umask(0o077);
  if(mode==='observe-execution'){
    assert(process.argv.length===4);
    owned([]);
    const {observeExecution,executionNote}=await import('./execution-view.mjs');
    const bytes=await observeExecution(port),pin=Buffer.from(hash(bytes)+'\n');
    let at=clock();
    const original=executionNote(bytes,pin,at);
    checkedOutput([],[['execution-view.json',bytes],[viewPin,pin]],()=>{
      const next=clock();
      assert(next>=at&&executionNote(bytes,pin,next).equals(original));
      at=next;
    });
    return 'LOCAL EXECUTION VIEW ONLY. Retain the pin separately. No trust claim.';
  }
  if(mode==='observe-outside'||mode==='extract-outside')return fixedCommand(mode,port);
  if(mode==='observe'){
    assert(process.argv.length===4);
    owned([]);
    const data=await observe(port);
    const bytes=encode(data);
    assert(bytes.length<=limit);
    owned([]);
    store(book,bytes);
    store(file,encode(data.reference));
    store(receipt,Buffer.from(hash(bytes)+'\n'));
    syncDirectory();
    owned([book,file,receipt]);
    compareLocal(loadLocal(book),loadLocal(file),loadLocal(receipt),clock(),'current');
    return 'OBSERVATION ONLY. Keep the pin separately. Do not send files to the project.';
  }
  assert(process.argv.length===3&&['historical','current'].includes(mode));
  const away=()=>assert(Object.values(networkInterfaces()).flat().every(v=>v.internal));
  away();owned([book,file]);assert(!process.stdin.isTTY);
  const parts=[];let length=0;
  for await(const part of process.stdin){length+=part.length;assert(length<=65);parts.push(part)}
  const status=compareLocal(loadLocal(book),loadLocal(file),Buffer.concat(parts),clock(),mode);
  owned([book,file]);away();
  if(mode==='current')assert(clock()+15<stamp(status.recent.slot)+1800);
  return status.scope+'. No independent trust or custody claim.';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  // execution-view imports the source validator. Finish module evaluation
  // before awaiting its dynamic import. An abandoned run must not exit 0.
  process.exitCode=2;
  void reportCompletion(()=>main(process.argv.slice(2)),'INCOMPLETE. Keep records private. Complete-looking files may remain. Do not use them without confirmation.');
}
