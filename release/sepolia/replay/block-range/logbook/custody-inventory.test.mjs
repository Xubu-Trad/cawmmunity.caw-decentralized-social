import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {chmodSync,linkSync,mkdirSync,mkdtempDisposableSync,readFileSync,realpathSync,
  renameSync,statSync,symlinkSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {main as round} from './custody-round.mjs';

const here=k=>fileURLToPath(new URL(k,import.meta.url));
const trial=(name,fn)=>test('inventory / '+name,{skip:process.platform!=='linux'},fn);
const random=()=>randomBytes(32).toString('hex'); // exercise value only
const sha=x=>createHash('sha256').update(x).digest('hex');
const save=(name,bytes)=>writeFileSync(name,bytes,{flag:'wx',mode:0o600});
const source=['blocks.ndjson','receipts.ndjson','proofs.ndjson'];
const frames=['before.json','after.json'];

async function setup(t,held=false,state=false){
  const work=mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-inventory-'));
  t.after(()=>work.remove());
  const dir=work.path,dest=join(dir,'private.json');
  let root=join(dir,'data');
  if(held){
    const r=spawnSync(process.execPath,[here('custody-practice.mjs'),'--prepare-held'],
      {env:{TMPDIR:dir},input:'',encoding:'utf8',timeout:30000});
    assert.equal(r.status,0);
    root=r.stdout.trim();assert(root.startsWith(dir+'/'));
  }else{
    mkdirSync(root,{mode:0o700});
    for(const name of [...source,...frames])save(join(root,name),readFileSync(here('example/'+name)));
  }
  const data=held?['held',join(root,'roles'),join(root,'partial')]:
    ['records',...source.map(name=>join(root,name))];
  const {tip,binding}=JSON.parse(readFileSync(here('example/pins.json')));
  const pins=state?['example-state',tip,binding,...frames.map(k=>join(root,k))]:
    ['example',tip,binding,'example'];
  const id=random(),side=held?'b':'a';
  const run=(op,who,...values)=>round([op,who,id,...pins,...values,'--',...data]);
  const a=(await run('offer','a')).offer,b=(await run('offer','b')).offer;
  const {seal}=await run('confirm',side,a,b);
  const args=[root,side,id,...pins,a,b,seal,'--',...data];
  function invoke(pin='-',expect=0,rest=args,card=dest){
    const r=spawnSync(process.execPath,[here('custody-inventory.mjs'),
      pin==='-'?'record':'reopen',card,pin,...rest],
      {cwd:dir,env:{},encoding:'utf8',input:'',timeout:30000,maxBuffer:32768});
    assert.equal(r.status,expect);
    assert(!r.stdout.includes(dir)&&!r.stderr.includes(dir));
    if(expect===2){
      assert.equal(r.stdout,'');assert.match(r.stderr,/^INCOMPLETE[^\n]+\n$/);return;
    }
    assert.equal(r.stderr,'');
    for(const v of [tip,binding,a,b,seal,id])assert(!r.stdout.includes(v));
    const x=JSON.parse(r.stdout);
    assert.equal(x.matchesEarlierCard,pin!=='-');
    assert.equal('privateCardSHA256' in x,pin==='-');
    assert(x.checkedPriorAgreement);
    for(const k of ['persistenceProved','restartProved','independentCustody','outageObserved',
      'timeProved','challengeIssued','publicFinality','signingEnabled'])assert.equal(x[k],false);
    return x;
  }
  return {dir,root,dest,args,invoke};
}

for(const held of [false,true])trial((held?'retained files':'three streams')+
  ' rechecked in a separate process with no overwrite',async t=>{
  const {dest,root,invoke}=await setup(t,held);
  const x=invoke(),bytes=readFileSync(dest);
  assert.equal(x.files,held?29:3);assert.equal(x.bytes,held?45623:45096);
  assert.equal(statSync(dest).mode&0o777,0o600);
  assert.equal(sha(bytes),x.privateCardSHA256);
  const card=JSON.parse(bytes);
  assert.equal(card.root,root);assert.equal(card.entries.length,x.files);
  assert.equal(card.entries.reduce((n,item)=>n+item.bytes,0),x.bytes);
  for(const entry of card.entries)assert.equal(entry.sha256,sha(readFileSync(join(root,entry.file))));
  if(/^\/(tmp|dev\/shm)\//.test(root))assert(x.temporaryLocationDetected);
  invoke('-',2);assert.deepEqual(readFileSync(dest),bytes);
  invoke(random(),2);
  assert.equal(invoke(x.privateCardSHA256).bytes,x.bytes);
  writeFileSync(dest,Buffer.concat([bytes,Buffer.from(' ')]));
  invoke(x.privateCardSHA256,2);
});

trial('state policy includes both frames and rejects loss of one',async t=>{
  const {root,dir,invoke}=await setup(t,true,true);
  const x=invoke();assert.equal(x.files,31);assert(x.bytes>45623);
  invoke(x.privateCardSHA256);
  renameSync(join(root,'after.json'),join(dir,'saved'));
  invoke(x.privateCardSHA256,2);
});

trial('file moved, replaced or changed, including valid whitespace',async t=>{
  const {root,dir,invoke,args}=await setup(t);
  const pin=invoke().privateCardSHA256,prior=join(root,'receipts.ndjson');
  const replacement=join(root,'other.ndjson'),bytes=readFileSync(prior);
  save(replacement,bytes);
  invoke(pin,2,args.map(k=>k===prior?replacement:k));
  renameSync(prior,join(dir,'saved'));invoke(pin,2);
  save(prior,Buffer.concat([bytes,Buffer.from('\n')]));invoke(pin,2);
  writeFileSync(prior,bytes);invoke(pin);
});

trial('refuse a new round, wrong seal, or a card inside the holding tree',async t=>{
  const {root,dest,invoke,args}=await setup(t);
  invoke('-',2,args,join(root,'private'));assert(!existsSync(join(root,'private')));
  const wrong=[...args];wrong[wrong.indexOf('--')-1]=random();
  invoke('-',2,wrong);assert(!existsSync(dest));
  const pin=invoke().privateCardSHA256;
  invoke(pin,2,args.with(2,random()));
  invoke(pin,2,wrong);
  invoke(pin,2,args.with(1,'b'));
});

trial('reject aliases and public permissions before writing any card',async t=>{
  const {root,dir,dest,args,invoke}=await setup(t);
  const path=join(root,'blocks.ndjson'),alias=join(root,'alias');
  symlinkSync(path,alias);invoke('-',2,args.map(k=>k===path?alias:k));
  chmodSync(root,0o755);invoke('-',2);chmodSync(root,0o700);
  chmodSync(path,0o644);invoke('-',2);chmodSync(path,0o600);
  linkSync(path,join(dir,'duplicate'));invoke('-',2);assert(!existsSync(dest));
});

trial('refuse a missing transfer receipt or unexpected retained entries',async t=>{
  const {root,dir,dest,invoke}=await setup(t,true);
  const path=join(root,'partial','receipts-12.json'),away=join(dir,'aside');
  renameSync(path,away);invoke('-',2);renameSync(away,path);
  save(join(root,'partial','unexpected'),Buffer.from('never publish'));
  invoke('-',2);assert(!existsSync(dest));
});
