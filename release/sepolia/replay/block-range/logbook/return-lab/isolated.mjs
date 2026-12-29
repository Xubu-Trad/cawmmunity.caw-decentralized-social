// Linux developer integration test. No options, endpoints, private files or
// participant records. Each cold read starts in another filesystem view.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {closeSync,openSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,
  readdirSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {environment,run,session} from './route.mjs';
import {setup,folder,remember,storePin} from './inputs.mjs';
import {deliverPage} from './deliver-page.mjs';
import {hash} from '../../state/trie.mjs';

const root=fileURLToPath(new URL('../../../../../../',import.meta.url));
const lab='release/sepolia/replay/block-range/logbook/';
const frozen='8a90899caae23809bcbf53d13bddfd853a092549';
const sum='d9f95eddff71f6763d33cac1f438388215ecf62a34fee85598b62e04d02d1536';
const modules=[
  'integration/local-console/registration/post-media.mjs',
  'integration/local-console/registration/threads.mjs',
  'public/bounded-json.mjs',
  'reference/ethereum-state-proof.mjs',
  'reference/keccak256.mjs',
  'release/sepolia/observer/headers.mjs',
  'release/sepolia/observer/transport.mjs',
  lab+'acquire.mjs',
  lab+'activity.mjs',
  lab+'associated-reader.mjs',
  lab+'custody-intake.mjs',
  lab+'custody-paths.mjs',
  lab+'custody-reference.mjs',
  lab+'custody-visit.mjs',
  lab+'custody.mjs',
  lab+'fingerprint.mjs',
  lab+'individual.mjs',
  lab+'ledger.mjs',
  lab+'private-files.mjs',
  lab+'range-capture.mjs',
  lab+'range-reader.mjs',
  lab+'reading-client.mjs',
  lab+'reading-model.mjs',
  lab+'reading.css',
  lab+'reading.mjs',
  lab+'receipts.mjs',
  lab+'recover.mjs',
  lab+'repair.mjs',
  lab+'retain.mjs',
  lab+'rewards.mjs',
  lab+'storage.mjs',
  lab+'transfer-boundaries.mjs',
  lab+'transfer-station.mjs',
  lab+'verify.mjs',
  lab+'watch-core.mjs',
  lab+'watch.mjs',
  'release/sepolia/replay/block-range/state/account.mjs',
  'release/sepolia/replay/block-range/state/pieces.mjs',
  'release/sepolia/replay/block-range/state/plan.mjs',
  'release/sepolia/replay/block-range/state/read.mjs',
  'release/sepolia/replay/block-range/state/state.mjs',
  'release/sepolia/replay/block-range/state/trial-rpc.mjs',
  'release/sepolia/replay/block-range/state/trie.mjs',
  'release/sepolia/replay/fragments/store.mjs',
];
const sha=data=>createHash('sha256').update(data).digest('hex');
const binaryLine='HELD_LOCAL_ONLY receiptRoots=matched storagePaths=matched attribution=matched walletCounters=observed callHistory=false signedTransactions=false initialTrust=false separateCustody=false outage=false release=false';
const held=Array.from({length:8},(_,i)=>'/held/part'+i);
const file=(path,b)=>writeFileSync(path,b,{flag:'wx',mode:0o600});
const outNames=['chain-id.json','blocks.ndjson','receipts.ndjson','proofs.ndjson','slots.ndjson'];
const at=(p)=>lstatSync(p,{throwIfNoEntry:false});
let phase='limits';
const requireResult=(p,code=0)=>{
  assert(!p.error&&!p.signal&&p.status===code);
  assert.equal(p.stderr.length,0);
  return p.stdout;
};

function runtime(work){
  const reader=folder(work,'reader'),h=createHash('sha256');
  assert.equal(modules.length,44);
  assert.deepEqual(modules,[...new Set(modules)].sort());
  for(const name of modules){
    assert(!name.includes('..')&&!name.startsWith('/')&&(name.endsWith('.mjs')||name===lab+'reading.css'));
    const path=join(root,name);
    assert(realpathSync(path)===path&&at(path).isFile());
    const body=readFileSync(path,'utf8').replaceAll('\r\n','\n');
    h.update(name+'\0'+body+'\0');
    const target=join(reader,name);
    mkdirSync(dirname(target),{recursive:true,mode:0o700});
    file(target,body);
  }
  assert.equal(h.digest('hex'),sum);
  // Build and check the optional binary once, before any collection.
  const go=join(work,'reader-go');
  const build=args=>requireResult(spawnSync('go',args,{cwd:join(root,'release/sepolia/replay/geth'),
    encoding:'utf8',timeout:150000,maxBuffer:4096,env:{PATH:process.env.PATH,HOME:process.env.HOME,
      GOPROXY:'off',GOTOOLCHAIN:'local',GOWORK:'off',GOENV:'off',CGO_ENABLED:'0',
      GOTELEMETRY:'off',GOMAXPROCS:'2'}}));
  assert.equal(build(['mod','verify']).trim(),'all modules verified');
  build(['test','-trimpath','-mod=readonly','-tags=return_lab,held_proofs','-c','-o',go,'./outside']);
  return {reader,go};
}

