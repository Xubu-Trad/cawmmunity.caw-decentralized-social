// Local ordinary-RPC fault tests, using only the public invented corpus.
// Projection is confined to the fixture. The production receiver never imports it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,chmodSync,unlinkSync,mkdtempDisposableSync,readdirSync,symlinkSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {examples,measure} from './combine-check.mjs';
import {fromProofs} from './account.mjs';
import {answer} from './project.mjs';
import {refill,offline,Gap} from './refill.mjs';

const local=process.platform==='win32'?test.skip:test;
const corpus=examples();
const rows=readFileSync(new URL('../logbook/example/blocks.ndjson',import.meta.url),'utf8')
  .trim().split('\n').map(line=>JSON.parse(line));
const options=(x,compact=false)=>({...x.pins,roles:x.roles,compact});
const paths=dir=>readdirSync(dir).filter(n=>n.startsWith('storage-'));
function box(t){
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-holdings-test-'));
  t.after(()=>temp.remove());
  return join(temp.path,'trial');
}
function source(x,req){
  switch(req.method){
  case 'eth_chainId':return '0xaa36a7';
  case 'eth_getBlockByNumber': {
    const block=structuredClone(rows.find(row=>row.number===req.params[0]));
    if(x===corpus[0]){
      block.stateRoot=JSON.parse(x.frame)[1][0][3];
      block.hash=x.pins.tip;
    }
    return block;
  }
  case 'eth_getProof': {
    const result=answer(x.frame,x.pins,[req]);
    assert.equal(result.retainedZero,0);
    assert.equal(result.responses.length,1);
    return result.responses[0];
  }
  default:throw Error('unexpected method');
  }
}
async function server(t,fn){
  const calls=[];
  const s=createServer(async(req,res)=>{
    try{
      assert.equal(req.method,'POST');
      assert.equal(req.headers.authorization,undefined);
      assert.equal(req.headers.cookie,undefined);
      assert.equal(req.url,'/');
      const parts=[];
      for await(const c of req)parts.push(c);
      const request=JSON.parse(Buffer.concat(parts));
      calls.push(request);
      const result=await fn(request,res);
      if(!res.writableEnded)res.end(JSON.stringify({jsonrpc:'2.0',id:request.id,result}));
    }catch{res.writeHead(503);res.end()}
  });
  s.listen(0,'127.0.0.1');
  await once(s,'listening');
  const stop=async()=>{if(s.listening){const done=once(s,'close');s.close();s.closeAllConnections();await done}};
  t.after(stop);
  return {url:'http://127.0.0.1:'+s.address().port,calls,stop};
}
async function cli(args,name){
  const child=spawn(process.execPath,[fileURLToPath(new URL('./refill.mjs',import.meta.url)),...args],
    {stdio:['pipe','pipe','pipe'],windowsHide:true});
  const stdout=[],stderr=[];
  child.stdout.on('data',b=>stdout.push(b));
  child.stderr.on('data',b=>stderr.push(b));
  const done=once(child,'close');
  child.stdin.end(name+'\n');
  const [code]=await done;
  return {code,out:Buffer.concat(stdout),err:Buffer.concat(stderr).toString()};
}

local('stop after an omitted registry and reopen with the builder and first source absent',async t=>{
  const x=corpus[2],dir=box(t),rolesFile=dir+'.roles';
  writeFileSync(rolesFile,JSON.stringify(x.roles),{mode:0o600});
  const {name,point,end,tip,binding}=x.pins;
  const args=[dir,'start',String(point),String(end),tip,binding,rolesFile];
  const first=await server(t,r=>r.params[0]===x.roles[1][0]?null:source(x,r));
  const result=await cli(['--collect',...args,first.url],name);
  assert.equal(result.code,2);
  assert.equal(result.out.length,0);
  assert.match(result.err,/Missing verified storage proof/);
  assert.doesNotMatch(result.err,/fern|mist|0x|127\.0\.0|caw-holdings/);
  assert.equal(paths(dir).length,3);
  await first.stop();
  const incomplete=await cli(['--offline',...args],name);
  assert.equal(incomplete.code,2);
  assert.equal(incomplete.out.length,0);
  const replacement=await server(t,r=>source(x,r));
  const resumed=await cli(['--collect',...args,replacement.url],name);
  assert.equal(resumed.code,0,resumed.err);
  const report=JSON.parse(resumed.out);
  assert.equal(report.reopenedFromDisk,true);
  assert.equal(report.disk,5);
  assert.equal(report.network[0].accepted,2);
  assert.equal(report.independenceEstablished,false);
  assert(!resumed.out.includes(name));
  assert.deepEqual(replacement.calls.map(r=>r.method),['eth_chainId','eth_getProof','eth_getProof']);
  assert.deepEqual(replacement.calls.slice(1).map(r=>r.params[0]),[x.roles[1][0],x.roles[2][0]]);
  for(const r of replacement.calls.slice(1)){
    assert.equal(r.params[2].requireCanonical,true);
    assert.equal(r.params[2].blockHash,rows.find(row=>row.number==='0xb').hash);
    assert(!JSON.stringify(r).includes(name));
  }
  await replacement.stop();
  const view=await cli(['--offline',...args],name);
  assert.equal(view.code,0,view.err);
  const bundle=await cli(['--pack',...args],name);
  assert.equal(bundle.code,0,bundle.err);
  assert(bundle.out.equals(measure(x,false).bytes));
  assert.deepEqual(JSON.parse(view.out),fromProofs(x.headers,x.roles,[bundle.out],x.pins));
  assert.equal(JSON.parse(view.out).status,'INCOMPLETE_HISTORY');
  assert.equal(JSON.parse(view.out).checkedPublications,0);
});

