import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync,lstatSync,chmodSync,
  symlinkSync,unlinkSync,readdirSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fingerprint} from './fingerprint.mjs';
import {example} from './rehearsal.mjs';
import {recover,unpack,selected} from './recover.mjs';
import {retain,retained,offline,main} from './retain.mjs';
import {Missing} from './acquire.mjs';

const check=(msg,fn)=>test(msg,{skip:process.platform!=='linux'},async t=>{
  const root=mkdtempSync(join(tmpdir(),'caw-retain-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  await fn(k=>join(root,k));
});
const [files,pins]=example();
function source(){
  const data=unpack(files,pins.end);
  const calls=[];
  async function rpc(method,params){
    calls.push([method,params]);
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber')return data.blocks.get(Number(params[0]))?.[0];
    if(method==='eth_getBlockReceipts')return data.batches.get(Number(params[0]))?.[0];
    if(method==='eth_getProof')return data.proofs.find(r=>r.address===params[0]);
    throw Error('unknown');
  }
  return Object.assign(rpc,{calls,data});
}
const roleFile=p=>{
  writeFileSync(p('roles'),JSON.stringify(pins.roles),{mode:0o600});
  return [String(pins.end),pins.tip,pins.binding,p('roles')];
};
const stale=fn=>async(...args)=>{const v=await fn(...args);if(!v)throw Error('absent');return v};

check('terminal proofs are acquired first and all names selected after disconnect',async p=>{
  const one=source(),dir=p('one'),dest=p('result');
  const saved=await retain(dir,pins,[one]);
  assert.deepEqual(one.calls.slice(0,7).map(x=>x[0]),['eth_chainId','eth_getBlockByNumber',
    ...Array(4).fill('eth_getProof'),'eth_getBlockReceipts']);
  assert.equal(saved.reopenedFromDisk,true);
  assert.equal(saved.independentCustody,false);
  assert.equal(lstatSync(dir).mode&0o777,0o700);
  for(const k of readdirSync(dir))assert.equal(lstatSync(join(dir,k)).mode&0o777,0o600);
  assert(!readdirSync(dir).some(k=>k.startsWith('.writing-')));
  const report=await main(['--offline',dest,...roleFile(p),dir]);
  assert.equal(report.metrics[0].header.used,12);
  const rows=['blocks','receipts','proofs'].map(k=>readFileSync(join(dest,k+'.ndjson')));
  const h=recover(rows,pins),baseline=recover(files,pins);
  for(const n of [11,12])for(const name of ['mist','fern'])
    assert.deepEqual(selected(h,n,name),selected(baseline,n,name));
  assert(!/mist|fern/.test(JSON.stringify([saved,report,one.calls])));
});

check('a fresh writer needs only the remaining suffix of requests',async p=>{
  const a=source(),b=source();
  a.data.blocks.delete(6);
  await assert.rejects(retain(p('one'),pins,[stale(a)]),e=>e instanceof Missing&&e.index===6);
  b.data.proofs.length=0;
  for(let n=7;n<=12;n++){b.data.blocks.delete(n);b.data.batches.delete(n)}
  const result=await retain(p('one'),pins,[stale(b)]);
  assert.equal(result.metrics[0].header.used,6);
  assert.equal(result.metrics[0].account.used,4);
  assert.equal(result.metrics[1].header.used,6);
  assert(!b.calls.some(([m])=>m==='eth_getProof'));
  assert.equal((await offline(p('out'),pins,[p('one')])).names,2);
});

check('stale claims, torn writes and a missing terminal path cannot finish offline',async p=>{
  await retain(p('a'),pins,[source()]);
  writeFileSync(p('a/report.json'),'{"success":true}');
  writeFileSync(p('a/.writing-123'),'partial');
  unlinkSync(p('a/account-1.json'));
  await assert.rejects(offline(p('out'),pins,[p('a')]),
    e=>e instanceof Missing&&e.part==='account'&&e.index===1);
  assert(!existsSync(p('out')));
  const one=source();
  await retain(p('a'),pins,[one]);
  assert.deepEqual(one.calls.map(c=>c[0]),['eth_chainId','eth_getProof']);
});

check('two incomplete caches can repair offline without trusting a different amount',async p=>{
  for(const k of ['a','b'])await retain(p(k),pins,[source()]);
  const path=p('a/receipts-12.json');
  const wrong=JSON.parse(readFileSync(path));
  wrong[0].cumulativeGasUsed='0x1';
  writeFileSync(path,JSON.stringify(wrong)+'\n');
  const bytes=readFileSync(path);
  unlinkSync(p('b/header-8.json'));
  for(const k of ['a','b'])await assert.rejects(offline(p('solo'),pins,[p(k)]),Missing);
  assert(!existsSync(p('solo')));
  const result=await offline(p('fixed'),pins,[p('a'),p('b')]);
  assert.equal(result.metrics[0].receipts.invalid,1);
  assert.equal(result.metrics[1].receipts.used,1);
  assert.equal(result.metrics[0].header.used,12);
  await assert.rejects(retain(p('a'),pins,[source()]),/existing item differs/);
  assert.deepEqual(readFileSync(path),bytes);
  const later=source();
  await retain(p('fresh'),pins,[retained(p('a'),pins),later]);
  assert.deepEqual(later.calls.map(x=>x[0]),['eth_chainId','eth_getBlockReceipts']);
  assert.deepEqual(readFileSync(path),bytes);
});

check('different scope, wrong roles, impossible range and invalid views stop before calls',async p=>{
  const a=source();
  await retain(p('a'),pins,[a]);
  const extra=source();
  for(const x of [{tip:'0x'+'aa'.repeat(32)},{roles:pins.roles.slice().reverse()},
    {points:[12,11]},{points:[10,10,12]},{end:4097},{binding:'a'.repeat(64)}])
    await assert.rejects(retain(p('a'),{...pins,...x},[extra]));
  await assert.rejects(retain(p('b'),pins,[extra,extra]));
  assert(!existsSync(p('b')));
  assert.equal(extra.calls.length,0);
  await assert.rejects(offline(p('out'),pins,[p('a'),resolve(p('a'),'.')]));
  assert(!existsSync(p('out')));
});

check('no public permissions, symlink reads, foreign directories or silent overwrites',async p=>{
  const a=source();
  mkdirSync(p('foreign'),{mode:0o700});
  writeFileSync(p('foreign/data'),'preserve');
  await assert.rejects(retain(p('foreign'),pins,[a]));
  assert.equal(a.calls.length,0);
  await retain(p('a'),pins,[source()]);
  symlinkSync(p('a'),p('alias'));
  assert.throws(()=>retained(p('alias'),pins));
  chmodSync(p('a'),0o750);
  assert.throws(()=>retained(p('a'),pins));
  chmodSync(p('a'),0o700);
  chmodSync(p('a/header-12.json'),0o644);
  await assert.rejects(offline(p('out'),pins,[p('a')]),Missing);
  chmodSync(p('a/header-12.json'),0o600);
  writeFileSync(p('saved'),readFileSync(p('a/header-12.json')),{mode:0o600});
  unlinkSync(p('a/header-12.json'));symlinkSync(p('saved'),p('a/header-12.json'));
  await assert.rejects(offline(p('out'),pins,[p('a')]),Missing);
  assert(!existsSync(p('out')));
});

check('unknown options and non-local transports cannot start a retention run',async p=>{
  const args=roleFile(p);
  for(const [mode,source] of [['--online','http://127.0.0.1:4201'],
    ['--retain','https://example.invalid'],['--retain','http://127.0.0.1:4201/key'],
    ['--offline','http://127.0.0.1:4201']]){
    await assert.rejects(main([mode,p('one'),...args,source]));
  }
  assert(!existsSync(p('one')));
});

check('duplicate object keys and corrupt files cannot succeed on their own',async p=>{
  await retain(p('a'),pins,[source()]);
  const path=p('a/header-12.json');
  const original=readFileSync(path,'utf8');
  writeFileSync(path,'{"hash":"'+pins.tip+'",'+original.slice(1));
  await assert.rejects(offline(p('out'),pins,[p('a')]),Missing);
  writeFileSync(path,original.slice(0,-60));
  await assert.rejects(offline(p('out'),pins,[p('a')]),Missing);
  assert(!existsSync(p('out')));
});

test('view commitment includes earlier ownership, balances, authors and the chosen history',()=>{
  const opened=recover(files,pins),original=fingerprint(opened);
  const a=h=>selected(h,11,'mist').account;
  for(const mutate of [h=>a(h).Credit='123',h=>a(h).owner='other',
    h=>a(h).posts[0].Writer='other',h=>h.views.get(11).transfers.pop(),
    h=>h.binding='f'.repeat(64),h=>h.tip='0x'+'e'.repeat(64)]){
    const other=structuredClone(opened);
    mutate(other);
    assert.notEqual(fingerprint(other),original);
  }
  const reordered=structuredClone(opened);
  for(const v of reordered.views.values())v.records=new Map([...v.records].reverse());
  assert.equal(fingerprint(reordered),original);
});