// No host checkout, working directory, holder sibling or source directory
// is mounted. The JS and Go processes also cannot see each other's reader.
const libs=['/lib64/ld-linux-x86-64.so.2',
  ...['libdl.so.2','libstdc++.so.6','libm.so.6','libgcc_s.so.1','libpthread.so.0','libc.so.6']
    .map(k=>'/lib/x86_64-linux-gnu/'+k)];
const nodeFlags=['--permission','--allow-fs-read=/reader','--allow-fs-read=/held',
  '--allow-fs-read=/task'];
function isolate(s,reader,tail,{go=false,challenge,output,fd,input}={}){
  assert.equal(s.length,held.length);
  const args=['--unshare-all','--clearenv','--new-session','--cap-drop','ALL','--die-with-parent',
    '--dev','/dev','--proc','/proc','--dir','/held','--dir','/task','--chdir','/task'];
  if(go){
    args.push('--ro-bind',reader.go,'/check','--setenv','GOTRACEBACK','none');
  }else{
    for(const path of libs)args.push('--ro-bind',realpathSync(path),path);
    args.push('--ro-bind',process.execPath,'/node','--ro-bind',reader.reader,'/reader');
  }
  for(const [i,path] of s.entries()){
    assert(realpathSync(path)===path);
    args.push('--ro-bind',path,held[i]);
  }
  if(challenge)args.push('--ro-bind',challenge,'/task/question');
  if(output)args.push('--bind',output,'/result');
  args.push('--remount-ro','/',go?'/check':'/node',...tail);
  return spawnSync('/usr/bin/bwrap',args,{input,stdio:[fd??'pipe','pipe','pipe'],
    env:{LANG:'C'},timeout:90000,maxBuffer:16384,encoding:'utf8'});
}

// The probe runs in its own mount view, without Node's file permission
// mask. Test what the process can see, including the mount access flags.
const probe=`
const assert=require('node:assert/strict'),fs=require('node:fs');
assert(process.getuid()>0);
assert(Object.values(require('node:os').networkInterfaces()).flat().every(x=>x.internal));
const seen=fs.readdirSync('/').sort();
const writer=process.argv[1]==='export';
const expected=['dev','held','lib','lib64','node','proc','reader','task'];
if(writer)expected.push('result');
assert.deepEqual(seen,expected.sort());
assert.equal(fs.readdirSync('/held').length,8);
assert.deepEqual(fs.readdirSync('/task'),writer?['question']:[]);
const files=fs.readdirSync('/reader',{recursive:true,withFileTypes:true}).filter(x=>x.isFile());
assert.equal(files.length,44);
assert(!files.some(x=>/example|fixture|^source-|^inputs|^route|^run/.test(x.name)));
const mounted=new Map(fs.readFileSync('/proc/self/mountinfo','utf8').split('\\n')
 .map(line=>line.split(' ')).map(t=>[t[4],t[5]]));
if(writer){
  assert.deepEqual(fs.readdirSync('/result'),[]);
  assert(mounted.get('/result').split(',').includes('rw'));
  assert(mounted.get('/task/question').split(',').includes('ro'));
}
for(const path of ['/','/reader',...fs.readdirSync('/held').map(x=>'/held/'+x)]){
  assert(mounted.get(path).split(',').includes('ro'));
}
console.log('separate');
`;

