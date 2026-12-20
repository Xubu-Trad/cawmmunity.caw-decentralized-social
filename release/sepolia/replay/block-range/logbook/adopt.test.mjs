import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chmodSync,existsSync,mkdtempDisposableSync,readdirSync,readFileSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {adopt} from './adopt.mjs';
import {gather,openName} from './gather.mjs';
import {requests} from './inventory.mjs';
import {sample,seed,put,encode} from './adopt-fixture.mjs';

const synthetic=sample(),program=fileURLToPath(new URL('./adopt.mjs',import.meta.url));
const disk=(name,run)=>test(name,{skip:process.platform!=='linux'},async t=>{
  const tmp=mkdtempDisposableSync(join(tmpdir(),'caw-local-import-'));
  t.after(()=>tmp.remove());
  const dir=n=>join(tmp.path,n);
  const f=await seed(tmp.path,synthetic,12);
  const destination=dir('next');
  const history=join(destination,'history'),parts=join(destination,'parts-12'),copies=join(destination,'proofs-12');
  const source=[f.location];
  const restore=(paths=[],logs=[])=>adopt(destination,f.pins,logs,paths);
  const plan=()=>adopt(destination,f.pins,[],[],true);
  await run({...f,dir,source,destination,history,parts,copies,restore,plan});
});
const snapshot=folder=>readdirSync(folder).sort().map(f=>[f,readFileSync(join(folder,f))]);
const packets=dir=>readdirSync(dir).filter(f=>f.startsWith('storage-'));

disk('a fresh local reader accepts different answer groups and recovers without the first files',async f=>{
  const {destination,pins,source,paths,history,parts,copies,restore,plan,location}=f;
  for(const i of [0,1]){
    const to=destination+'-'+i;
    const half=await adopt(to,pins,source,[paths[i]]);
    assert.deepEqual(Object.keys(half),['complete','missing']);
    assert(!half.complete);
    assert.deepEqual(half.missing,requests(synthetic.files,[readFileSync(paths[i])],pins));
    const view=await adopt(to,pins,[],[paths[1-i]]);
    assert.equal(view.registered,2);assert.equal(view.verifiedSlots,24);
    assert.equal(view.independentCustody,false);
    assert.deepEqual(snapshot(join(to,'proofs-12')),snapshot(join(destination+'-0','proofs-12')));
  }
  const initial=await restore([],source);
  assert.equal(initial.missing.length,4);
  const r=await restore([paths[0]]);
  const prior=snapshot(parts);
  assert.deepEqual(await plan(),r);
  assert.deepEqual(await restore([paths[0]]),r);
  assert.deepEqual(snapshot(parts),prior);
  assert(!existsSync(copies));
  const copy=await restore([paths[1]]);
  assert.equal(copy.reopenedPackets,5);
  const saved=snapshot(copies);
  for(const [name] of snapshot(location))unlinkSync(join(location,name));
  for(const path of paths)unlinkSync(path);
  for(const f of packets(copies))unlinkSync(join(copies,f));
  const again=await restore();
  assert.equal(again.absorbedSlots,0);
  assert.deepEqual(snapshot(copies),saved);
  for(const file of packets(parts))unlinkSync(join(parts,file));
  for(const name of ['mist','fern']){
    const v=await openName(pins,[history],[copies],name);
    assert(v.audit.allReceiptNamesCompared&&v.audit.totalsMatch&&!v.choiceSent);
  }
});

disk('the first archive lacks one exact storage key, the next already supplied all dependent paths',async f=>{
  const {rows,dir,source,restore,plan}=f;
  const split=structuredClone(rows);
  const role=split.find(row=>row.storageProof.length>=3);
  const [single]=role.storageProof.splice(1,1);
  const rest=dir('rest'),one=dir('one');
  put(rest,encode(split));put(one,encode([{...role,storageProof:[single]}]));
  const progress=await restore([rest],source);
  assert(!progress.complete);
  const {missing}=await plan();assert.equal(missing.length,1);
  assert.equal(missing[0].params[0],role.address);
  assert.deepEqual(missing[0].params[1],[single.key]);
  const r=await restore([one]);
  assert.equal(r.absorbedSlots,1);
  assert.equal(r.verifiedSlots,24);
});

disk('a bad duplicate never becomes an alternate answer or a request to fill with zero',async f=>{
  const {restore,parts,rows,dir,source,paths,plan,copies}=f;
  assert(!(await restore([paths[0]],source)).complete);
  const prior=snapshot(parts),old=await plan();
  const invalid=structuredClone(rows[0]);
  invalid.storageProof[0].value=invalid.storageProof[0].value==='0x1'?'0x2':'0x1';
  const bad=dir('damaged');
  put(bad,encode([invalid]));
  for(const incoming of [[...paths,bad],[bad,...paths]]){
    await assert.rejects(restore(incoming));
    assert.deepEqual(snapshot(parts),prior);
    assert.deepEqual(await plan(),old);
    assert(!existsSync(copies));
  }
  assert((await restore([paths[1]])).complete);
  await assert.rejects(restore([bad]));
});