local('recheck every header and proof, both strategies, both points, both names and the unstaked example',async t=>{
  for(const x of corpus){
    const dir=box(t),rpc=await server(t,r=>source(x,r));
    for(const compact of [false,true]){
      const opts=options(x,compact);
      const summary=await refill(dir,opts,[rpc.url]);
      assert.equal(summary.rounds,x===corpus[0]?1:(compact?3:2));
      const {proofs,view}=await offline(dir,opts);
      assert(proofs.equals(measure(x,compact).bytes));
      assert.equal(view.tipAuthenticationEstablished,false);
      assert.equal(view.transferHistoryRecovered,false);
      assert.equal(view.signingAuthorityRecovered,false);
      assert.equal(view.operatorIndependenceProved,false);
      const n=rpc.calls.length;
      const cached=await refill(dir,opts,[rpc.url]);
      assert.equal(cached.disk,summary.headers+summary.records);
      assert.equal(rpc.calls.length,n);
    }
    assert.equal(statSync(dir).mode&0o077,0);
    for(const f of readdirSync(dir))assert.equal(statSync(join(dir,f)).mode&0o077,0);
    await rpc.stop();
  }
});

local('do not accept another block, swapped keys, a malformed reply or a false account. Ask a replacement only for the gap',async t=>{
  const x=corpus[1],opts=options(x),dir=box(t);
  const bad=await server(t,(r,res)=>{
    const value=source(x,r);
    if(r.method==='eth_getBlockByNumber'&&r.params[0]==='0xb')value.stateRoot='0x'+'ff'.repeat(32);
    if(r.method==='eth_getProof'){
      if(r.params[0]===x.roles[0][0])value.storageProof.pop();
      if(r.params[0]===x.roles[1][0]){
        res.end('{"id":1,"id":'+r.id+',"jsonrpc":"2.0","result":'+JSON.stringify(value)+'}');
      }
      if(r.params[0]===x.roles[3][0])value.balance='0x123456';
    }
    return value;
  });
  const ok=await server(t,r=>source(x,r));
  const m=await refill(dir,opts,[bad.url,ok.url]);
  assert.equal(m.network[0].invalid,3);
  assert.equal(m.network[0].unavailable,1);
  assert.equal(m.network[1].accepted,4);
  assert.deepEqual(ok.calls.filter(q=>q.method==='eth_getProof').map(q=>q.params[0]),[0,1,3].map(i=>x.roles[i][0]));
  assert.equal(ok.calls.filter(q=>q.method==='eth_getBlockByNumber').length,1);
  assert.equal((await offline(dir,opts)).view.accountHistoryComplete,false);
});

local('corrupt disk entries, symlinks and broad permissions stop before any retry. Resume with separately supplied pins only',async t=>{
  const x=corpus[3],opts=options(x,true),dir=box(t),rpc=await server(t,r=>source(x,r));
  await refill(dir,opts,[rpc.url]);
  const n=rpc.calls.length;
  const get=o=>refill(dir,o,[rpc.url]);
  await assert.rejects(get({...opts,point:11}));
  await assert.rejects(get({...opts,tip:'0x'+'11'.repeat(32)}));
  await assert.rejects(get({...opts,binding:'b'.repeat(64)}));
  await assert.rejects(get({...opts,roles:[...opts.roles].reverse()}));
  const f=join(dir,paths(dir)[0]),was=readFileSync(f);
  chmodSync(f,0o644);
  await assert.rejects(get(opts));
  chmodSync(f,0o600);
  const row=JSON.parse(was);
  row.nonce='0xabc';
  writeFileSync(f,JSON.stringify(row)+'\n');
  await assert.rejects(get(opts));
  await assert.rejects(offline(dir,opts));
  unlinkSync(f);
  symlinkSync(join(dir,'.scope'),f);
  await assert.rejects(get(opts));
  unlinkSync(f);
  writeFileSync(f,was,{mode:0o600});
  assert.equal(rpc.calls.length,n);
  const h=join(dir,'header-12.json');
  const orig=JSON.parse(readFileSync(h));
  orig[3]='0x'+'12'.repeat(32);
  writeFileSync(h,JSON.stringify(orig)+'\n');
  await assert.rejects(get(opts));
  assert.equal(rpc.calls.length,n);
});