function js(s,tools,mode,extras=[],options={},refuse=false){
  // Node 24.20 rejects fsyncSync when its optional permission model is
  // enabled. Keep it on for checks. The unprivileged Linux mount view
  // protects every call, including the reader's exclusive, synced writes.
  assert.equal(!!options.output,mode==='page'||mode==='answer');
  if(options.output)assert.deepEqual(readdirSync(options.output),[]);
  const flags=options.output?[]:nodeFlags;
  const processResult=isolate(s,tools,[...flags,'/reader/'+lab+'transfer-station.mjs',mode,...held,...extras],options);
  if(refuse){
    assert.equal(processResult.status,2);
    assert.equal(processResult.stdout,'');
    assert.match(processResult.stderr,/^INCOMPLETE\. Keep earlier evidence\.[^\n]{1,155}\n$/);
    return;
  }
  const data=JSON.parse(requireResult(processResult));
  assert.deepEqual(data.heights,[11,12,15,16,17]);
  assert.deepEqual(data.checkedSlots,[36,36,39,39,39]);
  assert.deepEqual([data.names,data.posts,data.receipts,data.positiveFiveComponentTransfers],[2,3,24,2]);
  for(const k of ['selectorToProvider','transactionReplay','transactionAssociation','originAuthenticated',
    'preOutageCustodyProved','independentCustody','builderOutageProved','eligibleForWitness',
    'signingEnabled','publicFinality','release'])assert.equal(data[k],false);
}
function goRead(s,tools,locator,refuse=false){
  const fd=openSync(locator,'r');
  try{
    const proc=isolate(s,tools,['-test.run=^TestHeldArchive$'],{go:true,fd});
    const text=requireResult(proc,refuse?1:0);
    if(refuse){
      assert.match(text,/^--- FAIL: TestHeldArchive /);
      assert.match(text,/INCOMPLETE\./);
      assert.doesNotMatch(text,/HELD_LOCAL_ONLY|mist|fern|0x|\/tmp\/|\/dev\/|[a-f0-9]{40}/i);
    }else assert.equal(text,binaryLine+'\nPASS\n');
  }finally{closeSync(fd)}
}

// A loses the first history connection. B gets its ordinary data and
// loses a historical storage request. Restart each from its own journal.
async function collect(s,source,config,index){
  const use=(label,cut,fn)=>session(config,folder(source,'socket-'+index+label),cut,fn);
  function capture(port,mode,refuse=false){
    return run('range-capture',[mode,'block','17',s.parent,s.roles,s.work,port],{refuse});
  }
  async function history(port,mode){
    const info=await capture(port,mode);
    assert.equal(info.selectedNameRequested,false);
    assert.deepEqual([info.blocks,info.receipts,info.accounts,info.posts],[17,24,2,3]);
    await run('range-reader',['seal','17',s.parent,s.roles,s.round,s.expected,s.archive,s.seal]);
    s.list=[s.card,s.outside,s.archive,s.seal,remember(s.inputs,'ordinary',s.seal),s.proofs];
  }
  const proofs=(port,mode,refuse=false)=>run('transfer-station',
    [mode,...s.list,s.proofWork,port],{refuse});
  const target=JSON.parse(readFileSync(join(config[0],'blocks.ndjson'),'utf8').split('\n')[11]).hash;
  const where=({method,params,calls})=>index===0?calls===14:
    method==='eth_getProof'&&params[2]?.blockHash===target;
  const first=await use('stop',where,async port=>{
    if(index===0){
      await capture(port,'start',true);
      assert(!at(s.archive));
    }else{
      await history(port,'start');
      await proofs(port,'start',true);
    }
    assert(!at(s.proofs));
  });
  let reused;
  const later=await use('resume',null,async port=>{
    if(index===0)await history(port,'resume');
    const finished=await proofs(port,index?'resume':'start');
    assert.equal(finished.selectorToProvider,false);
    reused=finished.reused;
    await run('transfer-station',['retain',...s.list,s.receipt]);
    s.list.push(s.receipt,remember(s.inputs,'supplement',s.receipt));
  });
  const methods=new Set([...first.requests,...later.requests]);
  assert.equal(methods.size,68);
  for(const label of ['mist','fern']){
    const id=hash(Buffer.from(label)).slice(2);
    for(const q of methods)assert(!q.includes(id));
  }
  assert.equal(reused,index?6:0);
  assert.equal(first.calls+later.calls,index?73:76);
  return {methods,count:first.calls+later.calls,reused};
}
// Keep the archive intact but omit one non-JavaScript dependency from
// a separate reader copy. Proof success alone cannot promise a page.
function displayControl(list,tools,work){
  const reader=folder(work,'no-style');
  for(const name of modules){
    if(name===lab+'reading.css')continue;
    const target=join(reader,name);
    mkdirSync(dirname(target),{recursive:true,mode:0o700});
    file(target,readFileSync(join(tools.reader,name)));
  }
  const output=folder(work,'no-style-out');
  js(list,{reader},'check');
  js(list,{reader},'page',['/result/read.html'],{input:'mist\n',output},true);
  assert.deepEqual(readdirSync(output),[]);
}

