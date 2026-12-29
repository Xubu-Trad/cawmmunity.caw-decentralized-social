// One Linux test process drives fresh offline CLI processes. All evidence,
// cutoff, names, delays and the source history are invented. No real reboot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,mkdirSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {generate,pieces} from './segment-control.mjs';
import {successive} from './photo-example.mjs';
import {retainIntervals} from './segments.mjs';
import {names,bytes,encode,put} from './range-reader.mjs';

const here=k=>fileURLToPath(new URL(k,import.meta.url));
const cmd='joint-station.mjs';
function run(file,args,input='',expected=0){
  const r=spawnSync(process.execPath,[here(file),...args],
    {input,encoding:'utf8',timeout:120000,maxBuffer:8192,env:{PATH:process.env.PATH}});
  assert.equal(r.error,undefined);
  assert.equal(r.signal,null);
  assert.equal(r.status,expected);
  if(expected===2){
    assert.match(r.stderr,/^INCOMPLETE\./);
    assert.equal(r.stdout,'');return;
  }
  assert.equal(r.stderr,'');
  assert.doesNotMatch(r.stdout,/mist|fern|0x|[0-9a-f]{64}/i);
  const report=JSON.parse(r.stdout);
  assert.equal(report.release??report.publicTransactions,false);
  return report;
}
function exercise(root){
  const path=k=>join(root,k);
  const dir=k=>{const d=path(k);mkdirSync(d,{mode:0o700});return d};
  const write=(p,bytes)=>{put(path(p),bytes);return path(p)};
  const a=dir('A-full'),b=dir('B-intervals');
  generate([b,'b']);
  const full=successive(17),lots=pieces(undefined,'b');
  names.forEach((n,i)=>put(join(a,n),full.held[i]));
  const receiptB=encode(retainIntervals(lots,full.reference).record);
  const before=(side,data)=>[write(side+'.record',data),write(side+'.pin',Buffer.from(bytes(data)+'\n'))];
  const first=before('a',full.seal),second=before('b',receiptB);
  const plan=['11,12,15,16,17',join(b,'points'),join(b,'latest'),path('itinerary')];
  run('mixed-station.mjs',['itinerary',...plan]);
  const ai=path('first-index'),bi=path('second-index');
  run(cmd,['index-a',...plan,a,...first,ai]);
  run(cmd,['index-b',...plan,join(b,'raw'),...second,bi]);
  for(const p of [ai,bi])assert.doesNotMatch(readFileSync(p,'utf8'),/mist|fern|0x|rewards|image:/i);

  function copy(name,miss){
    const target=dir(name);
    for(const [i,raw] of full.held.entries())if(!miss.includes(i))put(join(target,names[i]),raw);
    return target;
  }
  const x=copy('A-lost-state',[3,4]),other=copy('A-lost-receipts',[2]);
  const y=dir('B-lost-transfer');
  for(const {settings,held} of lots){
    const d=dir('B-lost-transfer/'+settings.end);
    for(const [i,file] of held.entries()){
      if(settings.end===16&&(i===1||i===2))continue;
      put(join(d,names[i]),file);
    }
  }
  const good=[...plan,x,...first,ai,y,...second,bi];
  const gap=good.with(4,other),page=path('joint.html');
  const loss=run(cmd,['survey',...gap],'',3);
  assert.equal(loss.attemptPossible,false);
  assert.equal(loss.unavailable,1);
  run(cmd,['page',...gap,page],'mist\n',2);
  run(cmd,['page',...good.with(-1,ai),page],'mist\n',2);
  run(cmd,['page',...good.with(6,second[1]),page],'mist\n',2);
  run(cmd,['page',...good,page],'fern\n',2);
  assert.ok(!existsSync(page));
  const seen=run(cmd,['survey',...good]);
  assert.equal(seen.selectedNameRequested,false);
  assert.equal(seen.missingA,2);assert.equal(seen.missingB,2);
  const ok=run(cmd,['page',...good,page],'mist\n');
  assert.equal(ok.reconstructedHistory,true);
  assert.equal(ok.eligibleForWitness,false);
  assert.equal(ok.soloRecovery,false);
  assert.equal(ok.independentCustody,false);
  const saved=readFileSync(page,'utf8');
  assert.match(saved,/Joint reconstruction/);
  assert.match(saved,/Two damaged copies/);
  assert.match(saved,/connect-src 'none'/);
  run(cmd,['page',...good,page],'mist\n',2);
  assert.equal(readFileSync(page,'utf8'),saved);
  assert.ok(!existsSync(join(y,'16','receipts.ndjson')));
  assert.ok(!existsSync(join(x,'slots.ndjson')));
}

test('joint last resort on copies only. two original failures, fresh output, no fallback or overwrite',()=>{
  assert.equal(process.platform,'linux');
  assert.ok(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const temp=mkdtempDisposableSync(join(resolve(tmpdir()),'joint-disk-'));
  try{exercise(temp.path)}finally{temp.remove()}
});
