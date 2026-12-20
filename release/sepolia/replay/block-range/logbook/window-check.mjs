// One-machine process outage. All names and activity in this exercise are invented.
// The reader sees only the anchors plus the two incoming sets and a single repair.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdtempDisposableSync,readdirSync,readFileSync,unlinkSync,watch} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {put,encode} from './adopt-fixture.mjs';
import {fragments} from './fragment-fixture.mjs';
import {command,denied,isolatedChecks} from './window-limit.mjs';
import {unordered} from './window-fixture.mjs';
import {recover,selected,flags} from './recover.mjs';

const options=process.argv.slice(2);
const isolated=options[0]==='--isolated';
if(isolated)options.shift();
const extended=options.length===2&&options[0]==='--extended';
assert(process.platform==='linux'&&(!options.length||extended));
const seed=await unordered(extended?resolve(options[1]):null);
const {anchors,fixture,pins,halves,repair,removed}=seed;
const {points}=pins;
const expected=recover(fixture.files,fixture.options);
const receipts=fragments(fixture);
const names=['mist','fern'];
const temp=()=>mkdtempDisposableSync(join(tmpdir(),'caw-window-'));
const here=file=>fileURLToPath(new URL(file,import.meta.url));
const reader=here('./window.mjs'),combine=here('./fragments.mjs');
const stored=k=>/^storage-[0-9a-f]{64}\.json$/.test(k);
const inspect=(path)=>readdirSync(path).filter(stored);

async function interrupt(args,location,cwd){
  const previous=inspect(location);
  const w=watch(location);
  const p=spawn(...command(cwd,args,isolated),{cwd,env:{},timeout:120000,stdio:['ignore','pipe','pipe']});
  let killed=false,out=0;
  const ended=once(p,'close');
  p.stdout.on('data',chunk=>out+=chunk.length);
  p.stderr.resume();
  w.on('change',(_event,k)=>{
    if(!killed&&stored(k)&&!previous.includes(k)&&existsSync(join(location,k)))killed=p.kill('SIGKILL');
  });
  try{
    const [exit,signal]=await ended;
    assert(killed&&exit===null&&signal==='SIGKILL'&&out===0);
    assert.equal(inspect(location).length,previous.length+1);
  }finally{w.close()}
}

