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
import {clock,encode} from './collect.mjs';
import {only,isolate,controls} from './common-private.mjs';
import {outsideNote} from './common-source.mjs';
import {executionNote} from './execution-view.mjs';
import {inputWindow,inspectStart,onTime} from './first-use.mjs';
import {retainedFile} from './common-prepare.mjs';

// Neither expected answer, local clock, source salt, metadata nor control
// labels reach Geth. The optional single header is a public age control.
export function readNative(beacon,execution){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const input=encode({beacon,execution});
  assert(input.length<65536);
  const location=path=>fileURLToPath(new URL(path,import.meta.url));
  const env={};
  for(const key of ['PATH','HOME','TMPDIR','GOMODCACHE','GOCACHE','GOPATH','GOROOT','GOMAXPROCS','GOMEMLIMIT']){
    if(process.env[key])env[key]=process.env[key];
  }
  const out=execFileSync('go',['run','-mod=readonly',location('./native/derive.go')],{
    cwd:location('../../onboard/chain/'),input,stdio:['pipe','pipe','pipe'],timeout:60000,
    maxBuffer:4096,killSignal:'SIGKILL',env:{...env,CGO_ENABLED:'0',GOTOOLCHAIN:'local',
      GOPROXY:'off',GOAUTH:'off',GOTELEMETRY:'off',GOENV:'off',GOWORK:'off',GOFLAGS:''}});
  return decode(out);
}

function compareNative(a,e,first,witness){
  const beacon=[2,4].map(i=>a.observations[i].data.header.message);
  const execution=[2,5].map(i=>{
    const {hash:claimed,...header}=e.entries[i].value;
    assert.equal(claimed,witness.hash);
    return header;
  });
  const head={slot:first.slot,hash:first.root};
  const block={slot:Number(execution[0].slotNumber),hash:witness.hash,number:witness.height};
  assert.deepEqual(readNative(beacon,execution),[head,head,block,block]);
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
  assert(process.argv.length===2||process.argv.length===3&&process.argv[2]==='observations');
  const onlySources=process.argv.length===3;
  isolate();
  only([]);
  const start=clock(),tick=process.hrtime.bigint();
  const {read,confirm}=openInputs();
  const files=[read(0,65),read(3,65536),read(4,65),read(5,65536),read(6,32768)];
  const {first,witness,groups,until}=beforeArchive(files,start);
  if(!onlySources){
    // Only read the proposed files after checking both outside inputs.
    const bootstrap=exact(read(7,131072));
    const packets=[exact(read(8,1048576)),exact(read(9,1048576))];
    const r=await inspectStart({first,witness,groups,bootstrap,packets},'check');
    assert(r.scope==='OFFLINE_CONSISTENCY_ONLY'&&r.externalConfirmations===0&&
      !r.initialTrustEstablished&&!r.sourceIndependenceEstablished&&!r.independentCustody&&
      !r.timestampAuthenticated&&!r.releaseEnabled);
  }
  confirm();
  isolate();
  only([]);
  onTime(start,clock(),until,process.hrtime.bigint()-tick);
  return onlySources
    ?'Input bytes agree. Original saves unconfirmed. No history read or origin established.'
    :'History agrees with both input files. Original saves, origin and custody remain unconfirmed.';
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await reportCompletion(check,'INCOMPLETE. No starting point accepted.');
}
