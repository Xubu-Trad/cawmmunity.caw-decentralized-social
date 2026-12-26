import assert from 'node:assert/strict';
import test from 'node:test';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdirSync,mkdtempDisposableSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {endpoint} from './custody-archive-fixture.mjs';
import {pieces} from './segment-control.mjs';
import {unpack} from './recover.mjs';
import {intakeColumns} from './column-intake.mjs';
import {encode,put,openParts,rebuild,names,bytes,run} from './range-reader.mjs';

const [lot]=pieces([17]);
const {held,settings,round,reference}=lot;
const {blocks,batches,proofs}=unpack(held.slice(1,4),17);
const slots=held[4].toString().trim().split('\n').map(s=>JSON.parse(s));
const keep=(all,a,b)=>new Map([...all].filter(([i])=>i>=a&&i<=b));
const state=new Map([[blocks.get(17)[0].hash,req=>{
  const [who,keys]=req.params;
  const matches=slots.filter(p=>p.address===who&&p.storageProof.length===keys.length&&
    p.storageProof.every((k,i)=>BigInt(k.key)===BigInt(keys[i])));
  assert.equal(matches.length,1);
  return {id:req.id,jsonrpc:'2.0',result:matches[0]};
}]]);

async function staged(base,style){
  const path=p=>join(base,p);
  const [parent,roles,salt,ref,dir]=['parent','roles','round','anchor','work'].map(path);
  put(parent,Buffer.from(settings.origin.slice(2)));
  put(roles,encode(settings.roles));put(salt,Buffer.from(round));put(ref,Buffer.from(reference));
  mkdirSync(dir,{mode:0o700});
  const read=(k,...args)=>intakeColumns([k,'17',parent,roles,salt,ref,dir,...args]);
  const tape=[];
  const at=(kind,n)=>join(dir,'parts',kind+'-'+n+'.json');
  const output=join(dir,'terminal','ordinary');
  // The first operator has five headers, no receipts and no state.
  const headers=async(a,b,through,partial)=>endpoint({blocks:keep(blocks,a,b)},new Map(),async(port,s)=>{
    s.observe=q=>tape.push(['header',q]);
    const go=()=>read('header','block',String(through),port);
    if(partial){
      await assert.rejects(go());
      assert.equal(s.refused,1);
      assert(existsSync(at('header',a))&&!existsSync(at('header',a-1)));
      // An unrelated terminal reference cannot refresh an existing partial.
      const count=s.count;
      writeFileSync(ref,'f'.repeat(64));
      try{await assert.rejects(go())}finally{writeFileSync(ref,reference)}
      await assert.rejects(read('receipts',style,'1',port));
      await assert.rejects(read('proofs','start',port));
      assert.equal(count,s.count);
    }else{
      const r=await go();
      assert.equal(r.headers,17);assert.equal(s.refused,0);
      const count=s.count;
      assert.equal((await go()).stage,'ALREADY_HELD');
      assert.equal(count,s.count);
    }
  });
  await headers(13,17,1,true);
  await headers(1,12,1,false);
  // Whole receipt mode has no access to a block method. In single mode the
  // receipt source must supply its OWN hash hints at only those heights.
  const receipts=async(a,b,partial)=>{
    const src={batches:keep(batches,a,b)};
    if(style==='single')src.blocks=keep(blocks,a,b);
    await endpoint(src,new Map(),async(port,s)=>{
      s.single=style==='single';
      s.observe=q=>tape.push(['receipts',q]);
      const go=()=>read('receipts',style,'1',port);
      if(partial){
        await assert.rejects(go());
        assert.equal(s.refused,1);
        assert(existsSync(at('receipts',a))&&!existsSync(at('receipts',a-1)));
        assert(!existsSync(output));
      }else{
        const r=await go();
        assert.equal(r.receipts,24);assert.equal(r.receiptHeights,17);
        assert.equal(s.refused,0);
      }
    });
  };
  await receipts(10,17,true);
  await receipts(1,9,false);
  // A third role. No block or receipt route exists on the proof service.
  const proof=async partial=>endpoint({proofs},state,async(port,s)=>{
    s.observe=q=>tape.push(['proofs',q]);
    if(partial){
      const f=at('receipts',9),raw=readFileSync(f);
      writeFileSync(f,'[]\n');
      try{await assert.rejects(read('proofs','start',port))}finally{writeFileSync(f,raw)}
      assert.equal(s.count,0);
      s.drop=1;
      await assert.rejects(read('proofs','start',port));
      assert.equal(s.refused,1);
      assert(!existsSync(output));
    }else{
      const r=await read('proofs','resume',port);
      assert.equal(s.refused,0);assert.equal(r.receipts,24);
      assert.equal(r.offlineVerification,false);assert(!r.independentCustody);
      const count=s.count;
      await assert.rejects(read('proofs','resume',port));
      await assert.rejects(read('header','block','1',port));
      assert.equal(count,s.count);
    }
  });
  await proof(true);
  await proof(false);
  const r=await read('verify');
  assert(r.offlineVerification&&!r.selectedNameRequested&&!r.release);
  assert.deepEqual([r.storagePoint,r.terminalSlots,r.positiveFiveComponentTransfers],[17,39,2]);
  assert(!r.allHeightsStorageChecked&&!r.referenceOriginProved);
  const one=rebuild(openParts(output),settings,round,reference);
  const original=rebuild(held,settings,round,reference);
  assert.deepEqual(one.book,original.book);
  for(const name of ['mist','fern'])assert.deepEqual(one.byName(name),original.byName(name));
  assert.throws(()=>one.byName('notregistered'));
  const plan={
    header:['eth_chainId','eth_getBlockByNumber'],
    receipts:style==='block'?['eth_chainId','eth_getBlockReceipts']:
      ['eth_chainId','eth_getBlockByNumber','eth_getTransactionReceipt'],
    proofs:['eth_chainId','eth_getProof']
  };
  for(const [role,q] of tape)assert(plan[role].includes(q.method));
  assert(!/mist|fern/i.test(JSON.stringify(tape)));
  assert(!tape.some(([role,q])=>role==='receipts'&&q.params[0]==='0xb'));
  assert.deepEqual([r.headers,r.receipts,r.next.header,r.next.receipts],[17,24,0,0]);
  // Carry only the ordinary files. Reopen from a different working
  // directory. The separate inputs remain with the holder.
  const disk=path('replacement');
  mkdirSync(disk,{mode:0o700});
  const pins=['17',parent,roles,salt,ref],seal=path('seal'),book=path('book');
  run(['seal',...pins,output,seal]);
  for(const k of names)put(join(disk,k),readFileSync(join(output,k)));
  run(['all',...pins,disk,seal,book]);
  assert.equal(bytes(readFileSync(book)),'7194c712eb5b1d5b12d560ac79e1c710570e820dd45a64f4a2d9447da5242f69');
  for(const name of ['mist','fern']){
    const result=path('private-'+name);
    const child=spawnSync(process.execPath,[fileURLToPath(new URL('./range-reader.mjs',import.meta.url)),
      'one',...pins,disk,seal,result],{input:name+'\n',cwd:base,env:{LANG:'C',TZ:'UTC'},timeout:60000});
    assert.ifError(child.error);
    assert.equal(child.status,0);
    assert(!/mist|fern/i.test(child.stdout.toString()));
    assert.deepEqual(JSON.parse(readFileSync(result)),JSON.parse(JSON.stringify(original.byName(name))));
  }
  return tape.length;
}

for(const style of ['block','single'])test('disjoint services can disappear one after another, '+style,async()=>{
  assert.equal(process.platform,'linux');
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const d=mkdtempDisposableSync(join(tmpdir(),'columns-'));
  try{await staged(d.path,style)}finally{d.remove()}
});
