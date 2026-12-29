// Only invented responses. Run in a Linux network namespace without external interfaces.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync,linkSync,lstatSync,mkdirSync,mkdtempDisposableSync,readFileSync,
  readdirSync,renameSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {bytes,digest,names,put} from './range-reader.mjs';
import {successive} from './photo-example.mjs';
import {observation,prepare} from './transfer-boundaries.mjs';
import {isolated,reopenTransfers} from './transfer-station.mjs';
import {diagnose} from './transfer-diagnose.mjs';

isolated();
const prior=[11,12,15,16],stops=prior.map(h=>successive(h)),end=successive(17);
function watch({settings,held,round,reference}){
  const [,headers,,programs]=held;
  const tip=JSON.parse(headers.toString().trim().split('\n').at(-1)).hash.slice(2);
  const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
  return {settings,tip,round,reference,headers,programs,seal};
}
const card=observation(watch(stops[0]),watch(end));
const plan=prepare({card,outside:bytes(card),original:end.seal,retained:bytes(end.seal),ordinary:end.held});
const proofs=new Map(stops.map(s=>[s.settings.end,s.held[4]]));
const receipt=plan.inventory(proofs);
const line=b=>Buffer.from(bytes(b)+'\n');
const file=h=>'slots-'+h+'.ndjson';

function sample(run){
  const temp=mkdtempDisposableSync(join(tmpdir(),'private-fern-'));
  try{
    const path=n=>join(temp.path,n);
    const dir=n=>{mkdirSync(path(n),{mode:0o700});return path(n)};
    const save=(n,b)=>{put(path(n),b);return path(n)};
    const archive=dir('five');
    names.forEach((n,i)=>put(join(archive,n),end.held[i]));
    const base=[save('watch',card),save('outside',line(card)),archive,save('first',end.seal),
      save('kept',line(end.seal))];
    const side=dir('side'),input=[...base,side];
    const held=[...input,save('record',receipt),save('prior',line(receipt))];
    const add=(heights=prior)=>heights.forEach(h=>put(join(side,file(h)),proofs.get(h)));
    run({base,side,input,held,path,add,archive});
  }finally{temp.remove()}
}
function check(args,firstIncompleteStep=null,more={},cli=false){
  let actual;
  if(cli){
    const p=spawnSync(process.execPath,['--permission','--allow-fs-read=*','transfer-diagnose.mjs',...args],
      {cwd:new URL('.',import.meta.url),encoding:'utf8',input:'mist\n',timeout:60000});
    assert.equal(p.status,firstIncompleteStep?2:0);
    assert.equal(p.stderr,'');
    actual=JSON.parse(p.stdout);
    assert.equal(p.stdout,JSON.stringify(actual)+'\n');
  }else actual=diagnose(args);
  assert.deepEqual(actual,{scope:'PRIVATE_TRANSFER_DIAGNOSTIC_ONLY',
    phase:['plan','before','held'].includes(args[0])?args[0]:null,
    matched:firstIncompleteStep===null,firstIncompleteStep,selectorRequested:false,
    receiptCreated:false,recoveryOutput:false,preOutageCustodyProved:false,builderOutageProved:false,
    independentCustody:false,independentlyAuthenticated:false,eligibleForWitness:false,
    signingEnabled:false,release:false,...more});
  assert.doesNotMatch(JSON.stringify(actual),/mist|fern|0x|[a-f0-9]{64}|[\\\/]/i);
}
function snapshot(dir){
  return readdirSync(dir,{recursive:true}).sort().map(n=>{
    const f=join(dir,n),st=lstatSync(f);
    return [n,st.mode,st.mtimeMs,st.isFile()?bytes(readFileSync(f)):null];
  });
}

test('derive the four earlier heights from five files without a side archive or name',()=>sample(
  ({base,side,input,path})=>{
    renameSync(side,path('away'));
    const before=snapshot(path('.'));
    check(['plan',...base],null,{neededLocally:prior.map(file)},true);
    check(['before',...input],'SUPPLEMENT_DIRECTORY',{},true);
    assert.deepEqual(snapshot(path('.')),before);
  }));

test('complete supplement agrees with the frozen reader and no files are written',()=>sample(
  ({input,held,add,path})=>{
    add();
    const before=snapshot(path('.'));
    check(['before',...input],null,{},true);
    check(['held',...held],null,{},true);
    assert.equal(reopenTransfers(held).result.summary.positiveFiveComponentTransfers,2);
    assert.deepEqual(snapshot(path('.')),before);
  }));

