import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,existsSync,chmodSync,readFileSync,readdirSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {put,feed,encode} from './adopt-fixture.mjs';
import {unordered} from './window-fixture.mjs';
import {retain} from './retain.mjs';
import {adoptRecords} from './adopt.mjs';
import {recover,selected} from './recover.mjs';
import {restore,readWindow} from './window.mjs';

const root=mkdtempDisposableSync(join(tmpdir(),'caw-order-suite-'));
const seed=await unordered();
const {anchors,pins,fixture,halves,repair,original,later,target,role,changed}=seed;
const logs=join(root.path,'history');
await retain(logs,anchors,[feed(fixture)]);
const control=recover(fixture.files,fixture.options);
const cli=fileURLToPath(new URL('./window.mjs',import.meta.url));
test.after(()=>root.remove());

function check(title,run){
  test(title,async t=>{
    const local=mkdtempDisposableSync(join(tmpdir(),'caw-order-test-'));
    t.after(()=>local.remove());
    const at=s=>join(local.path,s);
    const dest=at('result');
    let next=0;
    const incoming=v=>{
      const name=at('source-'+next++);
      put(name,Buffer.isBuffer(v)?v:encode(v));
      return name;
    };
    const send=rows=>restore(dest,pins,[logs],rows.map(incoming));
    const add=rows=>restore(dest,pins,[],rows.map(incoming));
    const call=(mode,args=[],value='',success=true)=>{
      const roleFile=incoming([pins.roles]);
      const proc=spawnSync(process.execPath,[cli,mode,dest,'11,12','12',pins.tip,pins.binding,roleFile,...args],
        {input:value,encoding:'utf8',env:{},timeout:60000});
      assert(!proc.error&&!proc.signal);
      if(success){assert.equal(proc.status,0);return proc.stdout}
      assert.equal(proc.status,2);assert.equal(proc.stdout,'');
      assert.match(proc.stderr,/^INCOMPLETE/);
      assert(!/mist|fern|0x|caw-order-test|PRIVATE/.test(proc.stderr));
    };
    await run({at,dest,incoming,send,add,call});
  });
}