test('reject non-local sources, duplicate endpoints, extra components and an invalid role list before I/O',async()=>{
  for(const e of ['https://example.invalid','http://localhost:9999','http://127.0.0.1:81/next',
    'http://127.0.0.1:70000','http://127.0.0.1:80','http://127.0.0.1:91?a=1','tx+http://127.0.0.1:43']){
    await assert.rejects(refill('unused',options(corpus[1]),[e]));
  }
  const q='http://127.0.0.1:8400';
  await assert.rejects(refill('unused',options(corpus[1]),[q,q]));
  await assert.rejects(refill('unused',{...options(corpus[1]),roles:[]},[q]));
});

local('neither a redirect nor an unrelated chain can choose an archive or disclose paths',async t=>{
  const x=corpus[1],dir=box(t);
  const other=await server(t,r=>source(x,r));
  const redir=await server(t,(r,res)=>{res.writeHead(307,{Location:other.url});res.end()});
  const wrong=await server(t,()=> '0x1');
  await assert.rejects(refill(dir,options(x),[redir.url,wrong.url]),err=>err instanceof Gap&&err.part==='header');
  assert.equal(other.calls.length,0);
  for(const s of [redir,wrong])assert.deepEqual(s.calls.map(r=>r.method),['eth_chainId']);
  assert.deepEqual(readdirSync(dir),['.scope']);
});

local('a verified cached state applies only to the chosen paths. Another name reuses shared responses without trusting a prior result',async t=>{
  const dir=box(t),x=corpus[1],y=corpus[2];
  const src=await server(t,r=>source(x,r));
  await refill(dir,options(x),[src.url]);
  const earlier=await offline(dir,options(x));
  await assert.rejects(offline(dir,options(y)),Gap);
  const second=await refill(dir,options(y),[src.url]);
  assert.equal(second.disk,4);
  assert.equal(second.network[0].accepted,3);
  await src.stop();
  const fresh=await offline(dir,options(y));
  assert.notEqual(fresh.view.account.tokenId,earlier.view.account.tokenId);
  assert.deepEqual((await offline(dir,options(x))).view,earlier.view);
});

local('reader killed during the third proof resumes only uncommitted requests against a new source',async t=>{
  const x=corpus[2],dir=box(t),rolesFile=dir+'.roles';
  writeFileSync(rolesFile,JSON.stringify(x.roles),{mode:0o600});
  const {name,point,end,tip,binding}=x.pins;
  const args=[dir,'start',String(point),String(end),tip,binding,rolesFile];
  let child,n=0,signalSent=false;
  const first=await server(t,r=>{
    if(r.method==='eth_getProof'&&++n===3){
      // No third response. The first two have already passed proof checks.
      signalSent=child.kill('SIGKILL');
      return null;
    }
    return source(x,r);
  });
  child=spawn(process.execPath,[fileURLToPath(new URL('./refill.mjs',import.meta.url)),'--collect',...args,first.url],
    {stdio:['pipe','pipe','pipe'],timeout:60000,windowsHide:true});
  const data=[];
  child.stdout.on('data',b=>data.push(b));
  child.stderr.resume();
  const done=once(child,'close');
  child.stdin.end(name+'\n');
  const [code,signal]=await done;
  assert.equal(signalSent,true);
  assert.equal(code,null);
  assert.equal(signal,'SIGKILL');
  assert.equal(Buffer.concat(data).length,0);
  assert.equal(paths(dir).length,2);
  await first.stop();
  const interrupted=await cli(['--offline',...args],name);
  assert.equal(interrupted.code,2);
  assert.equal(interrupted.out.length,0);
  const requested=first.calls.filter(r=>r.method==='eth_getProof').map(r=>r.params);
  assert.equal(requested.length,3);
  const second=await server(t,r=>source(x,r));
  const result=await cli(['--collect',...args,second.url],name);
  assert.equal(result.code,0,result.err);
  const report=JSON.parse(result.out);
  assert.equal(report.disk,2+end-point+1);
  assert.equal(report.network[0].accepted,3);
  assert.equal(report.reopenedFromDisk,true);
  assert.deepEqual(second.calls.map(r=>r.method),['eth_chainId','eth_getProof','eth_getProof','eth_getProof']);
  assert.deepEqual(second.calls[1].params,requested[2]);
  for(const r of second.calls.slice(1)){
    assert.notDeepEqual(r.params,requested[0]);
    assert.notDeepEqual(r.params,requested[1]);
  }
  await second.stop();
  const again=await cli(['--pack',...args],name);
  assert.equal(again.code,0,again.err);
  assert(again.out.equals(measure(x,false).bytes));
  const view=await cli(['--offline',...args],name);
  assert.equal(view.code,0);
  assert.deepEqual(JSON.parse(view.out),fromProofs(x.headers,x.roles,[again.out],x.pins));
});
