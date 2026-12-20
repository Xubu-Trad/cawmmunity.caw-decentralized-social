// Test data lives only in temporary private directories. The offline
// receiver has no access to the projector's storage table or the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {chmodSync,mkdtempDisposableSync,readdirSync,readFileSync,statSync,
  symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {examples} from './combine-check.mjs';
import {start,repair} from './plan.mjs';
import {answer} from './project.mjs';
import {fromProofs,fromTables} from './account.mjs';
import {split} from './pieces.mjs';
import {storeLocation,install} from '../logbook/private-files.mjs';
import {scopeFor,proofName} from './refill-scope.mjs';
import {offline} from './refill.mjs';
import {reopen} from './reopen.mjs';

const posix=process.platform==='win32'?test.skip:test;
const samples=examples();
const program=fileURLToPath(new URL('./reopen.mjs',import.meta.url));
const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
const keep=(path,bytes)=>writeFileSync(path,bytes,{mode:0o600});
const readNames=dirs=>dirs.map(dir=>readdirSync(dir).sort().map(name=>{
  const p=join(dir,name);return [name,statSync(p).mtimeMs,readFileSync(p)];
}));
const claims=x=>[x.account,x.pool,x.walletTokens,x.walletNonce];
function setup(t,x,{bothHeaders=true}={}){
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-offline-'));
  t.after(()=>temp.remove());
  const {pins,roles,frame,headers}=x,root=temp.path;
  const opts={...pins,roles,compact:false};
  const dirs=['first','second'].map(n=>storeLocation(join(root,n),scopeFor(opts),true));
  const rows=JSON.parse(frame)[1];
  for(const [i,row] of rows.entries())for(const [j,dir] of dirs.entries()){
    if(bothHeaders||i%2===j)install(dir,'header-'+(pins.point+i)+'.json',encode(row));
  }
  const full=start(headers,roles,pins),short=start(headers,roles,pins,{compact:true});
  function project(q){return answer(frame,pins,q).raw;}
  function put(index,queries){
    for(const q of queries){
      const part=project([q]);
      assert.equal(part.toString().trim().split('\n').length,1);
      install(dirs[index],proofName(q),part);
    }
  }
  const expected=fromTables([...headers,split(frame).state],pins);
  return {opts,dirs,put,full,short,expected,root,project};
}

posix('combine split start and compact replies after both local sources have gone',async t=>{
  for(const x of samples){
    const {opts,dirs,put,short,full,project,expected}=setup(t,x);
    put(0,[full[0],full[2]]);
    put(1,[short[1],short[2],short[3]]);
    let raw=[project(short)];
    for(let i=0;i<3;i++){
      const q=repair(x.headers,x.roles,raw,x.pins);
      if(!q.length)break;
      put(1,q);
      raw.push(project(q));
    }
    // Neither store on its own can authorize a complete holdings result.
    await assert.rejects(offline(dirs[0],opts),/missing storage proof/);
    await assert.rejects(offline(dirs[1],{...opts,compact:true}),/missing storage proof/);
    for(const dir of dirs){
      const part=reopen([dir],opts);
      assert.deepEqual(Object.keys(part),['missing']);
      assert(part.missing.length>0);
    }
    const before=readNames(dirs);
    const a=reopen(dirs,opts),b=reopen(dirs.toReversed(),opts);
    assert.deepEqual(a.missing,[]);
    assert.deepEqual(claims(a.view),claims(expected));
    assert.equal(a.view.status,'INCOMPLETE_HISTORY');
    assert.equal(a.view.checkedPublications,0);
    assert.equal(a.view.operatorIndependenceProved,false);
    assert.equal(a.view.tipAuthenticationEstablished,false);
    assert.deepEqual(a.view,fromProofs(x.headers,x.roles,[a.proofs],x.pins));
    assert.deepEqual(a,b);
    assert.deepEqual(before,readNames(dirs));
  }
});

posix('split headers are checked against the external hash and rechecked on every open',t=>{
  const x=samples.find(x=>x.pins.point<x.pins.end);
  const {opts,dirs,put,full,project,expected}=setup(t,x,{bothHeaders:false});
  put(0,full);
  const q=repair(x.headers,x.roles,[project(full)],x.pins);
  put(1,q);
  for(const dir of dirs)assert.throws(()=>reopen([dir],opts),/missing header/);
  assert.deepEqual(claims(reopen(dirs,opts).view),claims(expected));
  const p=join(dirs[0],'header-'+opts.point+'.json');
  const v=JSON.parse(readFileSync(p));v[3]='0x'+'00'.repeat(32);keep(p,encode(v));
  assert.throws(()=>reopen(dirs,opts),/header hash/);
  assert.throws(()=>reopen([dirs[0],dirs[0]],opts),/duplicate directory/);
  assert.throws(()=>reopen(dirs,{...opts,tip:'0x'+'fa'.repeat(32)}),/different pins/);
  assert.throws(()=>reopen(dirs,{...opts,roles:x.roles.toReversed()}));
});

