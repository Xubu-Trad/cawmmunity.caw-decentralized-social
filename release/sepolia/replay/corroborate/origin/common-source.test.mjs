// Synthetic local responses around public testnet headers. This is not an operator return.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync,spawn} from 'node:child_process';
import {mkdtempDisposableSync,writeFileSync,linkSync,unlinkSync,openSync,closeSync,existsSync,readFileSync,mkdirSync,readdirSync} from 'node:fs';
import {observe,compareLocal,examine,observeOutside,outsideNote,checkSampleTime} from './common-source.mjs';
import {preparePolicy} from './common-prepare.mjs';
import {commitLocal} from './common-private.mjs';
import {example,downloads} from './common-example.mjs';
import {stamp,encode,hash} from './collect.mjs';
import {tree} from '../../beacon/header.mjs';

const {policy,older,reference}=example(true);
const {header,bootstrap,two}=reference;
const message=downloads().one.update.data.finalized_header.beacon;
// The placeholder proposer signature is unused. Header identity comes from the message.
const selected={execution_optimistic:false,finalized:true,data:{canonical:true,root:tree(message),
  header:{message,signature:'0x'+'00'.repeat(96)}}};
const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
const at=reference.at;
const before={data:{head_slot:String(Math.floor((at-stamp(0))/12)),sync_distance:'0',
  is_syncing:false,is_optimistic:false,el_offline:false}};
const record={schema:'caw/sepolia/operator-observation/1',network:11155111,began:at,at,chain,
  before,after:before,first:header,last:header,selected};
const state={execution_optimistic:false,finalized:false,data:two.data};
const sample={schema:'caw/sepolia/local-source/1',chain:11155111,first:record,second:record,state,
  reference:{schema:'caw/sepolia/window-local/1',chain:11155111,error:15,began:at,at,header,bootstrap},salt:'9'.repeat(64)};
function change(f){const x=JSON.parse(JSON.stringify(sample));f(x);return x}
const endpoint='/eth/v1/beacon/light_client/bootstrap/'+header.data.root;
const control='caw/sepolia/local-control/1';

test('operator export binds exact bytes into the existing private intake, never an independent verdict',()=>{
  const pin=Buffer.from(hash(encode(sample))+'\n');
  const res=compareLocal(encode(sample),encode(sample.reference),pin,at,'current');
  assert.equal(res.scope,'LOCAL_OBSERVATION_ONLY');
  assert.equal(res.initialTrustEstablished,false);assert.equal(res.independentCustody,false);
  assert.deepEqual(res.recent,policy.recent);
  const use={...policy,method:'outside',referencePin:res.referencePin};
  const group={schema:control,chain:11155111,earlier:['1'.repeat(64)],fresh:['2'.repeat(64)],excluded:['3'.repeat(64)]};
  const opened=commitLocal([use,older,sample.reference,group].map(encode),at+1,'5'.repeat(64));
  assert.equal(opened.ref.root,header.data.root);
  assert.throws(()=>compareLocal(encode(sample),encode(reference),pin,at,'current'));
  assert.throws(()=>compareLocal(encode(change(x=>x.salt='e'.repeat(64))),encode(sample.reference),pin,at,'current'));
  assert.throws(()=>examine(sample,at-1,'current'));
  assert.throws(()=>examine(sample,stamp(res.recent.slot)+1785,'current'));
  assert.equal(examine(sample,at+100000,'historical').scope,'HISTORICAL_ONLY');
});
test('no stale, unfinalized, conflicting or foreign client, no metadata fields',()=>{
  for(const f of [x=>x.state.execution_optimistic=true,x=>delete x.state.finalized,x=>x.first.chain.data.genesis_time='1',
    x=>x.first.after.data.is_optimistic=true,x=>x.second.before.data.el_offline=true,x=>x.first.before.data.is_syncing=true,
    x=>x.second.before.data.head_slot=String(+before.data.head_slot-1),x=>x.second.at+=46,
    x=>x.second.last=selected,x=>x.second.first.finalized=false,x=>x.state.data.finalized.root=selected.data.root,
    x=>x.state.data.previous_justified.root=selected.data.root,x=>x.first.before.identity='fake',
    x=>x.reference.error=1,x=>x.reference.header=selected,x=>x.reference.bootstrap=downloads().one.tip,
    x=>x.reference.bootstrap.data.current_sync_committee_branch.reverse(),x=>x.reference.operator='fake',
    x=>x.chain=1,x=>x.salt='0'.repeat(64)])assert.throws(()=>examine(change(f),at,'current'));
});

