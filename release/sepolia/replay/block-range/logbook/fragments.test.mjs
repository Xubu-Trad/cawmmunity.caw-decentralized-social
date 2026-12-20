import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempDisposableSync,existsSync,readdirSync,readFileSync,writeFileSync,chmodSync,symlinkSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {sample,encode,put} from './adopt-fixture.mjs';
import {fragments} from './fragment-fixture.mjs';
import {assemble} from './fragments.mjs';
import {retained} from './retain.mjs';
import {collect} from './acquire.mjs';

const {pins,deliveries,headers,receipts,paths}=fragments(sample());
const rows=[...headers,...receipts,...paths];
const cases=(name,fn)=>test(name,{skip:process.platform!=='linux'},async t=>{
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-row-'));
  t.after(()=>temp.remove());
  const dir=n=>join(temp.path,n);
  const dest=dir('out');
  let index=0;
  const source=data=>{
    const path=dir('input-'+index++);
    put(path,Buffer.isBuffer(data)?data:encode(data));return path;
  };
  const inputs=deliveries.map(source);
  const run=(list=inputs,store=dest)=>assemble(store,pins,list);
  const list=()=>readdirSync(dir('out/candidates')).filter(n=>n.startsWith('fragment-'));
  await fn({dir,dest,source,inputs,run,list});
});

cases('noncontiguous history, no complete multi-receipt block, both input orders',async ({dir,dest,inputs,run,list})=>{
  const a=await run();
  const b=await run(inputs.slice().reverse(),dir('other'));
  assert.deepEqual(a,b);
  assert.equal(a.multiReceiptBlocks,4);assert.equal(a.receipts,17);
  assert.equal(a.names,2);assert.equal(a.posts,2);assert.equal(a.failed,1);
  for(const k of ['writeEnabled','transactionAssociation','independentCustody','publicFinality','initialTrustEstablished'])
    assert.equal(a[k],false);
  for(const file of list()){
    const text=readFileSync(dir('out/candidates/'+file),'utf8');
    assert.doesNotMatch(text,/serviceHint|discard|transactionHash|not-a-commitment|jsonrpc/);
  }
  const reopened=p=>collect([retained(p,pins)],pins);
  const first=await reopened(join(dest,'history'));
  const second=await reopened(dir('other/history'));
  assert.deepEqual(first.files,second.files);
  assert.deepEqual(a,await run());assert.equal(list().length,2);
});

cases('split inputs wait for the other half, with no verified directory',async ({dest,inputs,run,dir})=>{
  for(let i=0;i<2;i++){
    const d=i?dir('other'):dest;
    const partial=await run([inputs[i]],d);
    assert(!partial.complete&&partial.missing.length>0&&!existsSync(join(d,'history')));
    assert.deepEqual(partial,await assemble(d,pins,[],true));
    assert((await run([inputs[1-i]],d)).complete);
  }
});

cases('missing middle row, unknown tail and empty return are different',async ({dir,dest,source,run})=>{
  for(const i of [1,3]){
    const hole=receipts.find(r=>r.blockNumber==='0x5'&&Number(r.transactionIndex)===i);
    const d=i===1?dest:dir('tail');
    const one=source([...rows.filter(r=>r!==hole),[]]);
    assert.deepEqual(await run([one],d),{complete:false,missing:[{block:5,positions:[i],tailUnknown:i===3}]});
    assert(!existsSync(join(d,'history')));
    assert((await run([source([hole])],d)).complete);
  }
});

cases('headers fail closed on a changed tip, link, role or height',async ({dir,source,inputs,dest,run})=>{
  const bad={...pins,tip:'0x'+'12'.repeat(32)};
  await assert.rejects(assemble(dest,bad,inputs));
  await assert.rejects(run(inputs));
  await assert.rejects(assemble(dir('another'),{...pins,roles:pins.roles.slice().reverse()},inputs));
  await assert.rejects(run([source([{...headers[2],number:'0x2'}])],dir('duplicate')));
  await assert.rejects(run([source([{...paths[0],codeHash:paths[1].codeHash}])],dir('role')));
});

cases('omitting one terminal role is a request for exactly that role',async ({source,run})=>{
  const skip=paths[2];
  const plan=await run([source(rows.filter(r=>r!==skip))]);
  assert.deepEqual(plan.missing,[{terminalRole:pins.roles.findIndex(([k])=>skip.address===k)}]);
  assert((await run([source([skip])])).complete);
});

cases('ignore redundant labels but reject conflicting positions even after success',async ({source,run,list})=>{
  const first=await run();
  const duplicate={...receipts[0],transactionHash:'untrusted',from:'not authenticated'};
  assert.deepEqual(first,await run([source([duplicate])]));
  const before=list();
  await assert.rejects(run([source([{...duplicate,blockHash:headers[1].hash}])]));
  assert.deepEqual(list(),before);
  assert.deepEqual(first,await run([]));
});

