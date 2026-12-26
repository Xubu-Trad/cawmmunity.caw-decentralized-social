// Local loopback trial, one operator. Keep this separate from any claim
// of external custody, guest restarts, Geth agreement or real outages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempDisposableSync,existsSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {endpoint} from './custody-archive-fixture.mjs';
import {fixture} from './splice-fixture.mjs';
import {put,encode,anchor,rebuild} from './range-reader.mjs';
import {unpack} from './recover.mjs';
import {watch} from './watch.mjs';
import {attend,reopen,context,stage,recordPin,answer,reveal} from './range-pair.mjs';
import {windowCommand} from './range-window.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const example=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));

async function drill(root,{earlier:a,later:b,tail},mark){
  const make=k=>{const p=join(root,k);mkdirSync(p,{mode:0o700});return p};
  const room=make('clock'),log=make('witness'),pins=make('outside');
  const write=(where,f,data)=>{
    const p=join(where,f);
    put(p,Buffer.isBuffer(data)?data:Buffer.from(data+'\n'));return p;
  };
  const retain=(dir,k)=>write(pins,k+'.pin',readFileSync(join(dir,k+'.pin')));
  const h=n=>n.toString(16).padStart(64,'0');
  const pause=()=>wait(80);
  write(pins,'roster.pin',h(91));
  const given=[write(root,'parent',a.settings.origin.slice(2)),write(root,'roles',encode(a.settings.roles))];
  let points=[];
  for(const r of [a,b]){
    const n=r.settings.end,t=anchor(r.settings,r.held[1],r.held[3]).tip.slice(2);
    const keep=[String(n),write(root,'tip'+n,t),write(root,'round'+n,r.round),join(root,'observe'+n)];
    const held=r===a?a.held:tail;
    mark('collect-'+n);
    await endpoint(unpack([held[1],held[3]],n),new Map(),async port=>
      watch(['collect',...given,port,...keep,...points]));
    keep.push(write(root,'reference'+n,r.reference),write(root,'saved'+n,readFileSync(join(keep[3],'watch.pin'))));
    mark('recheck-'+n);
    await watch(['check',...given,...keep,...points]);
    points=[...keep,...points];
  }
  const rev='7'.repeat(40),plan=context('practice',rev,12,b.round,b.reference),rows=[];
  const witness=async data=>{
    mark('witness-'+(rows.length+1));
    await pause();
    const row=stage(rows,plan,Date.now(),20,data);rows.push(row);
    write(log,row.stage+'.json',encode(rows));
    write(pins,row.stage+'.pin',recordPin(row));
  };
  const card=['a','b'].map((who,i)=>[plan,who,h(30+i),h(40+i),h(50+i)]);
  const ready=card.map((c,i)=>reopen(...c,h(60+i),'practice'));
  let input;
  const command=async op=>{await pause();return windowCommand([op,...input])};
  const take=async k=>{
    mark('sample-'+k);
    const result=await command(k);
    assert.equal(result.phase,k);
    retain(room,k);
  };
  const raw=unpack([b.held[1]],12);
  mark('serve');
  await endpoint(raw,new Map(),async(port,counts)=>{
    input=['practice',rev,'20',port,room,log,pins,...given,...points];
    counts.observe=q=>assert(['eth_chainId','eth_getBlockByNumber'].includes(q.method));
    await take('start');
    await witness(card.map(a=>attend(...a)));
    await witness(ready);
    await take('online');
    assert.equal(counts.count,4);
    write(pins,'cutoff.pin',h(92));
    // Independent negative-control copy for a deliberate early close.
    mark('early-close-control');
    const failed=make('failed');
    for(const f of ['station.pin',...['start','online'].flatMap(k=>[k+'.attempt',k+'.json',k+'.pin'])])
      write(failed,f,readFileSync(join(room,f)));
    const early=()=>windowCommand(['closed',...input.map(x=>x===room?failed:x)]);
    await pause();
    await assert.rejects(early(),/inconclusive/);
    assert(existsSync(join(failed,'closed.attempt'))&&!existsSync(join(failed,'closed.pin')));
    await assert.rejects(early(),/incomplete/);
    assert.equal(counts.count,4);
    assert(!existsSync(join(room,'closed.pin')));
    mark('stop-listener');
  });
  // No response server exists below this point. Only an exact refusal
  // from the designated test listener is acceptable.
  await take('closed');
  const stop=readFileSync(join(pins,'closed.pin'),'utf8').trim();
  await witness(stop);
  await witness(h(93));
  mark('restore-both');
  const commitments=ready.map((a,i)=>{
    const replay=()=>rebuild(b.held.map(f=>Buffer.from(f)),b.settings,b.round,b.reference);
    const book=replay().book,one=replay().byName('mist');
    return answer(rows,a,book,one,h(101+i));
  });
  await witness(commitments.map(c=>c.held));
  await take('held');
  await witness(ready.map((c,i)=>reveal(rows,c,commitments[i])));
  await take('end');
  mark('verify');
  const summary=await command('verify');
  assert.equal(summary.privateResultsCompared,2);
  assert.equal(summary.independentCustody,false);
  assert.equal(summary.refusalRounds,3);
  assert.equal(summary.builderOutageProved,false);
  assert(!/mist|fern|writerAtPriorEpoch/i.test(JSON.stringify(summary)));
  mark('repeated-close-control');
  await assert.rejects(command('closed'));
  let bad=0;
  for(const f of [join(room,'station.pin'),join(pins,'roster.pin'),join(pins,'cutoff.pin'),
    join(pins,'arrive.pin'),join(pins,'challenge.pin'),join(log,'compare.json'),
    join(room,'start.json'),join(room,'closed.attempt'),join(pins,'online.pin'),join(room,'closed.json'),join(room,'held.pin'),
    join(pins,'end.pin'),join(points[3],'headers.ndjson'),join(points[9],'programs.ndjson')]){
    mark('damage-'+(++bad));
    const original=readFileSync(f);
    try{writeFileSync(f,original.subarray(0,3));await assert.rejects(command('verify'))}
    finally{writeFileSync(f,original)}
  }
  mark('verify-again');
  assert.deepEqual(await command('verify'),summary);
}

test('witness spans the same local listener across both holders and the comparison',async t=>{
  // Diagnostics are limited to stages of the public synthetic test and
  // elapsed times. Never print a pin, port, path, private selection or clock.
  const tick=()=>Number(process.hrtime.bigint()/1000000n);
  let phase,start,wall;
  const mark=k=>{phase=k;start=tick();wall=Date.now()};
  mark('isolation');
  try{
    assert.equal(process.platform,'linux');
    const all=Object.values(networkInterfaces()).flat();
    assert(all.every(x=>x.internal),'isolate first');
    assert(all.some(x=>x.address==='127.0.0.1'),'enable loopback inside the test namespace');
    mark('create-test-room');
    const temp=mkdtempDisposableSync(join(tmpdir(),'range-window-'));
    try{await drill(temp.path,example,mark);mark('dispose')}finally{temp.remove()}
  }catch(e){
    const elapsed=tick()-start,skew=Date.now()-wall-elapsed;
    t.diagnostic('first incomplete stage '+phase+' / elapsed ms '+elapsed+' / wall minus monotonic ms '+skew);
    throw e;
  }
});