test('single explicitly chosen loopback port, fixed GETs only, no archive, cookies, redirects or fallback',async t=>{
  t.mock.method(Date,'now',()=>at*1000);
  for(const p of ['80','1234/','0','http://example.invalid','86599'])await assert.rejects(observe(p));
  const rows={'/eth/v1/beacon/genesis':chain,'/eth/v1/node/syncing':before,'/eth/v1/beacon/headers/finalized':header,
    '/eth/v1/beacon/headers/11912480':selected,'/eth/v1/beacon/states/head/finality_checkpoints':state,
    [endpoint]:bootstrap};
  let fail='';
  const calls=[];
  const s=createServer((req,res)=>{
    calls.push([req.method,req.url,req.headers.authorization,req.headers.cookie]);
    if(req.url===endpoint&&fail==='redirect'){res.writeHead(302,{location:'/unexpected'});res.end();return}
    res.setHeader('Content-Type',req.url===endpoint&&fail==='html'?'text/html':'application/json');
    res.end(req.url===endpoint&&fail==='large'?'x'.repeat(131073):JSON.stringify(rows[req.url]));
  });
  try{
    await new Promise((resolve,reject)=>s.on('error',reject).listen(0,'127.0.0.1',resolve));
    const port=String(s.address().port);
    const actual=await observe(port);
    assert.deepEqual({...actual,salt:sample.salt},sample);
    assert.equal(calls.length,14);
    assert.ok(calls.every(([m,url,a,b])=>m==='GET'&&!a&&!b&&Object.hasOwn(rows,url)));
    assert.equal(calls.filter(([,u])=>u===endpoint).length,1);
    for(fail of ['redirect','html','large'])await assert.rejects(observe(port));
    assert.ok(calls.every(([,url])=>Object.hasOwn(rows,url)));
  }finally{await new Promise(done=>s.close(done))}
});
test('offline comparison echoes no roots, user labels or pins and rejects linked or extra files',()=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'local-source-'));
  const pin=hash(encode(sample));
  const check=(mode,input=pin+'\n')=>spawnSync(process.execPath,[fileURLToPath(new URL('./common-source.mjs',import.meta.url)),mode],
    {input,encoding:'utf8',cwd:tmp.path,timeout:30000});
  try{
    const data=join(tmp.path,'source.json'),ref=join(tmp.path,'reference.json');
    writeFileSync(data,encode(sample),{mode:0o600});
    writeFileSync(ref,encode(sample.reference),{mode:0o600});
    const history=check('historical');
    assert.equal(history.status,0,history.stderr);
    assert.equal(history.stdout,'HISTORICAL_ONLY. No independent trust or custody claim.\n');
    const bad=result=>{
      assert.equal(result.status,2);assert.equal(result.stdout,'');
      assert.equal(result.stderr,'INCOMPLETE. Keep records local. No confirmation.\n');
    };
    bad(check('historical','f'.repeat(64)+'\n'));bad(check('historical',pin+'\nextra'));
    if(Date.now()/1000>=stamp(policy.recent.slot)+1785)bad(check('current'));
    const link=join(tmp.path,'extra');linkSync(ref,link);bad(check('historical'));unlinkSync(link);
    writeFileSync(ref,encode(reference));bad(check('historical'));
  }finally{tmp.remove()}
});

const tag=c=>c.repeat(64);
const localControl={schema:control,chain:11155111,earlier:[tag('1')],fresh:[tag('2'),tag('4')],excluded:[tag('3')]};
const boundary={schema:'caw/sepolia/retained-boundary/1',chain:11155111,heldAt:policy.heldAt,prior:policy.prior};
const other={schema:'caw/sepolia/outside-recent/1',chain:11155111,observedAt:at,
  slot:policy.recent.slot,root:policy.recent.root};
const files=()=>[sample,sample.reference,older,localControl].map(encode);
const notes=()=>[encode(boundary),Buffer.from(hash(encode(sample))+'\n'),encode(other)];
function changed(list,i,fn){
  const rows=list.slice(),parsed=JSON.parse(rows[i]);
  fn(parsed);
  rows[i]=encode(parsed);
  return rows;
}

test('offline preparation derives two separate digests and produces a policy accepted by the unchanged reserve step',()=>{
  const input=files(),marks=notes();
  const raw=preparePolicy(input,marks,at+3);
  assert.deepEqual(JSON.parse(raw),{...policy,method:'outside',referencePin:hash(input[1])});
  assert.notEqual(JSON.parse(raw).referencePin,policy.recent.digest);
  const stored=[raw,input[2],input[1],input[3]];
  const chosen=commitLocal(stored,at+4,tag('5'));
  assert.equal(chosen.ref.root,other.root);
  assert(!raw.includes(encode(localControl)));
  for(const label of [sample.salt,...localControl.fresh,hash(input[0])])assert(!raw.includes(label));
});

