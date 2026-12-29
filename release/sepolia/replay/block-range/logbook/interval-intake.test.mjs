import assert from 'node:assert/strict';
import test from 'node:test';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdirSync,mkdtempDisposableSync,readdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {endpoint} from './custody-archive-fixture.mjs';
import {pieces} from './segment-control.mjs';
import {run as reader} from './segment-files.mjs';
import {unpack} from './recover.mjs';
import {intake} from './interval-intake.mjs';
import {bytes,encode,names,put,openParts} from './range-reader.mjs';

const lots=pieces();
const levels=lots.map(l=>l.settings.end).join(',');
const q=x=>'0x'+x.toString(16);

// A newly started test listener can serve just one interval. It has no
// headers or receipts from an earlier source and no name lookup.
function attach(lot,action){
  const {held,settings:{end}}=lot;
  const groups=unpack(held.slice(1,4),end);
  const slots=held[4].toString().trim().split('\n').map(line=>JSON.parse(line));
  const root=groups.blocks.get(end)[0].hash;
  const storage=new Map([[root,req=>{
    const [who,keys]=req.params;
    const matches=slots.filter(p=>p.address===who&&p.storageProof.length===keys.length&&
      p.storageProof.every((k,i)=>BigInt(k.key)===BigInt(keys[i])));
    assert.equal(matches.length,1);
    return {id:req.id,jsonrpc:'2.0',result:matches[0]};
  }]]);
  return endpoint(groups,storage,action);
}
async function testRoute(base,style){
  const path=n=>join(base,n);
  const create=n=>{mkdirSync(path(n),{mode:0o700});return path(n)};
  const pins=create('points'),cache=create('cache'),raw=create('raw');
  const latest=lots.at(-1).reference,last=path('last');
  const write=(p,x)=>put(p,Buffer.from(x+'\n'));
  const files=[levels,pins,last,raw,cache];
  write(last,latest);write(join(pins,'parent'),lots[0].settings.origin.slice(2));
  put(join(pins,'roles.json'),encode(lots[0].settings.roles));
  for(const {settings:{end},round,reference} of lots){
    write(join(pins,end+'.round'),round);
    write(join(pins,end+'.ref'),reference);
  }
  let previous=0;
  const calls=[];
  for(const [i,lot] of lots.entries()){
    const traffic=[];
    const {end}=lot.settings;
    const stage=join(cache,String(end)),installed=join(raw,String(end));
    const step=(op,p)=>intake([op,style,...files,String(end),p]);
    const install=()=>intake(['install','offline',...files,String(end)]);
    const observe=stats=>{
      stats.single=style==='single';
      stats.observe=req=>traffic.push(req);
    };
    await attach(lot,async(port,stats)=>{
      observe(stats);
      if(!i){
        await assert.rejects(intake(['start',style,...files,'12',port]));
        await assert.rejects(intake(['start',style,...files,String(end),'https://remote']));
        await assert.rejects(intake(['start',style,...files.with(2,join(pins,'17.ref')),String(end),port]));
        assert.equal(stats.count,0);
      }else{
        const earlier=join(raw,String(previous),'receipts.ndjson');
        const original=readFileSync(earlier);
        writeFileSync(earlier,'[]\n');
        try{await assert.rejects(step('start',port))}finally{writeFileSync(earlier,original)}
        assert.equal(stats.count,0);
      }
      stats.drop=1;
      await assert.rejects(step('start',port));
      assert.equal(stats.refused,1);
      assert.equal(stats.storage,1);
      assert.equal(existsSync(installed),false);
      assert.equal(existsSync(join(stage,'ordinary')),false);
    });
    await assert.rejects(install());
    await attach(lot,async(port,stats)=>{
      observe(stats);
      for(const p of [join(cache,'.scope'),join(cache,'.prior-'+end,'.scope'),join(pins,'11.round')]){
        const saved=readFileSync(p);
        writeFileSync(p,'a'.repeat(64)+'\n');
        try{await assert.rejects(step('resume',port))}finally{writeFileSync(p,saved)}
      }
      assert.equal(stats.count,0);
    });
    await attach(lot,async(port,stats)=>{
      observe(stats);
      const partial=await step('resume',port);
      assert.equal(partial.scope,'LOCAL_STAGE_ONLY');
      assert.equal(partial.selectedNameRequested,false);
      assert.equal(stats.receipts,0);
      assert.equal(stats.refused,0);
    });
    // Both listeners have closed. A modified prefix receipt cannot replace
    // the observation made before this interval.
    const marker=join(stage,'.scope');
    const held=readFileSync(marker);
    writeFileSync(marker,'2'.repeat(64)+'\n');
    try{await assert.rejects(install())}finally{writeFileSync(marker,held)}
    assert.equal(existsSync(installed),false);
    const report=await install();
    assert.deepEqual([report.first,report.last,report.storagePoints,report.more],
      [previous+1,end,i+1,i<lots.length-1]);
    await assert.rejects(install());
    const taken=openParts(installed);
    const groups=unpack(taken.slice(1,3),end);
    assert.equal(groups.blocks.size,end-previous);
    const allowed=new Set([...groups.blocks.values()].flat().flatMap(b=>b.transactions));
    for(const {method,params} of traffic){
      const [p,s,t]=params;
      if(method==='eth_getBlockByNumber'||method==='eth_getBlockReceipts')
        assert(Number(p)>previous&&Number(p)<=end);
      else if(method==='eth_getTransactionReceipt')assert(allowed.has(p));
      else if(method==='eth_getProof'){
        assert(lot.settings.roles.some(([owner])=>owner===p));
        if(!s.length)assert.equal(t,q(end));
        else assert.deepEqual(t,{blockHash:groups.blocks.get(end)[0].hash,requireCanonical:true});
      }else assert.deepEqual([method,params],['eth_chainId',[]]);
      assert(!/mist|fern/.test(JSON.stringify(params)));
    }
    previous=end;
    calls.push(traffic.length);
  }
  assert.equal(calls.length,5);
  assert.deepEqual(readdirSync(raw).sort(),levels.split(','));
  assert.deepEqual(readdirSync(join(raw,'16')).sort(),[...names].sort());
  const evidence=path('saved'),pin=path('pin'),book=path('book');
  const request=files.slice(0,4);
  const r=reader(['retain',...request,evidence]);
  assert.equal(r.independentCustody,false);
  assert.equal(r.selectedNameRequested,false);
  assert.deepEqual(r.storageSlots,[36,36,39,39,39]);
  write(pin,bytes(readFileSync(evidence)));
  const check=reader(['book',...request,evidence,pin,book]);
  assert.equal(check.matchedOriginal,true);
  assert.equal(bytes(readFileSync(book)),'7194c712eb5b1d5b12d560ac79e1c710570e820dd45a64f4a2d9447da5242f69');
  assert.deepEqual([r.names,r.posts,r.receipts,r.transfers],[2,3,24,2]);
}
for(const style of ['block','single'])test('five sources can fail and be replaced independently, '+style,async()=>{
  assert.equal(process.platform,'linux');
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const scratch=mkdtempDisposableSync(join(tmpdir(),'bands-'));
  try{await testRoute(scratch.path,style)}finally{scratch.remove()}
});