posix('a bad duplicate cannot be hidden by a good source and the receiver opens only this selection',t=>{
  const x=samples[1];
  const {opts,dirs,put,full}=setup(t,x);
  put(0,full);
  put(1,full);
  const path=join(dirs[1],proofName(full[1]));
  const original=readFileSync(path);
  const other=readFileSync(join(dirs[1],proofName(full[2])));
  keep(path,other);
  assert.throws(()=>reopen(dirs,opts));
  keep(path,original);
  chmodSync(path,0o644);
  assert.throws(()=>reopen(dirs,opts),/private file/);
  unlinkSync(path);
  symlinkSync(join(dirs[0],proofName(full[1])),path);
  assert.throws(()=>reopen(dirs,opts),/private file/);
  unlinkSync(path);
  keep(path,Buffer.concat([original,Buffer.from(' ')]));
  assert.throws(()=>reopen(dirs,opts),/noncanonical cache/);
  unlinkSync(path);
  keep(join(dirs[1],'storage-'+'8'.repeat(64)+'.json'),'unrelated');
  assert(reopen(dirs,opts).missing.length>0);
});

posix('a carried file may supply only currently missing verified keys',t=>{
  for(const x of [samples[0],samples[1]]){
    const {opts,dirs,put,short,full,project,expected}=setup(t,x);
    put(0,[full[0],full[1]]);
    put(1,[short[3]]);
    for(const restoreStart of [false,true]){
      const replies=[];
      let r=reopen(dirs,opts,{restoreStart,replies});
      assert.equal(r.missing.length,1);
      assert.equal(r.missing[0].params[1].length,restoreStart?8:6);
      assert.deepEqual(r.missing[0].params[2],full[2].params[2]);
      // Split one reply in two. The next plan can ask only for the remainder.
      const subset=structuredClone(r.missing);
      subset[0].params[1]=subset[0].params[1].slice(0,2);
      replies.push(project(subset));
      r=reopen(dirs,opts,{restoreStart,replies});
      assert.deepEqual(Object.keys(r),['missing']);
      assert(!r.missing.some(q=>q.params[1].some(k=>subset[0].params[1].includes(k))));
      while(r.missing.length){
        assert(replies.length<=4);
        replies.push(project(r.missing));
        r=reopen(dirs,opts,{restoreStart,replies});
      }
      assert.deepEqual(claims(r.view),claims(expected));
      assert.throws(()=>reopen(dirs,opts,{restoreStart,replies:replies.concat(replies[0])}),/unused replies/);
    }
    const raw=project([short[2]]),bad=JSON.parse(raw);
    bad.storageProof[0].value='0xffffffffffffffff';
    for(const reply of [encode(bad),project([full[0]]),project([full[2]]),Buffer.concat([raw,raw]),
      encode(['local-zero-v1']),Buffer.from('not proof')]){
      assert.throws(()=>reopen(dirs,opts,{replies:[reply]}));
    }
  }
});

posix('a fresh process with read-only files reopens without an archive endpoint',t=>{
  const {opts,dirs,root,put,full,project,expected}=setup(t,samples[0]);
  const rolesPath=join(root,'programs.json');
  keep(rolesPath,JSON.stringify(opts.roles));
  put(0,[full[0],full[1]]);
  put(1,[full[3]]);
  const name=opts.name,paths=[...dirs];
  function run(mode,success,extra=[],selected=name){
    const base=fileURLToPath(new URL('../../../../../',import.meta.url));
    const result=spawnSync(process.execPath,['--permission','--allow-fs-read='+base,
      '--allow-fs-read='+root,program,mode,'repair',
      String(opts.point),String(opts.end),opts.tip,opts.binding,rolesPath,...paths,...extra],
      {cwd:root,input:selected+'\n',encoding:'utf8',timeout:30000});
    assert.equal(result.status,success?0:2,result.stderr);
    if(!success){
      assert.equal(result.stdout,'');
      assert.match(result.stderr,/INCOMPLETE/);
      for(const s of [name,opts.tip,opts.binding,root,opts.roles[0][0]])assert(!result.stderr.includes(s));
    }
    return result.stdout;
  }
  run('--read',false);
  run('--pack',false);
  const single=JSON.parse(run('--plan',true));
  const sent=join(root,'reply.ndjson');
  keep(sent,project([single]));
  const before=readNames(dirs);
  assert.deepEqual(claims(JSON.parse(run('--read',true,['--',sent]))),claims(expected));
  assert.equal(run('--plan',true,['--',sent]),'');
  assert(run('--pack',true,['--',sent]).length>0);
  run('--read',false,['--',sent,sent]);
  run('--plan',false,['--']);
  run('--plan',false,[],'invalid selector');
  chmodSync(sent,0o644);
  run('--read',false,['--',sent]);
  assert.deepEqual(before,readNames(dirs));
});