test('an unchanged current node alone cannot replace the previously held or separately observed roots',()=>{
  const run=(materials=files(),witness=notes(),time=at+1)=>preparePolicy(materials,witness,time);
  for(const [index,fn] of [
    [0,x=>x.prior.digest=policy.referencePin],[0,x=>x.heldAt=at],[0,x=>x.prior.slot+=8192],
    [0,x=>x.prior.root=other.root],[0,x=>x.chain=1],[0,x=>x.extra='omit'],
    [2,x=>x.root=boundary.prior.root],[2,x=>x.slot-=32],[2,x=>x.observedAt=at+2],
    [2,x=>x.observedAt=stamp(other.slot)+14],[2,x=>x.root=x.root.toUpperCase()],
    [2,x=>x.chain=1],[2,x=>x.identity='omit']
  ])assert.throws(()=>run(files(),changed(notes(),index,fn)));
  for(const [index,fn] of [
    [1,x=>x.at++],[0,x=>x.salt=tag('e')],[2,x=>x.data.current_sync_committee_branch.reverse()],
    [3,x=>x.fresh.pop()],[3,x=>x.fresh.push(tag('3'))],[3,x=>x.fresh.push(tag('1'))],
    [3,x=>x.excluded=[]],[3,x=>x.endpoint='omit']
  ])assert.throws(()=>run(changed(files(),index,fn)));
  const marks=notes();
  for(const v of [marks.slice(1),marks.toReversed(),[marks[0],Buffer.from(hash(files()[1])+'\n'),marks[2]],
    [marks[0],marks[1],Buffer.concat([marks[2],marks[2]])],
    [marks[0],marks[1],Buffer.alloc(513)],[...marks,Buffer.alloc(0)]])
    assert.throws(()=>run(files(),v));
  assert.throws(()=>run(files(),notes(),stamp(other.slot)+1785));
  assert.throws(()=>run(files(),notes(),at-1));
  const wrong=files();
  wrong[1]=encode(reference);
  assert.throws(()=>run(wrong));
});

test('private preparation only accepts retained files, rejects extra inputs and never prints their contents',()=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'local-notes-'));
  const dir=join(tmp.path,'private');
  const command=fileURLToPath(new URL('./common-prepare.mjs',import.meta.url));
  const failed=r=>{
    assert.equal(r.status,2);assert.equal(r.stdout,'');
    assert.equal(r.stderr,'INCOMPLETE. Do not use this directory for a return.\n');
  };
  const paths=notes().map((b,i)=>{
    const path=join(tmp.path,'input-'+i);writeFileSync(path,b,{mode:0o600});return path;
  });
  const run=(args=[],index=[0,1,2])=>{
    const fds=index.map(i=>openSync(paths[i],'r'));
    try{
      const [a,b,c]=fds;
      return spawnSync(process.execPath,[command,...args],{
        encoding:'utf8',cwd:dir,timeout:30000,stdio:[a,'pipe','pipe',b,c]});
    }finally{fds.forEach(fd=>closeSync(fd))}
  };
  try{
    mkdirSync(dir,{mode:0o700});
    files().forEach((bytes,i)=>writeFileSync(join(dir,['source.json','reference.json','prior.json','controls.json'][i]),
      bytes,{mode:0o600}));
    failed(run(['private-selector']));
    failed(run([],[0,2,1]));
    const extra=join(dir,'unexpected.txt');
    writeFileSync(extra,'test');
    failed(run());
    unlinkSync(extra);
    linkSync(paths[0],join(tmp.path,'linked'));
    failed(run());
    unlinkSync(join(tmp.path,'linked'));
    if(Date.now()/1000>=stamp(other.slot)+1785)failed(run());
    const policyFile=join(dir,'policy.json');
    assert.equal(existsSync(policyFile),false);
    writeFileSync(policyFile,'do not replace',{mode:0o600});
    failed(run());
    assert.equal(readFileSync(policyFile,'utf8'),'do not replace');
  }finally{tmp.remove()}
});