check('mixed heights, reversed proof nodes, misleading ids and one changed ownership path',async({dest,send,add})=>{
  const start=await send(halves);
  assert.deepEqual(start.missing.map(r=>r.point),[12]);
  const [{requests}]=start.missing;
  assert.equal(requests.length,1);
  assert.equal(requests[0].params[0],changed.address);
  assert.equal(requests[0].params[1].length,1);
  assert.equal(BigInt(requests[0].params[1][0]),BigInt(repair.storageProof[0].key));
  assert.equal(requests[0].params[2].requireCanonical,true);
  assert.deepEqual(Object.keys(start),['complete','missing']);
  for(const name of ['mist','fern'])await assert.rejects(readWindow(dest,pins,name));
  const agree=await add([[repair]]);
  assert.equal(agree.complete,true);assert.equal(agree.ingested,1);
  const choice=await readWindow(dest,pins,'mist');
  for(const {view,point} of choice.views){
    assert.deepEqual(view.account.account,selected(control,point,'mist').account);
    assert.equal(view.audit.checkedSlots,24);
  }
  const [before,after]=choice.views.map(r=>r.view);
  assert.notEqual(before.person.holderAtView,after.person.holderAtView);
  assert.equal(before.person.posts[0].Writer,after.person.posts[0].Writer);
  assert.equal(after.account.position.state,'ADVANCED');
});
check('reuse only unchanged role roots, including later staking requests',async({send,add})=>{
  const good=await send([[repair],...halves.slice().reverse()]);
  assert(good.complete);
  assert.equal(good.reusedPaths,17);
  assert.equal(good.reopened,2);
  assert.equal(good.writeEnabled,false);
  assert.equal(good.independentCustody,false);
  assert.equal((await add([])).reusedPaths,0);
});
check('a header alone cannot stand in for a target account proof',async({send,add})=>{
  const first=await send([[...original,...target.filter(r=>role(r)!==2),repair]]);
  assert(!first.complete);
  assert(first.missing[0].requests.some(r=>r.params[0]===pins.roles[2][0]));
  const late=await add([target.filter(r=>role(r)===2)]);
  assert(late.complete);assert.equal(late.reusedPaths,16);
});
check('a proof from the wrong root and a tampered final row fail before any admission',async({dest,send})=>{
  const bad=structuredClone(changed);
  bad.accountProof=original.find(r=>role(r)===1).accountProof;
  await assert.rejects(send([[...original,...later,bad]]));
  assert(!existsSync(dest));
  bad.accountProof=changed.accountProof;
  bad.storageProof[0].value='0xdeadbeef';
  await assert.rejects(send([[...original,...later,bad]]));
  assert(!existsSync(dest));
  bad.accountProof=['0xc0'];
  await assert.rejects(send([[...original,bad]]));
  assert(!existsSync(dest));
});
check('an empty, foreign, duplicate or malformed set cannot select a different window',async({dest,incoming,send})=>{
  for(const points of [[],[12,11],[11,11,12],[11],[4,12],[11,13]]){
    await assert.rejects(restore(dest,{...pins,points},[logs]));
  }
  const only={...pins,points:[12]};
  await assert.rejects(restore(dest,only,[logs],[incoming(original)]));
  await assert.rejects(restore(dest,{...pins,tip:'0x'+'ef'.repeat(32)},[logs]));
  await assert.rejects(restore(dest,{...pins,name:'mist'},[logs]));
  const x=incoming(original);
  await assert.rejects(restore(dest,pins,[logs],[x,x]));
  for(const raw of [Buffer.from('{"result":true,"result":false}\n'),Buffer.from([255]),
    encode([{...original[0],storageProof:[]}]),encode([{jsonrpc:'2.0',error:{},result:changed}]),
    Buffer.alloc(192*1024+1,32)])await assert.rejects(send([raw]));
  assert(!existsSync(dest));
});
check('wrong permission, symlink or shared location cannot provide a witness',async({at,dest,incoming})=>{
  const path=incoming(original),link=at('alias');
  symlinkSync(path,link);
  await assert.rejects(restore(dest,pins,[logs],[link]));
  chmodSync(path,0o644);
  await assert.rejects(restore(dest,pins,[logs],[path]));
  await assert.rejects(restore(logs,pins,[logs],[]));
  assert(!existsSync(dest));
});
check('adoption has a bounded in-memory input and rechecks every path',async({dest})=>{
  const point={...anchors,point:11};
  for(const rows of [[Buffer.alloc(0)],Array(513).fill(encode(original)),[{}],[encode(later)]]){
    await assert.rejects(adoptRecords(dest,point,[logs],rows));
  }
  const recovered=await adoptRecords(dest,point,[logs],[encode(original)]);
  assert(recovered.result.complete);
});
check('a later stale response is refused without replacing a checked timeline',async({dest,send,add})=>{
  await send([[...original,...later]]);
  const before=await readWindow(dest,pins,'fern');
  await assert.rejects(add([[{...repair,codeHash:anchors.tip}]]));
  assert.deepEqual(await readWindow(dest,pins,'fern'),before);
});
check('damaged retained input cannot supply the transfer on resume',async({dest,send,add})=>{
  await send(halves);
  const d=join(dest,'parts-11'),k=join(d,readdirSync(d).find(s=>s.startsWith('storage-')));
  const x=readFileSync(k);x[x.length-5]^=1;
  writeFileSync(k,x);
  await assert.rejects(add([[repair]]));
  await assert.rejects(readWindow(dest,pins,'mist'));
});
check('CLI reveals no earlier partial result, including when a later installed path disappears',async({dest,call,incoming})=>{
  const paths=halves.map(incoming);
  call('--join',[logs,'--',...paths],'',false);
  paths.forEach(p=>unlinkSync(p));
  const need=JSON.parse(call('--plan'));
  assert.equal(need.point,12);assert.equal(need.requests.length,1);
  call('--read',[],'mist\n',false);
  const extra=incoming([repair]);
  const ack=JSON.parse(call('--join',['--',extra]));
  unlinkSync(extra);
  assert(ack.complete);
  assert.equal(JSON.parse(call('--read',[],'mist\n')).views.length,2);
  call('--read',['mist'],'',false);
  call('--read',[],'PRIVATE\n',false);
  const dir=join(dest,'proofs-12');
  unlinkSync(join(dir,readdirSync(dir).find(s=>s.startsWith('storage-'))));
  call('--read',[],'mist\n',false);
  assert(JSON.parse(call('--join',['--'])).complete);
  assert.equal(JSON.parse(call('--read',[],'mist\n')).views.length,2);
});
