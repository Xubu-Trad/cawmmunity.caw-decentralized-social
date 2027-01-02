// One host. Two role directories. Invented public or derived histories only.
// Test support, never admissible as evidence of independent operators.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync,mkdtempDisposableSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir,networkInterfaces} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {rawData,derivedData,produce,endpoint} from './custody-archive-fixture.mjs';

import {encode,put,pin,run} from './range-reader.mjs';

const launch=fileURLToPath(new URL('range-session.mjs',import.meta.url));
const recorder=fileURLToPath(new URL('range-capture.mjs',import.meta.url));
let lastStage='setup';
// Keep the fixture and the recorder on separate event loops and give each
// acquisition a new process. No inherited sockets, input stream or proxies.
async function capture(args){
  const job=spawn(process.execPath,[recorder,...args],{env:{},timeout:180000,
    killSignal:'SIGKILL',stdio:['ignore','pipe','pipe']});
  const out=[],err=[];
  job.stdout.on('data',b=>out.push(b));
  job.stderr.on('data',b=>err.push(b));
  const [code,signal]=await once(job,'close');
  assert(code===0&&!signal&&!err.length,'recorder stopped');
  return JSON.parse(Buffer.concat(out));
}
const rnd=()=>randomBytes(32).toString('hex');
export function privateStep(args,input='',refuse=false){
  lastStage=args.slice(0,2).join(' ');
  const p=spawnSync(process.execPath,[launch,...args],{input,encoding:'utf8',
    env:{PATH:process.env.PATH},maxBuffer:16384,timeout:300000,killSignal:'SIGKILL'});
  assert(!input||!(p.stderr+p.stdout).includes(input.trim()),'private request leaked');
  assert(!/(?:[a-f0-9]{32}|0x[0-9a-f]{8})/.test(p.stdout+p.stderr),'sensitive output');
  const label=args.slice(0,2).join(' ');
  if(refuse){
    assert(p.status===2&&!p.stdout&&p.stderr.startsWith('INCOMPLETE.'),label+' should fail');
    return;
  }
  assert(p.status===0&&!p.stderr&&!p.signal,label+' should pass');
  const r=JSON.parse(p.stdout);
  assert(r.event===args[1]&&r.mode===args[2]&&!r.independentCustody&&!r.builderOutageProved&&
    !r.eligibleForWitness&&!r.initialTrustEstablished&&!r.signingEnabled&&!r.publicTransactions);
  return r;
}