// Exercise the actual three regular descriptors and filesystem handoff in
// a child with the synthetic fixture clock. Never a current Sepolia result.
test('synthetic offline file handoff writes the exact policy and no control labels or file pins to the terminal',()=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'fake-policy-'));
  const dir=join(tmp.path,'local');
  const command=fileURLToPath(new URL('./common-prepare.mjs',import.meta.url));
  const open=[];
  try{
    mkdirSync(dir,{mode:0o700});
    const records=files(),external=notes();
    records.forEach((bytes,i)=>writeFileSync(join(dir,['source.json','reference.json','prior.json','controls.json'][i]),
      bytes,{mode:0o600}));
    external.forEach((b,i)=>{
      const path=join(tmp.path,'fictional-'+i);
      writeFileSync(path,b,{mode:0o600});
      open.push(openSync(path,'r'));
    });
    const mockTime="import {mock} from 'node:test';import {pathToFileURL} from 'node:url';"+
      "mock.method(Date,'now',()=>"+String((at+3)*1000)+");await import(pathToFileURL(process.argv[1]).href);";
    const r=spawnSync(process.execPath,['--input-type=module','-e',mockTime,command],{
      cwd:dir,timeout:30000,encoding:'utf8',stdio:[open[0],'pipe','pipe',open[1],open[2]]});
    assert.equal(r.status,0,r.stderr);
    assert.equal(r.stderr,'');
    assert.equal(r.stdout,'LOCAL POLICY ONLY. No independent trust or custody claim.\n');
    const read=readFileSync(join(dir,'policy.json'));
    assert.deepEqual(read,preparePolicy(records,external,at+3));
    assert.deepEqual(commitLocal([read,records[2],records[1],records[3]],at+6,tag('7')).ref,
      {root:other.root,slot:other.slot});
  }finally{open.forEach(fd=>closeSync(fd));tmp.remove()}
});

// Fixed-path outside evidence is optional. These controls assign a test clock
// and either a published header or a different fictional one to the same API.
const paths=['/eth/v1/beacon/genesis','/eth/v1/node/syncing','/eth/v1/beacon/headers/finalized',
  '/eth/v1/beacon/states/head/finality_checkpoints','/eth/v1/beacon/headers/finalized','/eth/v1/node/syncing'];
function fixedData(){
  return JSON.parse(JSON.stringify({schema:'caw/sepolia/local-outside-view/1',chain:11155111,
    began:at,times:Array(6).fill(at),observations:[chain,before,header,state,header,before],salt:tag('e')}));
}
function changedTip(x){
  const [, ,h,r]=x.observations;
  h.data.header.message.body_root='0x'+tag('c');
  const old=h.data.root;
  h.data.root=tree(h.data.header.message);
  assert.notEqual(h.data.root,old);
  for(const entry of Object.values(r.data))if(entry.root===old)entry.root=h.data.root;
  x.observations[4]=structuredClone(h);
}
const identity=raw=>Buffer.from(hash(raw)+'\n');
const derive=(data,now=at)=>{
  const raw=encode(data);
  return outsideNote(raw,identity(raw),now);
};
test('fixed view yields the existing five-field outside note and zero new authority',()=>{
  const raw=derive(fixedData());
  assert.deepEqual(raw,encode(other));
  const marks=notes();
  marks[2]=raw;
  const base=preparePolicy(files(),marks,at+3);
  assert.deepEqual(base,preparePolicy(files(),notes(),at+3));
  const alternate=fixedData();
  changedTip(alternate);
  const different=derive(alternate);
  assert.notDeepEqual(raw,different);
  assert.throws(()=>preparePolicy(files(),[...marks.slice(0,2),different],at+3),/separate recent observation/);
  assert.throws(()=>outsideNote(encode(alternate),identity(encode(fixedData())),at),/outside bytes/);
  const expires=stamp(other.slot)+1800-15;
  assert.deepEqual(derive(fixedData(),expires-1),raw);
  assert.throws(()=>derive(fixedData(),expires),/outside age/);
  assert.throws(()=>derive(fixedData(),expires+1));
  assert.throws(()=>derive(fixedData(),at-1));
});
test('fixed view rejects changed finality, optimistic or stale status, metadata and noncanonical input',()=>{
  const mistakes=[
    x=>x.observations[0].data.genesis_time='123',x=>x.observations[1].data.is_syncing=true,
    x=>x.observations[1].data.sync_distance='1',x=>x.observations[5].data.el_offline=true,
    x=>x.observations[5].data.is_optimistic=true,x=>x.observations[1].data.head_slot='1',
    x=>x.observations[5].data.head_slot=String(+before.data.head_slot-1),
    x=>x.observations[1].operator='synthetic',x=>x.observations[2].data.canonical=false,
    x=>x.observations[2].execution_optimistic=true,x=>x.observations[3].data.finalized.root=selected.data.root,
    x=>x.observations[3].data.finalized.epoch='1',x=>x.observations[3].execution_optimistic=true,
    x=>x.observations[4].finalized=false,x=>x.observations[4]=selected,
    x=>x.observations[4].data.header.signature='0x'+'cf'.repeat(96),
    x=>x.observations.reverse(),x=>x.observations.pop(),x=>x.times.push(at),x=>x.times[2]--,
    x=>x.times[2]=String(at),x=>x.began-=46,x=>x.times[5]+=1,x=>x.chain=1,
    x=>x.schema+='bad',x=>x.selector='synthetic',x=>x.salt=tag('0')
  ];
  for(const mutate of mistakes){
    const value=fixedData();
    mutate(value);assert.throws(()=>derive(value),String(mutate));
  }
  const raw=encode(fixedData());
  for(const v of [Buffer.concat([raw,Buffer.from(' ')]),Buffer.from('{"data":0,"data":1}'),Buffer.alloc(65537)])
    assert.throws(()=>outsideNote(v,identity(v),at));
  assert.throws(()=>outsideNote(raw,Buffer.from(hash(raw)),at));
});