disk('no mixing heights, external anchors, secret selectors, tagged zeros or public files',async f=>{
  const {dir,pins,restore,plan,source,destination,paths,parts}=f;
  const ready=await restore([],source);
  assert(!ready.complete);
  await assert.rejects(adopt(destination,{...pins,name:'mist'}));
  await assert.rejects(adopt(destination,{...pins,tip:'0x'+'ee'.repeat(32)}));
  await assert.rejects(adopt(destination,{...pins,binding:'f'.repeat(64)}));
  await assert.rejects(adopt(destination,{...pins,point:11},[],paths));
  await assert.rejects(adopt(destination,pins,source,paths,true));
  const fake=dir('fake');
  put(fake,encode([['local-zero-v1',pins.roles[0][0],'0x00',[]]]));
  await assert.rejects(restore([fake]));
  symlinkSync(paths[0],dir('link'));
  await assert.rejects(restore([dir('link')]));
  chmodSync(paths[0],0o644);
  await assert.rejects(restore(paths));
  assert.equal(packets(parts).length,0);
  assert.deepEqual(await plan(),ready);
});

disk('altering a retained path fails even if another valid provider has the whole answer',async f=>{
  await f.restore([f.paths[0]],f.source);
  const p=join(f.parts,packets(f.parts)[0]);
  writeFileSync(p,Buffer.from('{}\n'));
  await assert.rejects(f.plan());
  await assert.rejects(f.restore(f.paths));
  assert(!existsSync(f.copies));
});

disk('incomplete private imports and unrequested extra arguments leak neither selection nor record',async f=>{
  const {destination,dir,source,pins,paths,history,copies}=f;
  const roles=dir('private-roles');put(roles,encode([pins.roles]));
  const run=(m,...more)=>spawnSync(process.execPath,[program,m,destination,'12','12',pins.tip,pins.binding,roles,...more],
    {input:'mist\n',encoding:'utf8',timeout:20000,env:{}});
  for(const r of [run('--join',...source,'--',paths[0]),run('--plan','mist'),run('--join','--',dir('private-selection'))]){
    assert.equal(r.status,2);assert.equal(r.stdout,'');
    assert.match(r.stderr,/^INCOMPLETE/);
    assert(!/mist|fern|0x|private-selection|archive-|\/tmp/.test(r.stderr));
  }
  const plan=run('--plan');
  assert.equal(plan.status,0);
  assert(!/mist|fern/.test(plan.stdout));
  assert(plan.stdout.trim().split('\n').every(s=>JSON.parse(s).method==='eth_getProof'));
  const done=run('--join','--',paths[1]);
  assert.equal(done.status,0);
  assert((JSON.parse(done.stdout)).complete);
  assert(!/mist|fern|0x|private-selection|archive-|\/tmp/.test(done.stdout));
  assert((await gather(pins,[history],[copies])).complete);
});

disk('two disjoint retained histories can be joined after the first store disappears',async f=>{
  const {restore,plan,dir,location,paths,history,copies,pins}=f;
  const tmp=mkdtempDisposableSync(join(tmpdir(),'caw-history-source-'));
  try{
    const names=readdirSync(location),threshold=pins.end-3;
    for(const name of names){
      const old=join(location,name);
      const part=/^(?:header|receipts)-([0-9]+)[.]json$/.exec(name);
      if(name==='.scope'||part&&Number(part[1])<=threshold){
        put(join(tmp.path,name),readFileSync(old));
        if(part)unlinkSync(old);
      }
    }
    await assert.rejects(restore(paths,[location]));
    assert(existsSync(join(history,'header-'+pins.end+'.json')));
    assert(!existsSync(copies));
    await assert.rejects(plan());
    // The late archive cannot furnish the terminal proof. It can only
    // repair the lower part of this lineage using the prior retained bytes.
    await assert.rejects(adopt(dir('second-alone'),pins,[tmp.path],paths));
    for(const name of readdirSync(location))unlinkSync(join(location,name));
    assert((await restore(paths,[tmp.path])).complete);
    tmp.remove();
    assert((await gather(pins,[history],[copies])).complete);
    assert.deepEqual((await plan()).missing,[]);
  }finally{tmp.remove()}
});

disk('a partial store cannot hide invalid data behind a complete name or a verified marker',async f=>{
  const {paths,pins,source,history,parts,copies,restore,plan,dir}=f;
  const bad=dir('not-a-record');
  put(bad,Buffer.from('{"jsonrpc":"2.0","id":3,"error":{},"result":null}\n'));
  await assert.rejects(restore([bad],source));
  await assert.rejects(restore([paths[0],paths[0]]));
  await assert.rejects(adopt(dir('inside'),pins,[],Array(33).fill(bad)));
  assert((await restore(paths)).complete);
  const first=join(copies,packets(copies)[0]);
  writeFileSync(first,Buffer.from('{}\n'));
  await assert.rejects(restore());
  await assert.rejects(openName(pins,[history],[copies],'mist'));
  const k=packets(parts)[0];
  const raw=readFileSync(join(parts,k));
  unlinkSync(join(parts,k));
  symlinkSync(bad,join(parts,k));
  await assert.rejects(plan());
  unlinkSync(join(parts,k));
  put(join(parts,k),raw);
  assert((await plan()).complete); // proof coverage, not a successful reopen
  await assert.rejects(restore());
});