export async function exercise(sample,go,observer,extraRead,readView,beforeArrival){
  const mode=extraRead?'linked-practice':'practice';
  const temp=mkdtempDisposableSync(join(tmpdir(),'caw-two-stores-'));
  try{
    const h=(...x)=>join(temp.path,...x),newDir=(...x)=>{const d=h(...x);mkdirSync(d,{mode:0o700});return d};
    const w=newDir('w'),n=String(sample.end),rev='a'.repeat(40),round=rnd();
    const parent=sample.parts.blocks.get(1)[0].parentHash.slice(2);
    const sides=['a','b'];
    for(const d of ['w',...sides]){
      if(d!=='w'){newDir(d);newDir(d,'station')}
      put(h(d,'parent'),Buffer.from(parent));put(h(d,'programs'),encode(sample.roles));
      put(h(d,'round'),Buffer.from(round));
    }
    const cfg=d=>[n,h(d,'parent'),h(d,'programs')];
    // The third role receives only headers and terminal program proofs.
    // The test uses one source for both observations and a second reader.
    const receiptRows=[];
    const headers=Buffer.concat([...sample.parts.blocks].map(([,rows])=>encode(rows[0])));
    const proofs=Buffer.concat(sample.parts.proofs.map(encode));
    put(h('w','headers'),headers);put(h('w','proofs'),proofs);
    run(['reference',...cfg('w'),h('w','round'),h('w','headers'),h('w','proofs'),h('w','ref')]);
    lastStage='reference';
    const g=spawnSync(observer,['reference','range',h('w','round'),h('w','programs'),
      h('w','headers'),h('w','proofs'),h('w','other'),h('w','parent'),n],{timeout:60000});
    assert.equal(g.status,0,'independent reference implementation');
    assert.equal(pin(h('w','ref')),pin(h('w','other')));
    const more={};
    const inputs=d=>[...cfg(d),h(d,'round'),h(d,'ref'),h(d,'source','ordinary')];
    const holder=(op,d,...extra)=>['holder',op,mode,rev,d,h(d,'station'),...inputs(d),
      ...(more[d]??[h(d,'receipt')]),...extra];
    const pair=file=>sides.map(d=>h(d,'station',file+'.json'));
    const log=op=>[h('w',op+'.json'),h('w',op+'.pin')];
    const witness=(op,...files)=>['witness',op,mode,rev,w,n,h('w','round'),h('w','ref'),'1',...files];
    put(h('w','stop-id'),Buffer.from(rnd()));
    // A uses block receipt groups. B queries transaction by transaction from
    // a new listener. There is no lookup of a spelling during either capture.
    lastStage='trial source';
    await produce(go,temp.path,sample,async map=>{
      for(const d of sides){
        put(h(d,'ref'),readFileSync(h('w',d==='a'?'ref':'other')));
        await endpoint(sample.parts,map,async(port,stats)=>{
          lastStage='recorder '+d;stats.single=d==='b';
          const result=await capture(['start',d==='a'?'block':'single',...cfg(d),h(d,'source'),port]);
          assert(result.files===5&&!result.selectedNameRequested&&!stats.refused&&stats.storage>0);
          receiptRows.push([result.receipts,stats.receipts]);
        });
        if(extraRead){
          lastStage='separate block capture '+d;
          more[d]=await extraRead.before(h,d,inputs(d));
        }else run(['seal',...inputs(d),h(d,'receipt')]);
        if(beforeArrival)await beforeArrival(h,d);
        privateStep(holder('arrive',d));
      }
      // A genuine reboot is mandatory in reopened mode. An extra station
      // cannot pass it by running the same commands in another process.
      const cold=newDir('no-reboot');
      const coldArgs=op=>holder(op,'a').with(2,extraRead?'linked-reopened':'reopened').with(5,cold);
      privateStep(coldArgs('arrive'));
      privateStep(coldArgs('restart'),'',true);
      assert(!existsSync(join(cold,'check-in.json')));
      privateStep(witness('arrive',...pair('arrival')));
      for(const d of sides)privateStep(holder('restart',d));
      privateStep(witness('ready',...log('arrive'),...pair('check-in')));
    });
    // All listeners and proof helper processes have exited.
    privateStep(witness('outage',...log('ready'),h('w','stop-id')));
    privateStep(witness('challenge',...log('outage')));
    const local=sample.name==='example'?'mist\n':'nightjar\n';
    privateStep(holder('hold','a',...log('outage')),local,true);
    assert(!existsSync(h('a','station','complete')));
    privateStep(holder('hold','a',...log('challenge')),local);
    privateStep(holder('open','a',...log('challenge')),'',true);
    assert(!existsSync(h('a','station','opening.json')));
    // Simulate a damaged receipt reference at B. No spelling lookup before
    // the whole-book check and no frozen answer from just the other holder.
    const b=extraRead?more.b[0]:h('b','receipt'),saved=readFileSync(b);
    writeFileSync(b,Buffer.from('changed'));
    privateStep(holder('hold','b',...log('challenge')),local,true);
    assert(!existsSync(h('b','station','selected')));
    writeFileSync(b,saved);
    privateStep(holder('hold','b',...log('challenge')),local);
    privateStep(witness('freeze',...log('challenge'),...pair('sealed').reverse()),'',true);
    privateStep(witness('freeze',...log('challenge'),...pair('sealed')));
    // Cover a split freeze, an unavailable opening and a bad opening
    // without publishing a participant label or changing the public result.
    const crossed=d=>h(d,'outside-freeze');
    const wrong=h('w','other-freeze');
    put(wrong,Buffer.from(rnd()));
    for(const d of sides){
      put(crossed(d),readFileSync(h('w','freeze.pin')));
      for(const step of ['check-freeze','open-checked']){
        privateStep(holder(step,d,...log('freeze'),wrong),'',true);
        privateStep(holder(step,d,...log('freeze'),h('w','freeze.pin')),'',true);
      }
      privateStep(holder('check-freeze',d,...log('freeze'),crossed(d)));
      assert(!existsSync(h(d,'station','opening.json')));
    }
    const compare=(right=pair('opening')[1])=>witness('compare',...log('freeze'),pair('opening')[0],right);
    const note=i=>JSON.parse(readFileSync(h('w','comparison-000'+i+'.json')));
    privateStep(holder('open-checked','a',...log('freeze'),crossed('a')));
    privateStep(compare(),'',true);
    assert.equal(note(1).outcome,'opening-unavailable');
    assert(!existsSync(h('w','compare.json')));
    privateStep(compare(wrong),'',true);
    assert.equal(note(2).outcome,'invalid-opening');
    assert(!existsSync(h('w','compare.json')));
    privateStep(holder('open-checked','b',...log('freeze'),crossed('b')));
    const report=privateStep(compare());
    assert.equal(note(3).outcome,'matching-openings');
    privateStep(compare(),'',true);
    assert(!existsSync(h('w','comparison-0004.json')));
    assert.equal(report.privateCommitmentsMatched,2);
    assert.equal(receiptRows[0][0],receiptRows[1][0]);
    assert.equal(receiptRows[1][0],receiptRows[1][1]);
    const checked=extraRead?await extraRead.after(h,inputs,more):readView?await readView(h,inputs):{};
    return {sample:sample.name,blocks:sample.end,receipts:receiptRows[1][0],...checked,
      blockReceiptReads:receiptRows[0][1],singleReceiptReads:receiptRows[1][1],
      holderDirectories:2,separateReplays:4,sameBootRefused:true,referenceReaders:2,sourceRunningAtLookup:false,
      earlyOpeningRefused:true,damagedBackupRefused:true,swappedAnswersRefused:true,
      fullAndSelectedMatched:true,operators:1,actualReboot:false,transactionReplay:false,...report};
  }finally{temp.remove()}
}

export async function check(args){
  const [kind,go,observer,folder]=args;
  process.umask(0o077);
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated loopback required');
  assert(['example','derived'].includes(kind)&&args.length===(kind==='example'?3:4));
  const out=[];
  for(const id of kind==='example'?['example']:['first','second'])
    out.push(await exercise(kind==='example'?rawData(id):derivedData(id,folder),resolve(go),resolve(observer)));
  return out;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  check(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Last practice step was '+lastStage+'. Recheck isolation and both readers.');
    process.exitCode=2;
  });