async function localPeer(callback){
  const log=[];
  let options={data:fixedData(),fail:''};
  const server=createServer((req,res)=>{
    const i=log.length%paths.length;
    log.push([req.method,req.url,req.headers.authorization,req.headers.cookie,req.headers.referer]);
    const payload=options.data.observations[i];
    if(!payload){res.writeHead(404);res.end();return}
    if(i===2&&options.fail==='redirect'){res.writeHead(302,{location:'/unlisted'});res.end();return}
    res.setHeader('Content-Type',i===2&&options.fail==='type'?'text/html':'application/json');
    if(i===2){
      if(options.fail==='headers')res.setHeader('X-Field','x'.repeat(8192));
      if(options.fail==='ambiguous')res.setHeader('Content-Type',['application/json','text/html']);
      if(options.fail==='compressed')res.setHeader('Content-Encoding','gzip');
      if(options.fail==='overflow'){res.end('x'.repeat(8193));return}
      if(options.fail==='bom'){res.end('\ufeff'+JSON.stringify(payload));return}
    }
    res.end(JSON.stringify(payload));
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  try{await callback(String(server.address().port),log,options)}
  finally{server.closeAllConnections();await new Promise(done=>server.close(done))}
}
test('two different targets produce identical fixed GETs without root, slot, token, bootstrap or fallback',async t=>{
  t.mock.method(Date,'now',()=>at*1000);
  await localPeer(async(port,log,options)=>{
    for(const value of ['80','5052/a','127.0.0.1','https://example.invalid','65536',null])
      await assert.rejects(observeOutside(value));
    assert.equal(log.length,0);
    const expected=paths.map(p=>['GET',p,undefined,undefined,undefined]);
    const primary=await observeOutside(port);
    assert.deepEqual(log,expected);
    changedTip(options.data);
    const alternate=await observeOutside(port);
    assert.deepEqual(log.slice(6),expected);
    assert.notDeepEqual(outsideNote(primary,identity(primary),at),outsideNote(alternate,identity(alternate),at));
    for(const failure of ['redirect','overflow','type','headers','ambiguous','compressed','bom']){
      log.length=0;options.fail=failure;
      await assert.rejects(observeOutside(port));
      assert.deepEqual(log,expected.slice(0,3));
    }
  });
});

test('fixed capture and offline extraction are quiet, owner-only, one-use files with a separate pin',async()=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'outside-test-'));
  const dir=join(tmp.path,'observe'),extract=join(tmp.path,'read');
  const command=fileURLToPath(new URL('./common-source.mjs',import.meta.url));
  const invoke=(cwd,args,fd='ignore',s=at)=>new Promise((resolve,reject)=>{
    const code="import {mock} from 'node:test';import {pathToFileURL} from 'node:url';"+
      "mock.method(Date,'now',()=>"+String(s*1000)+");await import(pathToFileURL(process.argv[1]).href);";
    const c=spawn(process.execPath,['--input-type=module','-e',code,command,...args],{
      cwd,timeout:18000,stdio:[fd,'pipe','pipe']});
    let out='',err='';
    c.stdout.on('data',b=>out+=b);c.stderr.on('data',b=>err+=b);
    c.on('error',reject);c.on('close',status=>resolve({out,err,status}));
  });
  const failure=r=>assert.deepEqual(r,{out:'',err:'INCOMPLETE. Keep records local. No confirmation.\n',status:2});
  try{
    mkdirSync(dir,{mode:0o700});mkdirSync(extract,{mode:0o700});
    await localPeer(async(port,log)=>{
      assert.deepEqual(await invoke(dir,['observe-outside',port]),{out:
        'LOCAL OUTSIDE VIEW ONLY. Retain the pin separately. No trust claim.\n',err:'',status:0});
      assert.equal(log.length,6);
      failure(await invoke(dir,['observe-outside',port]));assert.equal(log.length,6);
    });
    const view=readFileSync(join(dir,'outside-view.json')),pin=join(dir,'keep-apart.txt');
    assert.deepEqual(readFileSync(pin),identity(view));
    const read=(where=extract,s=at,path=pin,extra=[])=>{
      const fd=openSync(path,'r');
      return invoke(where,['extract-outside',...extra],fd,s).finally(()=>closeSync(fd));
    };
    failure(await read(dir));
    const path=join(extract,'outside-view.json'),result=join(extract,'recent.json');
    writeFileSync(path,view,{mode:0o600});
    failure(await read(extract,at,pin,['unexpected']));
    failure(await read(extract,at-1));failure(await read(extract,stamp(other.slot)+1785));
    const tampered=join(tmp.path,'different.txt');
    writeFileSync(tampered,tag('9')+'\n',{mode:0o600});
    failure(await read(extract,at,tampered));
    const second=join(tmp.path,'linked');linkSync(pin,second);
    failure(await read());unlinkSync(second);
    linkSync(path,second);failure(await read());unlinkSync(second);
    assert(!existsSync(result));
    assert.deepEqual(await read(extract,at+1),{out:
      'LOCAL NOTE ONLY. No sender, origin or custody authenticated.\n',err:'',status:0});
    assert.deepEqual(readFileSync(result),encode(other));
    failure(await read());
    assert.deepEqual(readFileSync(result),encode(other));
    assert.deepEqual(readFileSync(path),view);
    const keep=notes();keep[2]=readFileSync(result);
    assert.deepEqual(preparePolicy(files(),keep,at+3),preparePolicy(files(),notes(),at+3));
  }finally{tmp.remove()}
});

