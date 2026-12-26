// Offline with a private loopback. Only the five retained files, the old
// seal, and the new outside observations survive the simulated source loss.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,existsSync,mkdirSync,mkdtempDisposableSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join} from 'node:path';
import {endpoint} from './custody-archive-fixture.mjs';
import {fixture} from './splice-fixture.mjs';
import {openParts,put,names,encode,rebuild} from './range-reader.mjs';
import {unpack} from './recover.mjs';
import {extend} from './extend-range.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const example=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

// The substitute RPC has no earlier headers, receipts or storage heights.
// This service deliberately accepts only the exact reviewed proof requests.
function replacement(tail){
  const parts=unpack(tail.slice(1,4),12);
  const slots=tail[4].toString().trim().split('\n').map(s=>JSON.parse(s));
  assert.deepEqual([...parts.blocks.keys()],[12]);
  assert.deepEqual([...parts.batches.keys()],[12]);
  const block=parts.blocks.get(12)[0];
  assert.equal(slots.length,6);
  const storage=new Map([[block.hash,q=>{
    const [address,keys]=q.params;
    const matches=slots.filter(p=>p.address===address&&p.storageProof.length===keys.length&&
      p.storageProof.every((x,i)=>BigInt(x.key)===BigInt(keys[i])));
    assert.equal(matches.length,1);
    return {id:q.id,jsonrpc:'2.0',result:matches[0]};
  }]]);
  return job=>endpoint(parts,storage,job);
}

async function check(root,style,{earlier:a,later:b,tail}){
  const h=n=>join(root,n);
  const writer=(name,bytes)=>{const p=h(name);put(p,Buffer.from(bytes));return p};
  mkdirSync(h('old'),{mode:0o700});
  names.forEach((n,i)=>writer('old/'+n,a.held[i]));
  const input=['11',writer('parent',a.settings.origin.slice(2)),writer('roles',encode(a.settings.roles)),
    writer('early',a.round),writer('outside-before',a.reference),h('old'),writer('seal',a.seal),
    '12',writer('later',b.round),writer('outside-after',b.reference),h('new')];
  const incorrect=writer('wrong','f'.repeat(64));
  const traffic=[];
  const attach=stats=>{
    stats.single=style==='single';
    stats.observe=q=>traffic.push(JSON.stringify(q));
  };
  const resume=(mode,port,args=input)=>extend([mode,style,...args,port]);
  const offline=()=>extend(['compare','offline',...input]);
  await replacement(tail)(async(port,stats)=>{
    attach(stats);
    for(const i of [3,4,6])await assert.rejects(resume('start',port,input.with(i,incorrect)));
    await assert.rejects(resume('start',port,input.with(10,h('old/new'))));
    assert.equal(stats.count,0);
    await assert.rejects(resume('start',port,input.with(9,incorrect)),/later outside pin/);
    assert.equal(stats.count,2);
    assert(!existsSync(h('new')));
    stats.drop=6;
    await assert.rejects(resume('start',port));
    assert.equal(stats.refused,1);
    assert.equal(stats.storage,6);
    assert.equal(stats.receipts,1);
    assert.equal(readdirSync(h('new')).filter(s=>s.startsWith('group-')).length,5);
    assert(!existsSync(h('new/ordinary')));
  });

  const resumed=await replacement(tail)(async(port,stats)=>{
    attach(stats);
    const result=await resume('resume',port);
    assert.equal(stats.storage,1);
    assert.equal(stats.receipts,0);
    assert.equal(stats.refused,0);
    return result;
  });
  for(const secret of ['mist','fern',a.round,a.reference,b.round,b.reference,root])
    assert(!traffic.some(raw=>raw.includes(secret)));
  for(const {method,params} of traffic.map(x=>JSON.parse(x))){
    if(['eth_getBlockByNumber','eth_getBlockReceipts'].includes(method))assert.equal(params[0],'0xc');
    if(method==='eth_getProof'&&!params[1].length)assert.equal(params[2],'0xc');
  }
  assert.equal(resumed.addedReceipts,1);
  assert.equal(resumed.fundedTransfersByEarlierAuthors,1);
  assert.equal(resumed.terminalSlots,36);
  assert.deepEqual(await offline(),resumed);
  const ref=data=>rebuild(data,b.settings,b.round,b.reference);
  const got=ref(openParts(h('new/ordinary'))),full=ref(b.held);
  assert.deepEqual(got.book,full.book);
  for(const name of ['mist','fern'])assert.deepEqual(got.byName(name),full.byName(name));
  assert.deepEqual(openParts(h('old')),a.held);
  for(const path of [...input.slice(1,5),input[6],...input.slice(8,10),
    ...['old','new/ordinary'].flatMap(d=>names.map(n=>h(d+'/'+n)))]){
    const previous=readFileSync(path);
    try{
      writeFileSync(path,previous.subarray(0,2));
      await assert.rejects(offline());
    }finally{writeFileSync(path,previous)}
  }
  assert.deepEqual(await offline(),resumed);
}

for(const style of ['block','single'])test('only the suffix service is left, '+style,async()=>{
  assert.equal(process.platform,'linux');
  assert(Object.values(networkInterfaces()).flat().every(x=>x.internal),'isolate first');
  const temp=mkdtempDisposableSync(join(tmpdir(),'extension-'));
  try{await check(temp.path,style,example)}finally{temp.remove()}
});
