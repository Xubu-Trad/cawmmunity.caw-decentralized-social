// Repeat two pre-existing, already mined local profiles. The test driver
// stages data, never passes the source receipt or application to either reader.
// Aggregate comparisons take place only after the receiving side has closed.
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {existsSync,mkdtempDisposableSync,readFileSync,realpathSync,unlinkSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {file} from '../logbook/private-files.mjs';
import {collect} from '../logbook/acquire.mjs';
import {retained} from '../logbook/retain.mjs';
import {recover,bindingOf} from '../logbook/recover.mjs';
import {put,encode} from '../logbook/adopt-fixture.mjs';
import {fragments} from '../logbook/fragment-fixture.mjs';
import {fingerprint} from '../logbook/fingerprint.mjs';
import {compare} from '../logbook/compare.mjs';
import {transfer} from '../logbook/verify.mjs';
import {command} from '../logbook/window-limit.mjs';

const here=name=>fileURLToPath(new URL(name,import.meta.url));
const reference=name=>JSON.parse(readFileSync(here(name)));
const receiver=here('../logbook/fragments.mjs');
const lock=here('../../../funded-build.json');
const temporary=()=>mkdtempDisposableSync(join(tmpdir(),'caw-salvage-'));
const points=[7,13,17,19,20,25,97,98,99,169,170];
const run=(binary,args,cwd,status=0)=>{
  const r=spawnSync(binary,args,{cwd,env:{},timeout:180000,maxBuffer:8*1024*1024});
  assert(!r.error&&!r.signal&&r.status===status);
  if(status)assert(!r.stdout.length&&/^INCOMPLETE/.test(r.stderr)&&!/0x|caw-salvage|Traceback/.test(r.stderr));
  return r.stdout;
};

function processForReplay(folder,isolated){
  const exe=process.env.CAW_EELS_PYTHON,src=process.env.CAW_EELS_SOURCE;
  const entry=here('receipt_gap.py');
  const boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")';
  const python=['-I','-B','-c',boot,src,entry];
  if(!isolated)return [exe,python];
  // Use the already reviewed virtual environment and its separate standalone
  // interpreter, without mounting the operator's project, reference or home.
  const runtime=dirname(dirname(realpathSync(exe))),venv=dirname(dirname(exe));
  const folders=[runtime,venv,src];
  for(const f of folders){
    assert(resolve(f)===f&&f.split('/').length>3&&realpathSync(f)===f);
    assert(!folder.startsWith(f+'/')&&!entry.startsWith(f+'/'));
  }
  assert(venv!==runtime&&dirname(exe)===join(venv,'bin'));
  const allow=[runtime,join(venv,'lib'),join(venv,'pyvenv.cfg'),src,lock,folder,...['ordinary.py','independent.py','receipt_projection.py','receipt_gap.py'].map(here)];
  const args=['--unshare-user','--unshare-net','--unshare-pid','--unshare-ipc','--unshare-uts',
    '--die-with-parent','--new-session','--cap-drop','ALL','--clearenv',
    '--ro-bind','/usr/lib/x86_64-linux-gnu','/lib/x86_64-linux-gnu',
    '--ro-bind','/usr/lib64','/lib64','--proc','/proc','--dev','/dev',
    ...allow.flatMap(p=>['--ro-bind',p,p]),'--symlink',realpathSync(exe),exe,'--remount-ro','/','--chdir',folder,exe];
  const launcher='/usr/bin/bwrap';
  const probe=[
    'import os,sys',
    'assert not os.path.exists(sys.argv[1])',
    'assert not os.path.exists(sys.argv[2])',
    'assert os.statvfs(".").f_flag & os.ST_RDONLY',
    'assert [r.split(":")[0].strip() for r in open("/proc/self/net/dev").readlines()[2:]]==["lo"]'
  ].join('\n');
  run(launcher,[...args,'-I','-B','-c',probe,receiver,here('results/first.json')],folder);
  return [launcher,[...args,...python]];
}

function trial(name,original,range){
  const before=reference('./results/'+name+'.json');
  const roles=JSON.parse(file(join(original,name,'roles')));
  const pins={end:170,tip:before.terminalHash,roles,binding:bindingOf(roles)};
  const files=['blocks','receipts','proofs'].map(n=>file(join(original,name,n+'.ndjson')));
  const staged=fragments({files,options:pins});
  // Only the test driver reads the private block-range file. The replay
  // receives unlabelled raw bytes through 20, never receipt or sender labels.
  const packet=JSON.parse(file(range));
  assert.equal(packet.schema,'community.caw/local/block-range/1');
  assert.equal(packet.blocks.length,170);
  assert.equal(packet.blocks.at(-1).header.hash,pins.tip);
  const groups=packet.blocks.slice(0,20).map(row=>row.entries.map(x=>x.raw));
  assert(groups.every(t=>t.length===1));
  const transferReceipt=staged.receipts.filter(x=>Number(x.blockNumber)===20);
  assert.equal(transferReceipt.length,1);
  return {name,before,pins,groups,staged,transferReceipt:transferReceipt[0]};
}

async function exercise(t,other,state,isolated){
  const {name,before,pins,staged,groups,transferReceipt}=t;
  const local=temporary(),replay=temporary();
  try{
    const dest=join(local.path,'joined'),roles=join(local.path,'roles');
    const stored=join(dest,'history');
    const one=(mode,s,...paths)=>run(...command(local.path,
      [receiver,mode,dest,'170',pins.tip,pins.binding,roles,...paths],isolated),local.path,s);
    const give=(bytes,status)=>{
      const path=join(local.path,'partial');
      put(path,bytes);
      try{return one('--join',status,path)}finally{unlinkSync(path)}
    };
    put(roles,encode([pins.roles]));
    for(const part of staged.sets)give(encode(part.filter(r=>r!==transferReceipt).reverse()),2);
    assert(!existsSync(stored));
    const plan=one('--plan',0);
    assert.deepEqual(JSON.parse(plan),{block:20,positions:[0],tailUnknown:true});
    const prepared=one('--headers',0);
    const folder=replay.path;
    const h=join(folder,'headers'),gaps=join(folder,'needed');
    put(h,prepared);put(gaps,plan);
    const [exe,start]=processForReplay(folder,isolated);
    const call=(mode,code,...parts)=>run(exe,[...start,mode,lock,'170',pins.tip,gaps,h,...parts],folder,code);
    const supply=(k,records)=>{
      const f=join(folder,k);put(f,encode(records));return f;
    };
    // No record is tagged with its block number. JSON-RPC ids deliberately
    // do not describe position. Supply valid groups in reverse order.
    const parts=[0,1].map(side=>supply('piece-'+side,groups.slice(0,19)
      .filter((_,n)=>n%2===side).map(([raw])=>({id:100,jsonrpc:'2.0',result:raw})).reverse()));
    const wanted=call('--plan',0,...parts);
    assert.deepEqual(JSON.parse(wanted),{block:20,hash:staged.headers[19].hash});
    call('--repair',2,...parts);
    const wrong=supply('wrong',[other.groups[19]]);
    call('--repair',2,...parts,wrong);
    unlinkSync(wrong);
    assert(wanted.equals(call('--plan',0,...parts.reverse())));
    const changed=JSON.parse(JSON.stringify(staged.headers.at(-2)));
    const saved=readFileSync(h);
    const changedEnd=JSON.parse(saved.toString().trim().split('\n').at(-1));
    changedEnd.parentHash=changed.parentHash;
    const damaged=saved.toString().trim().split('\n');damaged[169]=JSON.stringify(changedEnd);
    unlinkSync(h);put(h,Buffer.from(damaged.join('\n')+'\n'));
    call('--plan',2,...parts);
    unlinkSync(h);put(h,saved);
    const repair=supply('last',[groups[19]]);
    assert.equal(call('--plan',0,repair,...parts).length,0);
    // A contradiction in the final record must invalidate a complete batch.
    const extra=supply('conflicting',[other.groups[19]]);
    call('--repair',2,repair,...parts,extra);
    unlinkSync(extra);
    const output=call('--repair',0,repair,...parts);
    replay.remove();
    assert(!existsSync(folder));
    assert.equal(output.toString().trim().split('\n').length,1);
    const recovered=JSON.parse(output);
    assert.equal(Number(recovered.blockNumber),20);
    assert.equal(Number(recovered.transactionIndex),0);
    assert(!Object.hasOwn(recovered,'transactionHash'));
    assert(!existsSync(stored)&&plan.equals(one('--plan',0)));
    const done=JSON.parse(give(output,0));
    assert(done.complete&&done.reopened&&!done.writeEnabled);
    // Only now compare with the original, with the prior two-engine views
    // and with four independent account paths and storage tables per point.
    assert.deepEqual(recovered,transferReceipt);
    const {files}=await collect([retained(stored,pins)],pins);
    const history=recover(files,{...pins,points});
    const handoff=transfer(history,19,20);
    const earlier=reference('../logbook/results/stop-'+name+'.json');
    assert.equal(fingerprint(history),earlier.completeViewsSHA256);
    const ref=JSON.parse(file(join(state,'reference-'+name+'.json')));
    const frame=n=>file(join(state,name+'-'+n+'.json'));
    const view=compare(history,ref,before,frame(97),frame(170));
    assert(view.allControlViewsCompared&&view.accountStorage.length===2);
    return {trial:name,blocks:history.end,receipts:history.receipts,reverted:view.failed,
      prefixBlocks:20,laterBodiesSupplied:0,receivedRawTransactions:groups.length,
      suppliedReceiptsToReplay:0,requestedOnlyMissingBody:true,
      missingBodyRefused:true,wrongHistoryRefused:true,wrongSuffixRefused:true,
      conflictingLastResponseRefused:true,repairedReceipts:1,exactReceiptMatched:true,
      handoff,completeViewMatches:view.points.length,storagePoints:view.accountStorage.map(x=>x.storagePoint),
      originalViewDigestMatched:true};
  }finally{local.remove();replay.remove()}
}

try{
  const options=process.argv.slice(2);
  const isolated=options[0]==='--isolated';
  if(isolated)options.shift();
  assert(options.length===4);
  const [original,packetA,packetB,state]=options.map(p=>resolve(p));
  const a=trial('first',original,packetA),b=trial('second',original,packetB);
  assert.notEqual(a.pins.tip,b.pins.tip);
  const runs=[await exercise(a,b,state,isolated),await exercise(b,a,state,isolated)];
  console.log(JSON.stringify({scope:'LOCAL_MISSING_RECEIPT_FROM_PREFIX',isolated,
    operatorCount:1,independentCustody:false,authenticatedTipProvenance:false,
    fullBodyReplayThisRun:false,fullWorldState:false,publicFinality:false,
    signingPowerRecovered:false,writeEnabled:false,publicReleaseReady:false,runs},null,2));
}catch{
  console.error('INCOMPLETE. Check the local reference records, EELS environment and matching retained trial files.');
  process.exitCode=2;
}