// R-03 controls. Clocks and interruptions are simulated in this file or
// a disposable test child only. No production flag can select these cases.
test('monotonic sampling stops one nanosecond after 45 seconds even with the same integer wall time',()=>{
  for(const [wall,elapsed] of [[0,0n],[44,44_000_000_000n],[45,45_000_000_000n],[43,45_000_000_000n]])
    checkSampleTime(at,at,at+wall,elapsed);
  for(const [wall,elapsed] of [[45,45_000_000_001n],[45,45_020_000_000n],[46,45_000_000_000n],
    [46,46_000_000_000n],[42,45_000_000_000n],[45,42_000_000_000n],[0,-1n],[45,45]])
    assert.throws(()=>checkSampleTime(at,at,at+wall,elapsed),/sampling clock/);
  assert.throws(()=>checkSampleTime(at,at+2,at+1,1_000_000_000n),/sampling clock/);
});

const warning='UNCONFIRMED.txt';
const command=fileURLToPath(new URL('./common-source.mjs',import.meta.url));
const expiry=stamp(other.slot)+1785;
async function interruptAt(cwd,args,trigger,action,fd='ignore'){
  const code=[
    "import {mock} from 'node:test';import {pathToFileURL} from 'node:url';",
    "import {existsSync,writeFileSync,renameSync} from 'node:fs';",
    "const trigger="+JSON.stringify(trigger)+",action="+JSON.stringify(action)+";",
    "mock.method(Date,'now',()=>{",
    " if(!existsSync(trigger))return "+String(at*1000)+";",
    " if(!existsSync('UNCONFIRMED.txt'))process.exit(81);",
    " if(action==='exit')process.exit(42);",
    " if(action==='marker'){renameSync('UNCONFIRMED.txt','retained');writeFileSync('UNCONFIRMED.txt','reserved',{flag:'wx',mode:0o600});}",
    " if(action==='race')writeFileSync('recent.json','reserved',{flag:'wx',mode:0o600});",
    " if(action==='switch'){renameSync('recent.json','moved');writeFileSync('recent.json','other',{flag:'wx',mode:0o600});}",
    " return action==='race'||action==='marker'?"+String(at*1000)+":action==='back'?"+String((at-1)*1000)+":"+String(expiry*1000)+";",
    "});await import(pathToFileURL(process.argv[1]).href);"
  ].join('\n');
  const status=await new Promise((resolve,reject)=>{
    const c=spawn(process.execPath,['--input-type=module','-e',code,command,...args],{
      cwd,timeout:18000,stdio:[fd,'pipe','pipe']});
    let out='',err='';
    c.stdout.on('data',b=>out+=b);c.stderr.on('data',b=>err+=b);
    c.on('error',reject);c.on('close',status=>resolve({out,err,status}));
  });
  assert.deepEqual(status,action==='exit'?{out:'',err:'',status:42}:
    {out:'',err:'INCOMPLETE. Keep records local. No confirmation.\n',status:2});
  if(action==='marker')assert.equal(readFileSync(join(cwd,warning),'utf8'),'reserved');
  else assert.match(readFileSync(join(cwd,warning),'utf8'),/^Unconfirmed local files/);
}