test('missing, unrequested and untrusted entries cannot reveal a supplied name',()=>sample(
  ({input,held,add,side,path})=>{
    check(['before',...input],'MISSING_PROOFS',{missingFiles:4});
    add([11,12,16]);
    check(['held',...held],'MISSING_PROOFS',{missingFiles:1},true);
    assert.throws(()=>reopenTransfers(held));
    put(join(side,'mist\n0xBAD'),Buffer.from('fern'));
    check(['held',...held],'EXTRA_FILES',{},true);
    renameSync(join(side,'mist\n0xBAD'),path('other'));
    symlinkSync(path('other'),join(side,file(15)));
    check(['before',...input],'PROOF_FILE');
    renameSync(join(side,file(15)),path('link'));
    linkSync(path('other'),join(side,file(15)));
    check(['held',...held],'PROOF_FILE');
    chmodSync(side,0o755);
    check(['before',...input],'SUPPLEMENT_DIRECTORY');
  }));

test('reformatted valid proofs pass only the earlier check, changed state passes neither',()=>sample(
  ({input,held,add,side})=>{
    add();
    const f=join(side,file(11)),proof=proofs.get(11);
    writeFileSync(f,proof.toString().replaceAll('\n','\r\n'));
    check(['before',...input]);
    check(['held',...held],'HELD_COMPARISON',{},true);
    assert.throws(()=>reopenTransfers(held));
    writeFileSync(f,proofs.get(12));
    check(['before',...input],'PROOF_VALIDATION');
    check(['held',...held],'PROOF_VALIDATION');
    assert.throws(()=>reopenTransfers(held));
    writeFileSync(f,Buffer.from('{"result":"mist"}\n'));
    check(['held',...held],'PROOF_VALIDATION',{},true);
  }));

test('missing outside or previously retained evidence stops before the relevant comparison',()=>sample(
  ({held,base,path})=>{
    check(['held',...held.slice(0,-1),path('gone')],'HELD_RECEIPT');
    writeFileSync(held[6],Buffer.from('other'));
    check(['held',...held],'HELD_RECEIPT');
    writeFileSync(base[4],line(card));
    check(['plan',...base],'ORIGINAL_RECEIPT');
    writeFileSync(base[1],line(receipt));
    check(['plan',...base],'WITNESS_CARD');
  }));

test('do not print heights for incomplete, stale or changed ordinary history',()=>sample(
  ({base,archive,path})=>{
    const f=join(archive,names[1]);
    renameSync(f,path('away'));
    check(['plan',...base],'ORDINARY_FILES');
    put(f,stops[0].held[1]);
    check(['plan',...base],'HISTORY_AND_HANDOFF',{},true);
    const other=successive(17,'b');
    names.forEach((n,i)=>writeFileSync(join(archive,n),other.held[i]));
    writeFileSync(base[3],other.seal);
    writeFileSync(base[4],line(other.seal));
    check(['plan',...base],'HISTORY_AND_HANDOFF');
    names.forEach((n,i)=>writeFileSync(join(archive,n),end.held[i]));
    writeFileSync(base[3],end.seal);
    writeFileSync(base[4],line(end.seal));
    writeFileSync(join(archive,names[2]),Buffer.from('mist'));
    check(['plan',...base],'HISTORY_AND_HANDOFF');
  }));

test('before needs no retained supplement and cannot backfill one',()=>sample(
  ({input,held,add,path})=>{
    add();
    for(const i of [6,7])renameSync(held[i],path('offsite'+i));
    const before=snapshot(path('.'));
    check(['before',...input],null,{},true);
    check(['held',...held],'HELD_RECEIPT',{},true);
    assert.deepEqual(snapshot(path('.')),before);
  }));

test('no implicit fallback, extra selection, overlapping path or echoed mode',()=>sample(
  ({base,input,held})=>{
    check(['held',...input],'OFFLINE_INPUTS');
    check(['before',...base],'OFFLINE_INPUTS');
    check(['held',...held,'mist'],'OFFLINE_INPUTS',{},true);
    check(['plan',...base.slice(0,4),base[1]],'OFFLINE_INPUTS');
    check(['__proto__',...held],'OFFLINE_INPUTS');
    check(['mist',...held],'OFFLINE_INPUTS',{},true);
  }));
