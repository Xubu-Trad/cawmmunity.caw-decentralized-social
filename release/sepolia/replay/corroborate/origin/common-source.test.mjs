// Synthetic local responses around public testnet headers. This is not an operator return.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,writeFileSync,linkSync,unlinkSync,openSync,closeSync,existsSync,readFileSync,mkdirSync} from 'node:fs';
import {observe,compareLocal,examine} from './common-source.mjs';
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