test('outside capture leaves a warning on staged or final clock failures, and on abrupt exit',async()=>{
  await localPeer(async(port,log)=>{
    for(const [trigger,action] of [['keep-apart.txt.pending','expired'],['keep-apart.txt','expired'],
      ['keep-apart.txt','back'],['keep-apart.txt','exit']]){
      const tmp=mkdtempDisposableSync(join(tmpdir(),'local-view-'));
      try{
        log.length=0;
        await interruptAt(tmp.path,['observe-outside',port],trigger,action);
        assert.equal(log.length,6);
        const names=action==='exit'?[warning,'keep-apart.txt','outside-view.json']:[warning];
        assert.deepEqual(readdirSync(tmp.path).sort(),names.sort());
        if(action==='exit'){
          const v=readFileSync(join(tmp.path,'outside-view.json'));
          assert.deepEqual(identity(v),readFileSync(join(tmp.path,'keep-apart.txt')));
        }
      }finally{tmp.remove()}
    }
  });
});

test('extraction preserves the view, separate pin and unrelated files on rejection or interruption',async()=>{
  for(const [trigger,action] of [['recent.json.pending','expired'],['recent.json','expired'],
    ['recent.json','back'],['recent.json.pending','race'],['recent.json','switch'],['recent.json','marker'],['recent.json','exit']]){
    const tmp=mkdtempDisposableSync(join(tmpdir(),'local-note-'));
    try{
      const dir=join(tmp.path,'read'),pin=join(tmp.path,'pin');
      mkdirSync(dir,{mode:0o700});
      const bytes=encode(fixedData()),original=join(dir,'outside-view.json');
      writeFileSync(original,bytes,{mode:0o600});
      writeFileSync(pin,identity(bytes),{mode:0o600});
      const fd=openSync(pin,'r');
      try{await interruptAt(dir,['extract-outside'],trigger,action,fd)}finally{closeSync(fd)}
      assert.deepEqual(readFileSync(original),bytes);
      assert.deepEqual(readFileSync(pin),identity(bytes));
      const note=join(dir,'recent.json');
      if(action==='exit')assert.deepEqual(readFileSync(note),encode(other));
      else if(action==='race')assert.equal(readFileSync(note,'utf8'),'reserved');
      else if(action==='switch')assert.equal(readFileSync(note,'utf8'),'other');
      else if(action==='marker')assert.deepEqual(readdirSync(dir).sort(),[warning,'outside-view.json','retained'].sort());
      else assert.deepEqual(readdirSync(dir).sort(),[warning,'outside-view.json'].sort());
      // A retained warning must block a retry even under a valid clock.
      const live=openSync(pin,'r');
      try{
        const cmd="import {mock} from 'node:test';import {pathToFileURL} from 'node:url';"+
          "mock.method(Date,'now',()=>"+String(at*1000)+");await import(pathToFileURL(process.argv[1]).href);";
        const check=spawnSync(process.execPath,['--input-type=module','-e',cmd,command,'extract-outside'],
          {cwd:dir,timeout:18000,encoding:'utf8',stdio:[live,'pipe','pipe']});
        assert.equal(check.status,2);
        assert.equal(check.stdout,'');
      }finally{closeSync(live)}
    }finally{tmp.remove()}
  }
});

