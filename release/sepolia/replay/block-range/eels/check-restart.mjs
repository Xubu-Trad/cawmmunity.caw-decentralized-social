// Exercise a hard interruption of our own temporary, read-only worker.
// The producer never opens receipt, storage or name files. All resulting
// evidence is aggregate. Do not run this with any public service.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,mkdtempDisposableSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {file} from '../logbook/private-files.mjs';
import {bindingOf} from '../logbook/recover.mjs';
import {put,encode} from '../logbook/adopt-fixture.mjs';
import {limited} from './offline-job.mjs';

const program=fileURLToPath(new URL('offline-job.mjs',import.meta.url));
const digest=value=>createHash('sha256').update(value).digest('hex');
const env=Object.fromEntries(['CAW_EELS_PYTHON','CAW_EELS_SOURCE'].map(k=>[k,process.env[k]]));
function test(label,held,blocks,expected){
  const temp=mkdtempDisposableSync(join(tmpdir(),'restart-check-'));
  try{
    const root=temp.path,incoming=join(root,'incoming');
    mkdirSync(incoming,{mode:0o700});
    const source=k=>file(join(held,label,k));
    const roles=JSON.parse(source('roles'));
    const paths=source('proofs.ndjson');
    const packet=JSON.parse(file(blocks));
    const hash=JSON.parse(readFileSync(new URL('results/'+label+'.json',import.meta.url))).terminalHash;
    assert.equal(packet.blocks.length,170);
    assert.equal(packet.blocks.at(-1).header.hash,hash);
    const argv=['--trial-summary',root,'170','170',hash,bindingOf(roles)];
    const groups=packet.blocks.map(b=>b.entries.map(x=>x.raw)).filter(a=>a.length>0);
    put(join(incoming,'headers.ndjson'),source('blocks.ndjson'));
    put(join(incoming,'accounts.ndjson'),paths);
    for(const i of [0,1]){
      put(join(incoming,'part-'+i+'.ndjson'),encode(groups.filter((_,k)=>k%2===i).reverse()));
    }
    const inventory=()=>readdirSync(incoming).sort().map(f=>[f,digest(file(join(incoming,f)))]);
    const before=inventory();
    const plan=()=>{
      const call=spawnSync(process.execPath,[program,'--plan',...argv.slice(1)],
        {cwd:root,env,timeout:30000,maxBuffer:65536});
      assert(!call.error&&!call.signal&&call.status===0);
      const m=JSON.parse(call.stdout);
      assert(m.outerReaderIsolated===true&&m.executionChecked===false);
      assert.deepEqual(m.missing,[]);
      return m;
    };
    const ready=plan();
    // Only the newly created child in an ephemeral PID namespace is
    // interrupted. Do not give an incomplete result a success status.
    const child=spawnSync(...limited(argv),{cwd:root,env:{},timeout:4500,killSignal:'SIGKILL',maxBuffer:65536});
    assert.equal(child.error?.code,'ETIMEDOUT');
    assert.equal(child.signal,'SIGKILL');
    assert.equal(child.stdout.length,0);
    assert.deepEqual(readdirSync(root),['incoming']);
    assert.deepEqual(inventory(),before);
    assert.deepEqual(plan(),ready);
    const repeat=spawnSync(process.execPath,[program,...argv],{cwd:root,env,timeout:240000,maxBuffer:65536});
    assert(!repeat.error&&!repeat.signal&&repeat.status===0&&!repeat.stderr.length);
    assert.deepEqual(inventory(),before);
    assert.deepEqual(readdirSync(root),['incoming']);
    const {outerReaderIsolated,...summary}=JSON.parse(repeat.stdout);
    assert(outerReaderIsolated&&summary.replayIsolated&&!Object.hasOwn(summary,'localSelection'));
    const record=expected.histories.find(t=>t.fixture===label).checks.find(v=>v.point===170);
    const {transferGapDetected,foreignTransferRefused,restarted,privateSelectionMatched,
      originalAttributionPreserved,holderStillTransferRecipient,summaryContainsNoAddressOrPost,...body}=record;
    assert.deepEqual(summary,body);
    return {fixture:label,completePlanBefore:true,forcedTimeout:true,partialOutputBytes:child.stdout.length,
      interruptedBlockUnknown:true,changedFiles:0,planMatchedOnRestart:true,
      startedFromBeginning:true,successfulReceiptCount:summary.receipts-summary.reverted,
      revertedReceiptCount:summary.reverted,matchedSlots:summary.matchedStoragePaths,
      noNameInRequest:true,noSelectionReturned:true,matchedEarlierPrivateRun:true};
  }finally{temp.remove()}
}

function main(argv){
  assert.equal(argv.length,4);
  const [held,first,second,baseline]=argv.map(f=>resolve(f));
  const expected=JSON.parse(file(baseline));
  assert(expected.scope==='LOCAL_RECONSTRUCTION_CHECK'&&expected.isolated&&expected.operatorCount===1);
  const results=[test('first',held,first,expected),test('second',held,second,expected)];
  return {scope:'LOCAL_READ_ONLY_RESTART',isolated:true,operatorCount:1,independentCustody:false,
    tipAuthenticationEstablished:false,publicFinality:false,networkRequired:false,
    signingEnabled:false,writeEnabled:false,publicReleaseReady:false,results};
}
try{console.log(JSON.stringify(main(process.argv.slice(2)),null,2))}
catch{
  console.error('INCOMPLETE. Check the interruption, read-only worker and two local histories.');
  process.exitCode=2;
}