function outputFile(output,name){
  const path=join(output,name),stat=at(path);
  assert.deepEqual(readdirSync(output),[name]);
  assert(stat.isFile()&&stat.nlink===1&&stat.uid===process.getuid()&&!(stat.mode&0o077));
  return readFileSync(path,'utf8');
}
function view(s,tools,base){
  const output=folder(base,'display');
  return deliverPage(output,stage=>{
    js(s,tools,'page',['/result/pending'],{input:'mist\n',output:stage});
    return true;
  },inspectPage);
}
// Repeat the actual permission-mode failure observed in Node 24.20.
// A full page may remain on disk despite a failing exit. Quarantine it.
// This control requires that specific observed behavior to get a pass.
function failedSave(s,tools,work,completed){
  const output=folder(work,'sync-control');
  let declined=false,identical=false;
  assert.throws(()=>deliverPage(output,stage=>{
    const child=isolate(s,tools,[...nodeFlags,'--allow-fs-read=/result','--allow-fs-write=/result',
      '/reader/'+lab+'transfer-station.mjs','page',...held,'/result/pending'],
      {input:'mist\n',output:stage});
    assert.equal(child.status,2);
    assert.equal(child.stdout,'');
    assert.match(child.stderr,/^INCOMPLETE\. Keep earlier evidence\./);
    identical=sha(outputFile(stage,'pending'))===completed.digest;
    declined=true;
    return false;
  },inspectPage),/INCOMPLETE/);
  assert(declined&&identical);
  assert(!lstatSync(join(output,'read.html'),{throwIfNoEntry:false}));
  assert.equal(readdirSync(output).length,1);
}
function inspectPage(b){
  assert(b.startsWith('<!doctype html>')&&b.endsWith('</body></html>'));
  assert(b.includes('<title>Recovered Journal · Community.CAW</title>'));
  const payload=/<template id="view">([A-Za-z0-9+/=]+)<\/template>/.exec(b);
  assert(payload&&b.includes("connect-src 'none'")&&b.includes("default-src 'none'"));
  const v=JSON.parse(Buffer.from(payload[1],'base64'));
  assert.equal(v.name,hash(Buffer.from('mist')));
  assert.deepEqual(v.checkpoints.map(p=>p.epoch),['1','2','2','3','3']);
  const heights=v.checkpoints;
  for(const k of [0,2]){
    assert.notEqual(heights[k].owner,heights[k+1].owner);
    for(const f of ['credit','stake','direct','rewards','pending']){
      assert(BigInt(heights[k][f])>0n);
      assert.equal(heights[k][f],heights[k+1][f]);
    }
  }
  assert.equal(v.owner,heights[4].owner);
  assert.deepEqual(v.posts.map(p=>p.originalWriter),[heights[1].owner,heights[0].owner]);
  assert.deepEqual(v.posts.map(p=>String(p.writerPeriod)),['2','1']);
  assert.equal(v.actions.find(a=>a.kind==='follow').recipientAtAction,v.owner);
  assert.equal(new Set(v.posts.map(p=>p.originalWriter)).size,2);
  assert(v.posts.every(p=>p.currentHolder===v.owner&&p.originalWriter!==v.owner&&p.photo));
  const paid=['like','recaw'].map(k=>v.actions.find(x=>x.kind===k));
  assert.deepEqual(paid.map(p=>p.recipientAtAction),[heights[0].owner,heights[1].owner]);
  assert.equal(paid[0].post,v.posts[1].id);
  assert.equal(paid[1].post,v.posts[1].id);
  for(const p of paid){
    assert(p.recipientNow===v.owner&&p.recipientAtAction!==v.owner);
    assert.equal(BigInt(p.charge),BigInt(p.direct)+BigInt(p.pool));
  }
  // This one deterministic LF fixture is pinned after checking the model.
  // This digest identifies test output only. It cannot authenticate the source.
  const digest=sha(b);
  assert.equal(digest,'c1fa441fa29373e51477f590bd64e13d84ed5e8311e2efae39a9eeb804aee65b');
  return digest;
}
function answer(list,tools,base,challenge,name){
  const output=folder(base,name);
  js(list,tools,'answer',['/task/question','/result/response'],{output,challenge});
  const data=outputFile(output,'response');
  assert.match(data,/^[a-f0-9]{64}\n$/);
  return data;
}

// A damaged test copy receives neither benign data from the other reader
// nor a working tree to fall back to. The intact copy remains usable.
function controls(b,tools,work,locator){
  const incomplete=folder(work,'incomplete');
  for(const name of ['slots-11.ndjson','slots-15.ndjson','slots-16.ndjson'])
    file(join(incomplete,name),readFileSync(join(b[5],name)));
  const absent=b.with(5,incomplete);
  const changed=b.with(1,storePin(work,'different','a'.repeat(64)));
  const swapped=b.with(4,b[7]).with(7,b[4]);
  // All four files present, but two proof sets with equal record counts traded places.
  const shifted=folder(work,'shifted');
  for(const [from,to] of [[11,12],[12,11],[15,15],[16,16]])
    file(join(shifted,'slots-'+to+'.ndjson'),readFileSync(join(b[5],'slots-'+from+'.ndjson')));
  for(const list of [absent,changed,swapped,b.with(5,shifted)]){
    js(list,tools,'check',[],{},true);
    goRead(list,tools,locator,true);
  }
}