// R-04. Interpose at exactly the final directory sync in a disposable child.
// No failure switch or alternative clock is available in the real command.
const finalCases=['complete','sync','withdraw','unmarked','occupied','killed','lost'];
async function finalSync(cwd,args,outputs,scenario,fd='ignore'){
  const script=[
    "import fs from 'node:fs';import {mock} from 'node:test';",
    "import {syncBuiltinESMExports} from 'node:module';import {pathToFileURL} from 'node:url';",
    "const scenario="+JSON.stringify(scenario)+",outputs="+JSON.stringify(outputs)+";",
    "const sync=fs.fsyncSync,unlink=fs.unlinkSync,open=fs.openSync;",
    "let reached=false;const marker='UNCONFIRMED.txt';",
    "mock.method(Date,'now',()=>"+String(at*1000)+");",
    "mock.method(fs,'fsyncSync',fd=>{",
    " if(!reached&&fs.fstatSync(fd).isDirectory()&&!fs.existsSync(marker)&&outputs.every(f=>fs.existsSync(f))){",
    "  reached=true;",
    "  if(scenario==='killed')process.kill(process.pid,'SIGKILL');",
    "  if(scenario==='occupied')fs.writeFileSync(marker,'reserved',{mode:0o600,flag:'wx'});",
    "  if(!['complete','lost'].includes(scenario))throw Error('final sync');",
    " }",
    " return sync(fd);",
    "});",
    "mock.method(fs,'unlinkSync',f=>{",
    " if(reached&&outputs.includes(f)&&['withdraw','unmarked'].includes(scenario))throw Error('withdrawal');",
    " return unlink(f);",
    "});",
    "mock.method(fs,'openSync',(f,...args)=>{",
    " if(reached&&f===marker&&scenario==='unmarked')throw Error('warning');",
    " return open(f,...args);",
    "});",
    "syncBuiltinESMExports();process.on('exit',()=>{if(!reached)process.exitCode=81});",
    "await import(pathToFileURL(process.argv[1]).href);"
  ].join('\n');
  const outcome=await new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,['--input-type=module','-e',script,command,...args],
      {cwd,timeout:18000,stdio:[fd,scenario==='lost'?'ignore':'pipe','pipe']});
    let out='',err='';
    proc.stdout?.on('data',x=>out+=x);
    proc.stderr.on('data',x=>err+=x);
    proc.on('error',reject);
    proc.on('close',(status,signal)=>resolve({status,signal,out,err}));
  });
  const report=args[0]==='observe-outside'
    ?'LOCAL OUTSIDE VIEW ONLY. Retain the pin separately. No trust claim.\n'
    :'LOCAL NOTE ONLY. No sender, origin or custody authenticated.\n';
  const exited=['complete','lost'].includes(scenario),killed=scenario==='killed';
  assert.deepEqual(outcome,{
    status:killed?null:exited?0:2,signal:killed?'SIGKILL':null,
    out:scenario==='complete'?report:'',
    err:exited||killed?'':'INCOMPLETE. Keep records local. No confirmation.\n'
  },scenario);
  const marked=['sync','withdraw','occupied'].includes(scenario);
  const left=exited||killed||scenario==='withdraw'||scenario==='unmarked';
  const inputs=args[0]==='extract-outside'?['outside-view.json']:[];
  assert.deepEqual(readdirSync(cwd).sort(),[
    ...inputs,...(left?outputs:[]),...(marked?[warning]:[])
  ].sort(),scenario);
  if(marked){
    const text=readFileSync(join(cwd,warning),'utf8');
    if(scenario==='occupied')assert.equal(text,'reserved');
    else assert.match(text,/^Unconfirmed local files/);
  }
  return left;
}

test('final sync of the six-request outside view requires both process observations',async()=>{
  await localPeer(async(port,log)=>{
    for(const scenario of finalCases){
      const tmp=mkdtempDisposableSync(join(tmpdir(),'view-sync-'));
      try{
        log.length=0;
        const left=await finalSync(tmp.path,['observe-outside',port],['outside-view.json','keep-apart.txt'],scenario);
        assert.equal(log.length,6);
        if(left){
          const raw=readFileSync(join(tmp.path,'outside-view.json'));
          const pin=readFileSync(join(tmp.path,'keep-apart.txt'));
          assert.deepEqual(pin,identity(raw));
          assert.deepEqual(outsideNote(raw,pin,at),encode(other));
        }
      }finally{tmp.remove()}
    }
  });
});

test('final sync of an extracted note can leave identical bytes even without a warning',async()=>{
  const view=encode(fixedData()),pin=identity(view);
  let completed;
  for(const scenario of finalCases){
    const tmp=mkdtempDisposableSync(join(tmpdir(),'note-sync-'));
    try{
      const dir=join(tmp.path,'read'),apart=join(tmp.path,'pin');
      mkdirSync(dir,{mode:0o700});
      const original=join(dir,'outside-view.json');
      writeFileSync(original,view,{mode:0o600,flag:'wx'});
      writeFileSync(apart,pin,{mode:0o600,flag:'wx'});
      const fd=openSync(apart,'r');
      let left;
      try{left=await finalSync(dir,['extract-outside'],['recent.json'],scenario,fd)}finally{closeSync(fd)}
      assert.deepEqual(readFileSync(original),view);
      assert.deepEqual(readFileSync(apart),pin);
      if(left){
        const note=readFileSync(join(dir,'recent.json'));
        assert.deepEqual(note,encode(other));
        if(scenario==='complete')completed=note;
        else assert.deepEqual(note,completed);
      }
    }finally{tmp.remove()}
  }
});
