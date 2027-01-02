// Read-only optional intake. Separate holdings are an external prerequisite.
// Derive both observations from their own pinned native data before parsing
// any proposed history. Never ask a provider about an observed root.
import assert from 'node:assert/strict';
import {report as reportCompletion} from './completion.mjs';
import {fstatSync,readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {networkInterfaces} from 'node:os';
import {execFileSync} from 'node:child_process';
import {decode} from '../../independent/anchor.mjs';
import {fields} from '../../beacon/header.mjs';
import {clock,encode} from './collect.mjs';
import {only,isolate,controls} from './common-private.mjs';
import {outsideNote} from './common-source.mjs';
import {executionNote} from './execution-view.mjs';
import {inputWindow,inspectStart,onTime} from './first-use.mjs';
import {retainedFile} from './common-prepare.mjs';
import {bindOutside} from './alignment/epoch.mjs';

// Neither expected answer, local clock, source salt, metadata nor control
// labels reach Geth. The optional single header is a public age control.
export function readNative(beacon,execution,terminal=false){
  assert(typeof terminal==='boolean');
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const input=encode({beacon,execution});
  assert(input.length<65536);
  const location=path=>fileURLToPath(new URL(path,import.meta.url));
  const env={};
  for(const key of ['PATH','HOME','TMPDIR','GOMODCACHE','GOCACHE','GOPATH','GOROOT','GOMAXPROCS','GOMEMLIMIT']){
    if(process.env[key])env[key]=process.env[key];
  }
  const args=['run','-mod=readonly',location('./native/derive.go')];
  if(terminal)args.push('--terminal');
  const out=execFileSync('go',args,{
    cwd:location('../../onboard/chain/'),input,stdio:['pipe','pipe','pipe'],timeout:60000,
    maxBuffer:4096,killSignal:'SIGKILL',env:{...env,CGO_ENABLED:'0',GOTOOLCHAIN:'local',
      GOPROXY:'off',GOAUTH:'off',GOTELEMETRY:'off',GOENV:'off',GOWORK:'off',GOFLAGS:''}});
  return decode(out);
}

function compareNative(a,e,first,witness,terminal=false){
  const beacon=[2,4].map(i=>a.observations[i].data.header.message);
  const execution=[2,5].map(i=>{
    const {hash:claimed,...header}=e.entries[i].value;
    assert.equal(claimed,witness.hash);
    return header;
  });
  const head={slot:first.slot,hash:first.root};
  const block={slot:Number(execution[0].slotNumber),hash:witness.hash,number:witness.height};
  assert.deepEqual(readNative(beacon,execution,terminal),[head,head,block,block]);
}

function exact(bytes){
  const value=decode(bytes);
  assert(encode(value).equals(bytes));
  return value;
}

// Only two original observations, their separately held receipts and
// locally chosen control labels enter this stage. No bootstrap or packet.
export function beforeArchive(files,now){
  assert(Array.isArray(files)&&files.length===5);
  const [a,beacon,b,execution,labels]=files;
  const groups=exact(labels);
  controls(groups);
  assert(!a.equals(b));
  const first=exact(outsideNote(beacon,a,now));
  const witness=exact(executionNote(execution,b,now));
  const e=exact(execution),earlier=exact(beacon);
  assert(e.salt!==earlier.salt,'repeated source salt');
  assert(first.observedAt+30<e.began,'overlapping source intervals');
  const {target,until}=inputWindow(first,witness,groups,now);
  const slot=Number(e.entries[2].value.slotNumber);
  assert([1,2].includes(target-slot),'different observation windows');
  compareNative(earlier,e,first,witness);
  return {first,witness,groups,until};
}

// A different already trusted beacon source can veto a later proposed
// endpoint. It does not replace either of the existing outside inputs.
export function outsideTip(files,additional,now){
  assert(Array.isArray(files)&&files.length===5&&Array.isArray(additional)&&additional.length===2);
  // The original mode cannot silently discard the extra requirement when
  // the caller forgets the flag or leaves out one of the two later files.
  const policy=exact(files[4]);
  assert(policy.schema==='caw/sepolia/terminal-control/1'&&
    fields(policy,'schema chain earlier fresh excluded terminal'));
  const {terminal:extra,...groups}=policy;
  groups.schema='caw/sepolia/local-control/1';
  assert(Array.isArray(extra)&&extra.length>0);
  controls(groups);
  controls({...groups,excluded:[...groups.excluded,...extra]});
  const prior=beforeArchive([...files.slice(0,4),encode(groups)],now);
  const [receipt,bytes]=additional;
  assert(!receipt.equals(files[0])&&!receipt.equals(files[2]));
  const terminal=exact(outsideNote(bytes,receipt,now)),view=exact(bytes);
  assert(view.salt!==exact(files[1]).salt&&view.salt!==exact(files[3]).salt);
  assert(view.began>prior.first.observedAt+30&&terminal.slot===prior.first.slot+64&&
    terminal.root!==prior.first.root&&terminal.root!==prior.witness.hash,
    'wrong later observation');
  compareNative(view,exact(files[3]),terminal,prior.witness,true);
  return {...prior,terminal};
}

function openInputs(){
  const seen=new Set(),readings=[];
  function read(fd,cap){
    const flags=readFileSync('/proc/self/fdinfo/'+fd,'utf8').match(/^flags:\s+([0-7]+)$/m);
    assert(flags&&(parseInt(flags[1],8)&3)===0);
    const stat=fstatSync(fd,{bigint:true}),id=stat.dev+'/'+stat.ino;
    assert(!seen.has(id));
    seen.add(id);
    const data=retainedFile(fd,cap);
    readings.push({fd,cap,id,mtime:stat.mtimeNs,ctime:stat.ctimeNs,data});
    return data;
  }
  function confirm(){
    const again=openInputs();
    for(const {fd,cap} of readings)again.read(fd,cap);
    assert.deepEqual(again.readings,readings);
  }
  return {readings,read,confirm};
}

async function check(){
  const mode=process.argv[2];
  assert(process.argv.length===2||process.argv.length===3&&['observations','outside-tip'].includes(mode));
  const onlySources=mode==='observations';
  isolate();
  only([]);
  const start=clock(),tick=process.hrtime.bigint();
  const {read,confirm}=openInputs();
  const files=[read(0,65),read(3,65536),read(4,65),read(5,65536),read(6,32768)];
  const {first,witness,groups,until,terminal}=mode==='outside-tip'?
    outsideTip(files,[read(10,65),read(11,65536)],start):beforeArchive(files,start);
  if(!onlySources){
    // Read the proposed files only after all selected inputs were checked.
    const bootstrap=exact(read(7,131072));
    const packets=[exact(read(8,1048576)),exact(read(9,1048576))];
    if(terminal)bindOutside(terminal,packets);
    const r=await inspectStart({first,witness,groups,bootstrap,packets},'check');
    assert(r.scope==='OFFLINE_CONSISTENCY_ONLY'&&r.externalConfirmations===0&&
      !r.initialTrustEstablished&&!r.sourceIndependenceEstablished&&!r.independentCustody&&
      !r.timestampAuthenticated&&!r.releaseEnabled);
  }
  confirm();
  isolate();
  only([]);
  onTime(start,clock(),until,process.hrtime.bigint()-tick);
  if(terminal)return '3 observations checked. History agrees with the earlier and later headers and execution view. Original saves, origin and custody remain unconfirmed.';
  return onlySources
    ?'2 observations checked. No later header or history checked. Original saves and origin unconfirmed.'
    :'2 observations checked. History agrees with both inputs. No later header checked. Original saves, origin and custody remain unconfirmed.';
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await reportCompletion(check,'INCOMPLETE. No starting point accepted. Keep the original records private. Stop before trying another path.');
}