async function trial(first){
  const local=temp(),sources=[temp(),temp()];
  const path=name=>join(local.path,name);
  const dest=path('owned'),history=path('received'),roles=path('programs');
  const reference=[String(pins.end),pins.tip,pins.binding,roles];
  const read=(mode,...rest)=>[reader,mode,dest,points.join(','),...reference,...rest];
  const use=(args,{ok=true,input=''}={})=>{
    const proc=spawnSync(...command(local.path,args,isolated),{cwd:local.path,env:{},timeout:120000,input,encoding:'utf8'});
    assert(!proc.error&&!proc.signal);
    if(!ok){
      assert.equal(proc.status,2);assert.equal(proc.stdout,'');
      assert.match(proc.stderr,/^INCOMPLETE/);assert(!/0x|mist|fern|caw-window-/.test(proc.stderr));
      return;
    }
    assert.equal(proc.status,0);
    return proc.stdout;
  };
  const deny=()=>{
    for(const name of names)use(read('--read'),{ok:false,input:name+'\n'});
  };
  try{
    assert.equal(denied(local.path),30);
    if(isolated)isolatedChecks(local.path);
    put(roles,encode([pins.roles]));
    // The first and second holder each have receipts and proofs for several
    // heights, with neither the filenames nor IDs corresponding to heights.
    const putCopy=(i,k,value)=>{
      const src=join(sources[i].path,k);put(src,value);
      const file=path(i+'-'+k);put(file,readFileSync(src));
      return file;
    };
    const fix=putCopy(first,'remainder',encode([repair]));
    const files=sources.map((_,i)=>[putCopy(i,'one',receipts.deliveries[i]),putCopy(i,'two',halves[i])]);
    for(const s of sources)s.remove();
    assert(sources.every(s=>!existsSync(s.path)));
    for(const n of [first,1-first]){
      use([combine,'--join',history,...reference,files[n][0]],{ok:n!==first});
      unlinkSync(files[n][0]);
    }
    // The missing part of the ownership program cannot be copied from the
    // earlier record. Keep the ordinary missing evidence plan private.
    for(const n of [first,1-first]){
      const origin=n===first?[join(history,'history')]:[];
      use(read('--join',...origin,'--',files[n][1]),{ok:false});
      unlinkSync(files[n][1]);
    }
    const plan=JSON.parse(use(read('--plan')));
    assert.equal(plan.point,12);
    assert.equal(plan.requests.length,1);
    const [program,keys,commitment]=plan.requests[0].params;
    assert.equal(program,repair.address);
    assert.equal(keys.length,1);
    assert.equal(BigInt(keys[0]),BigInt(repair.storageProof[0].key));
    assert(commitment.requireCanonical&&commitment.blockHash===expected.views.get(12).head);
    deny();
    await interrupt(read('--join','--',fix),join(dest,'parts-12'),local.path);
    unlinkSync(fix);
    assert(files.flat().every(p=>!existsSync(p))&&!existsSync(fix));
    deny();
    // Restart with no incoming files, no height assignment service, and no
    // previous output or cursor supplied by the party requesting a read.
    const done=JSON.parse(use(read('--join','--')));
    assert(done.complete&&done.reopened===points.length&&!done.writeEnabled);
    // Four late staking paths are requested only when the restored field
    // has proved the owner. Later points each still need the owner slot.
    const laterStake=seed.later.filter(r=>seed.role(r)===2).at(-1).storageProof.length;
    assert.equal(laterStake,4);
    assert.equal(done.reusedPaths,laterStake+points.length-2);
    assert.equal(use(read('--plan')),'');
    const compare=name=>{
      const got=JSON.parse(use(read('--read'),{input:name+'\n'}));
      assert(!got.choiceSent&&!got.writeEnabled&&!got.independentCustody);
      assert.deepEqual(got.views.map(v=>v.point),points);
      for(const [i,{point,view}] of got.views.entries()){
        const item=selected(expected,point,name);
        assert.deepEqual(view.account.account,item.account);
        assert.deepEqual(view.account.pool,item.pool);
        assert.equal(view.person.holderAtView,item.account.owner);
        assert.equal(view.account.position.state,i?'ADVANCED':'FIRST_VIEW');
        assert.equal(view.audit.checkedSlots,24);
        if(name==='mist'){
          const posts=view.person.posts.filter(p=>p.token===view.person.token);
          assert.equal(posts.at(-1).Writer,got.views[0].view.person.holderAtView);
          if(point>=12)assert.notEqual(posts.at(-1).Writer,view.person.holderAtView);
          if(point>=13)assert.equal(posts[0].Writer,view.person.holderAtView);
        }
      }
      return got;
    };
    const views=names.map(compare);
    const last=join(dest,'proofs-'+pins.end);
    const drop=join(last,inspect(last).sort().at(-1));
    const copy=readFileSync(drop);
    unlinkSync(drop);deny();
    assert(JSON.parse(use(read('--join','--'))).complete);
    assert(readFileSync(drop).equals(copy));
    assert.deepEqual(names.map(compare),views);
    return {views,counts:{first,points:points.length,activeProviders:0,missingOnlyOwnerProgram:true,
      onePathSupplied:1,oneFileRestored:true,readsMatched:names.length*points.length*2,
      refusedSelections:names.length*3,requestWithoutName:true}};
  }finally{
    for(const s of sources)s.remove();
    local.remove();
  }
}
const a=await trial(0),b=await trial(1);
assert.deepEqual(a.views,b.views);
console.log(JSON.stringify({scope:'INVENTED_UNLABELED_WINDOW',points,
  oneOperator:true,providerAvailabilityRequired:false,receivedHeightLabels:false,
  selectionCodeFiles:30,selectionProducerReadDenied:true,selectionWritePermission:false,
  joinUsesRuntimeFileLimits:false,
  ...(isolated?{linuxIsolation:true,producerModuleMounted:false,networkInterfaces:"loopback",installDirectoryOnly:true}:{}),
  actualOwnerKeyChecked:true,pointsMissingTheNewOwner:points.length-1,ownerKeysRequested:1,
  missingAtTransfer:removed+1,filledFromUnchangedStorage:removed,neededFromChangedStorage:1,
  reusedAfterRestart:4+points.length-2,interruptedProcesses:2,repairedFiles:2,viewsCompared:a.counts.readsMatched*2,
  noOutputSelections:a.counts.refusedSelections*2,orderChangedResult:false,
  writeEnabled:false,publicReleaseReady:false,...flags,runs:[a.counts,b.counts]},null,2));