async function exercise(work){
  phase='reader';
  const tools=runtime(work);
  const {config,holders,source}=setup(work);
  const stats=[];
  for(const [i,s] of holders.entries()){
    phase=i?'collect B':'collect A';
    stats.push(await collect(s,source,config,i));
  }
  assert.deepEqual(stats[0].methods,stats[1].methods);
  // session() has waited for source exit and socket removal. Keep the
  // temporary source outside both views to test actual isolation.
  for(const name of outNames){
    assert.notEqual(at(join(holders[0].archive,name)).ino,at(join(holders[1].archive,name)).ino);
  }
  const locator=join(work,'locator');
  file(locator,JSON.stringify(held)+'\n');
  const question=storePin(work,'common',randomBytes(32).toString('hex'));
  const changed=storePin(work,'new',randomBytes(32).toString('hex'));
  const answers=[],pages=[];
  for(const [i,s] of holders.entries()){
    phase='mount check '+i;
    assert.equal(requireResult(isolate(s.list,tools,['-e',probe])).trim(),'separate');
    const output=folder(s.base,'probe-output');
    assert.equal(requireResult(isolate(s.list,tools,['-e',probe,'export'],{output,challenge:question})).trim(),'separate');
    phase='JS check '+i;
    js(s.list,tools,'check');
    phase='Go check '+i;
    goRead(s.list,tools,locator);
    phase='local display '+i;
    pages.push(view(s.list,tools,s.base));
    phase='challenge '+i;
    answers.push(answer(s.list,tools,s.base,question,'same'));
  }
  assert.equal(pages[0].digest,pages[1].digest);
  assert(pages[0].bytes.equals(pages[1].bytes));
  phase='failed sync with full bytes';
  failedSave(holders[0].list,tools,work,pages[0]);
  const display=pages[0];
  assert.equal(answers[0],answers[1]);
  const [a,b]=holders;
  phase='different challenge';
  assert.notEqual(answer(a.list,tools,a.base,changed,'changed'),answers[0]);
  phase='page dependency';
  displayControl(b.list,tools,work);
  phase='failed copies';
  controls(b.list,tools,work,locator);
  phase='return after failure';
  assert.equal(answer(a.list,tools,a.base,question,'again'),answers[1]);
  goRead(a.list,tools,locator);
  return {display,summary:{scope:'TWO_LOCAL_VIEWS_ONE_MACHINE',reader:frozen,readerFiles:modules.length,
    stores:stats.map(({count,reused,methods})=>({calls:count,reused,distinct:methods.size})),
    blocks:17,receipts:24,names:2,posts:3,storagePaths:189,transfers:2,
    compared:'different programs, matching commitments on both intact sets',
    equalPages:true,completeAfterReopen:true,failedSaveHadSameBytes:true,failedSaveKeptPrivate:true,
    styleOmittedReadPassedPageRefused:true,equalAnswers:true,refusalsPerProgram:4,changedChallengeDifferent:true,
    independentOperators:false,sourceOriginVerified:false,physicalOutageObserved:false,
    separateCustody:false,signing:false,release:false}};
}

let work,result;
try{
  assert(process.argv.length===2||(process.argv.length===3&&process.argv[2]==='--fictional-page'));
  assert.equal(process.versions.node.split('.')[0],'24');
  environment();
  process.umask(0o077);
  work=mkdtempSync('/tmp/caw-cold-');
  result=await exercise(work);
}catch{
  console.error('INCOMPLETE. First stage to check: '+phase+'. No custody result.');
  process.exitCode=2;
}finally{
  if(work){
    try{
      assert(/^\/tmp\/caw-cold-[a-zA-Z0-9]{6}$/.test(work)&&realpathSync(work)===work&&
        at(work).uid===process.getuid()&&at(work).isDirectory());
      rmSync(work,{recursive:true});
    }catch{
      console.error('INCOMPLETE. Local cleanup requires attention. No custody result.');
      process.exitCode=2;
    }
  }
}
if(!process.exitCode&&result){
  if(process.argv[2]==='--fictional-page')process.stdout.write(result.display.bytes);
  else console.log(JSON.stringify(result.summary,null,2));
}