cases('uncommitted metadata cannot turn incomplete or damaged entries into receipts',async ({source,run,list})=>{
  const row=receipts.find(r=>r.logs.length);
  for(const change of [
    {blockHash:headers.at(-1).hash},{type:'0x3'},{logs:[]},{transactionIndex:'0x00'},
    {logs:row.logs.map(l=>({...l,removed:true}))},
    {logs:row.logs.map(l=>({...l,logIndex:'0x3fe'}))},
    {logs:row.logs.map(l=>({...l,blockNumber:'0x0'}))},
    {logsBloom:'0x'+'00'.repeat(256)},{cumulativeGasUsed:'0x0'}
  ]){
    assert.notDeepEqual({...row,...change},row,'must actually change a field');
    const copy=rows.map(r=>r===row?{...r,...change}:r);
    await assert.rejects(run([source(copy)]));
    assert.equal(list().length,0);
  }
  // A structurally valid replacement that only fails the receipt root.
  const first=receipts[0];
  const invalid=rows.map(r=>r===first?{...r,type:r.type==='0x1'?'0x2':'0x1'}:r);
  await assert.rejects(run([source(invalid)]));
  assert.equal(list().length,0);
});

cases('wrong proof cannot earn a complete history',async ({source,run})=>{
  const bad={...paths[0],accountProof:paths[0].accountProof.slice(1)};
  await assert.rejects(run([source(rows.map(r=>r===paths[0]?bad:r))]));
});

cases('private files, candidate digests and independent pins rechecked on restart',async ({dir,source,inputs,run,list})=>{
  await run([inputs[0]]);
  const file=dir('out/candidates/'+list()[0]);
  chmodSync(file,0o644);await assert.rejects(run([inputs[1]]));
  chmodSync(file,0o600);
  writeFileSync(file,'{}\n');
  await assert.rejects(run([inputs[1]]));
  const shared=source(rows);
  chmodSync(shared,0o644);await assert.rejects(run([shared],dir('permissions')));
  symlinkSync(inputs[1],dir('link'));await assert.rejects(run([dir('link')],dir('alias')));
  await assert.rejects(run([inputs[0],inputs[0]],dir('repeat')));
  await assert.rejects(run([file],dir('out')));
});

cases('bad envelopes, mismatched profiles and unbounded groups leave no accepted history',async ({run,source,dir})=>{
  const r=receipts[0];
  for(const raw of [
    [{jsonrpc:'2.0',id:1,result:r,error:'also failed'}],
    [{jsonrpc:'2.0',result:{jsonrpc:'2.0',result:r}}], [Array(129).fill(r)],
    [{...r,transactionIndex:'0x80'}],[{...paths[0],storageProof:[{}]}],
    Buffer.from([0xff]),Buffer.from('{"result":0,"result":1}\n'),
    Buffer.from('{"__proto__":{"posts":1}}\n')
  ])await assert.rejects(run([source(raw)]));
  assert(!existsSync(dir('out/history')));
  assert.equal(({}).posts,undefined);
});

cases('command releases neither a partial account nor a diagnostic containing private input',async ({dest,inputs,source})=>{
  const entry=fileURLToPath(new URL('./fragments.mjs',import.meta.url));
  const args=[dest,''+pins.end,pins.tip,pins.binding,source([pins.roles])];
  const cmd=(mode,...more)=>spawnSync(process.execPath,[entry,mode,...args,...more],{env:{},timeout:30000,encoding:'utf8'});
  const r=cmd('--join',inputs[0]);
  assert.equal(r.status,2);assert.equal(r.stdout,'');assert.match(r.stderr,/^INCOMPLETE/);
  assert.doesNotMatch(r.stderr,/0x|caw-row|mist|fern/);
  const p=cmd('--plan');assert.equal(p.status,0);assert(!/0x|caw-row|mist|fern/.test(p.stdout));
  assert(p.stdout.split('\n').some(x=>x.includes('header')));
  assert.equal(cmd('--join',inputs[1]).status,0);
  assert.equal(cmd('--plan').stdout,'');
});

cases('prefix repair receives only the anchored headers after other evidence is present',async({dest,run,source,dir})=>{
  const path=fileURLToPath(new URL('./fragments.mjs',import.meta.url));
  const args=[dest,String(pins.end),pins.tip,pins.binding,source([pins.roles])];
  const read=()=>spawnSync(process.execPath,[path,'--headers',...args],{env:{},timeout:30000,encoding:'utf8'});
  const denied=()=>{
    const child=read();
    assert.equal(child.status,2);assert.equal(child.stdout,'');assert.match(child.stderr,/^INCOMPLETE/);
  };
  denied();assert(!existsSync(dest));
  const missing=receipts[5];
  const partial=[...headers.slice(1),...receipts.filter(v=>v!==missing),...paths.slice(1)];
  assert(!(await run([source(partial)])).complete);
  denied();
  await run([source([headers[0]])]);
  denied();
  await run([source([paths[0]])]);
  const offered=read();
  assert.equal(offered.status,0);
  const provided=offered.stdout.trim().split('\n').map(r=>JSON.parse(r));
  assert.deepEqual(provided.map(v=>v.hash),headers.map(v=>v.hash));
  for(const row of provided){
    assert.deepEqual(row.transactions,[]);
    assert(['accountProof','logs','serviceHint','transactionHash'].every(k=>!Object.hasOwn(row,k)));
  }
  assert(!existsSync(dir('out/history')));
  assert((await run([source([missing])])).complete);
  denied();
});
