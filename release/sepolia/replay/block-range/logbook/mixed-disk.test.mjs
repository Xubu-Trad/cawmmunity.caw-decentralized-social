// One Linux test process drives fresh offline CLI processes. All evidence,
// cutoff, names, delays and the source history are invented. No real reboot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,mkdirSync,readFileSync,existsSync,readdirSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {generate,pieces} from './segment-control.mjs';
import {successive} from './photo-example.mjs';
import {retainIntervals} from './segments.mjs';
import {names,bytes,encode,put} from './range-reader.mjs';

const here=k=>fileURLToPath(new URL(k,import.meta.url));
const cmd='mixed-station.mjs',revision='7'.repeat(40);
function run(file,args,input='',reject=false){
  const r=spawnSync(process.execPath,[here(file),...args],
    {input,encoding:'utf8',timeout:120000,maxBuffer:8192,env:{PATH:process.env.PATH}});
  assert.equal(r.error,undefined);
  assert.equal(r.signal,null);
  assert.equal(r.status,reject?2:0);
  if(reject){
    assert.match(r.stderr,/^INCOMPLETE\./);
    assert.doesNotMatch(r.stderr,/mist|fern|0x|[0-9a-f]{64}|\//i);
    assert.equal(r.stdout,'');return;
  }
  assert.equal(r.stderr,'');
  assert.doesNotMatch(r.stdout,/mist|fern|0x|[0-9a-f]{64}/i);
  const report=JSON.parse(r.stdout);
  assert.equal(report.release??report.publicTransactions,false);
  return report;
}
async function play(root,legacy=false){
  const path=k=>join(root,k);
  const dir=k=>{const d=path(k);mkdirSync(d,{mode:0o700});return d};
  const write=(name,raw)=>{const s=path(name);put(s,raw);return s};
  const outside=(k,raw)=>write(k,Buffer.from(bytes(raw)+'\n'));
  const raw=dir('A-store'),base=dir('B-preparation');
  generate([base,'b']);
  const A=dir('A'),B=dir('B'),W=dir('witness');
  const levels='11,12,15,16,17',points=join(base,'points'),latest=join(base,'latest');
  const full=successive(17),fullReceipt=write('A-receipt',full.seal);
  const lots=pieces(undefined,'b'),r=retainIntervals(lots,full.reference);
  const cutsReceipt=write('B-receipt',encode(r.record));
  names.forEach((n,i)=>put(join(raw,n),full.held[i]));
  const agreed=path('outside'),mode='mixed-practice';
  run(cmd,['itinerary',levels,points,latest,agreed]);
  const args=(side,c=mode)=>[levels,points,latest,c,revision,side,agreed,...(side==='a'?
    [raw,fullReceipt,path('AP'),A]:[join(base,'raw'),cutsReceipt,path('BP'),B])];
  outside('AP',full.seal);outside('BP',encode(r.record));
  const entries=k=>[join(A,k+'.json'),join(B,k+'.json')];
  const stage=k=>[join(W,k+'.json'),path(k+'.saved')];
  const witness=async(k,...tail)=>{
    await pause(40);
    const out=run('range-session.mjs',['witness',k,mode,revision,W,'17',
      join(points,'17.round'),join(points,'17.ref'),'5',agreed,...tail]);
    assert.equal(out.event,k);
    write(k+'.saved',readFileSync(join(W,k+'.pin')));
  };
  const both=(step,extra=[],input='')=>['a','b'].map(id=>run(cmd,[step,...args(id),...extra],input));
  const stop=write('stop',Buffer.from('9'.repeat(64)+'\n'));
  run(cmd,['arrive',...args('a').with(6,stop)],'',true);
  run(cmd,['arrive',...args('b').with(9,stop)],'',true);
  both('arrive');
  await witness('arrive',...entries('arrival'));
  run(cmd,['restart',...args('a','mixed-reopened')],'',true);
  both('restart');
  await witness('ready',...stage('arrive'),...entries('ready'));
  await witness('outage',...stage('ready'),stop);
  await witness('challenge',...stage('outage'));
  const request=readFileSync(join(base,'name'),'utf8');
  run(cmd,['hold',...args('a'),...stage('ready')],request,true);
  assert.ok(!existsSync(join(A,'sealed.json')));
  const checks=both('hold',stage('challenge'),request);
  assert.deepEqual(checks.map(s=>s.storageHeights),[[17],[11,12,15,16,17]]);
  assert.ok(checks.every(s=>s.selectedNameRequested&&!s.independentCustody&&!s.builderOutageProved));
  run(cmd,['open',...args('b'),...stage('challenge')],'',true);
  assert.ok(!existsSync(join(B,'opening.json')));
  await witness('freeze',...stage('challenge'),...entries('sealed'));
  if(legacy){
    const out=both('open',stage('freeze'));
    assert.ok(out.every(x=>x.openingWritten&&!x.secondFreezePinChecked&&!x.compared));
  }else{
    // One process made these copies. The test establishes no independence.
    const [log,reported]=stage('freeze'),correct=readFileSync(reported);
    const alias=path('alias');
    symlinkSync(reported,alias);
    for(const [i,id] of ['a','b'].entries()){
      const station=[A,B][i],other=write(id+'.retained',correct);
      const argsFor=(op,...pins)=>[op,...args(id),log,reported,...pins];
      const snapshot=()=>readdirSync(station).sort().map(name=>[name,bytes(readFileSync(join(station,name)))]);
      const before=snapshot();
      for(const op of ['check-freeze','open-checked']){
        for(const bad of [[],[path('absent')],[reported],[alias],[stop],[other,other]])
          run(cmd,argsFor(op,...bad),'',true);
        run(cmd,[op,...args(id),...stage('challenge'),other],'',true);
        run(cmd,argsFor(op,other).with(7,stop),'',true);
      }
      const r=run(cmd,argsFor('check-freeze',other));
      assert.equal(r.event,'check-freeze');
      assert.ok(r.secondFreezePinChecked&&!r.openingWritten&&!r.compared&&!r.selectedNameRequested);
      // A previous success must not be cached. Change the same file in place.
      writeFileSync(other,readFileSync(stop));
      run(cmd,argsFor('open-checked',other),'',true);
      assert.deepEqual(snapshot(),before);
      assert.ok(!existsSync(join(station,'opening.json')));
      // Disposable positive control only. Never repair a real refusal.
      const fresh=write(id+'.control',correct);
      const out=run(cmd,argsFor('open-checked',fresh));
      assert.ok(out.secondFreezePinChecked&&out.openingWritten&&!out.compared&&!out.selectedNameRequested);
      const saved=readFileSync(join(station,'opening.json'));
      run(cmd,argsFor('open-checked',fresh),'',true);
      assert.deepEqual(readFileSync(join(station,'opening.json')),saved);
    }
  }
  await witness('compare',...stage('freeze'),...entries('opening'));
  assert.ok(both('check',stage('compare')).every(x=>x.compared));
  run(cmd,['check',...args('b'),stage('compare')[0],stage('freeze')[1]],'',true);
  // Each of the nine values is copied independently in the real procedure.
  const six=dir('six'),cards=dir('three');
  for(const step of ['arrive','ready','outage','challenge','freeze','compare'])
    put(join(six,step+'.pin'),readFileSync(stage(step)[1]));
  const ticket=(party,...paths)=>['ticket',levels,points,latest,mode,revision,party,agreed,six,...paths];
  const opening=entries('opening'),frozen=stage('freeze')[0];
  const final=stage('compare')[0],saved=path('closed.pin');
  run(cmd,ticket('witness',frozen,path('no-early')),'',true);
  run(cmd,ticket('b',frozen,opening[0],path('no-switch')),'',true);
  run(cmd,ticket('witness',final,join(cards,'witness.pin')));
  for(const [i,party] of ['a','b'].entries())
    run(cmd,ticket(party,frozen,opening[i],join(cards,party+'.pin')));
  run(cmd,ticket('bundle',cards,saved));
  const opened=[];
  for(const party of ['a','b']){
    // No credentials, earlier station, witness history or opening.
    const fresh=dir('empty-'+party);
    const cold=['restore',...args(party).with(10,fresh),six,cards,saved];
    const file=join(fresh,'private.html');
    run(cmd,cold.with(-1,stop),request,true);
    run(cmd,cold,'fern\n',true);
    assert.ok(!existsSync(file));
    const result=run(cmd,cold,request);
    assert.ok(result.compared&&result.selectedNameRequested&&!result.signingAuthorityRecovered);
    const page=readFileSync(file,'utf8');
    assert.match(page,/Recovered Journal/);
    opened.push(page);
    run(cmd,cold,request,true);
    assert.equal(readFileSync(file,'utf8'),page);
  }
  assert.equal(opened[0],opened[1]);
  for(const f of ['arrival','ready','sealed','opening'])
    for(const p of entries(f))assert.doesNotMatch(readFileSync(p,'utf8'),/mist|fern|0x|posts|image:|rewards/i);
}

for(const legacy of [false,true])test(legacy?'mixed historical open reports no separate pin check':
  'mixed checked opening for both stores refuses missing, aliased, wrong and changed second pins',async()=>{
  assert.equal(process.platform,'linux');
  assert.ok(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const temp=mkdtempDisposableSync(join(resolve(tmpdir()),'mixed-disk-'));
  try{await play(temp.path,legacy)}finally{temp.remove()}
});
