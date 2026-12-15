import test from 'node:test';
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {authenticate,agree,roots,policy} from './checkpoint.mjs';
import {sha} from '../diverse/engines.mjs';

const live=fileURLToPath(new URL('./live/',import.meta.url));
const parse=n=>JSON.parse(readFileSync(join(live,n)));
const chosen=parse('policy.json'),obs=parse('checkpoint.json');
const {rows,at}=obs;
const bad='0x'+'ff'.repeat(32);
const pin='ad9931ca40e83efc9f1b3c3e6957c6c1ed13a9255cedc66937ebb0308dec9324';
const periods=process.env.CAW_ONBOARD_INPUTS && join(process.env.CAW_ONBOARD_INPUTS,'history');

test('recent and older sources are distinct and the hour limit applies only to the recent one',()=>{
  const start=1655733600+12*chosen.slot;
  policy(chosen,at);
  assert.throws(()=>policy(chosen,start));
  assert.throws(()=>policy(chosen,start+3601));
  for(const change of [
    p=>p.slot++,p=>p.root=p.prior.root,p=>p.slot=p.prior.slot,
    p=>p.archive=p.source,p=>p.prior.source=p.execution,p=>p.beacon=p.authorities[0].origin,
    p=>p.authorities[0].spki=p.authorities[1].spki,p=>p.authorities[0].origin='http://example.net',
    p=>p.authorities.pop()
  ]){
    const p=structuredClone(chosen);
    change(p);
    assert.throws(()=>policy(p,at));
  }
});

test('three rehashed finalized headers must agree without majority fallback',()=>{
  const header=agree(chosen,rows,at);
  assert.equal(header.hash,parse('bridge/finality.json').execution.hash);
  for(const change of [
    x=>x.pop(),x=>x.reverse(),x=>x[1].chain='0x1',x=>x[2].header.stateRoot=bad,
    x=>x[1].header.hash=bad,x=>x[0].header.slotNumber='0x1'
  ]){
    const copy=structuredClone(rows);
    change(copy);
    assert.throws(()=>agree(chosen,copy,at));
  }
});

test('binding the two independent beacon roots requires all four storage paths',async()=>{
  const header=rows[0].header;
  await roots(chosen,header,()=>obs.proof);
  for(const k of ['recent','prior']){
    const copy=structuredClone(chosen);
    (k==='recent'?copy:copy.prior).root=bad;
    await assert.rejects(roots(copy,header,()=>obs.proof));
  }
  for(let i=0;i<4;i++){
    const copy=structuredClone(obs.proof);
    copy.storageProof[i].proof.pop();
    await assert.rejects(roots(chosen,header,()=>copy));
  }
});

test('an observation cannot be repinned from its local directory',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-history-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  cpSync(live,dir,{recursive:true});
  const policyFile=join(dir,'policy.json');
  const auth=()=>authenticate({dir,policyFile,pin,periods});
  assert.equal(sha(readFileSync(join(dir,'checkpoint.json'))),pin);
  await assert.rejects(authenticate({dir,policyFile,pin:'0'.repeat(64),periods}));
  writeFileSync(policyFile,JSON.stringify({...chosen,root:bad}));
  await assert.rejects(auth());
  writeFileSync(policyFile,readFileSync(join(live,'policy.json')));
  for(const path of ['link.json','receipt.json','bridge/finality.json','bridge/link.json']){
    writeFileSync(join(dir,path),'{}');
    await assert.rejects(auth(),/Incomplete Sepolia checkpoint/);
    writeFileSync(join(dir,path),readFileSync(join(live,path)));
  }
});

test('reopen without transport and match both signed committee paths',{skip:!periods},async()=>{
  const {report}=await authenticate({dir:live,policyFile:join(live,'policy.json'),pin,periods});
  assert.equal(report.checkpoint,chosen.slot);
  assert.equal(report.descendant.confirmedAncestor,chosen.root);
  assert.equal(report.descendant.hash,rows[0].header.hash);
  assert.ok(report.descendant.participants>=342);
  assert.equal(report.committeeRotations,337);
  assert.equal(report.freshTrustFromHistoricalData,false);
  assert.equal(report.signingEnabled,false);
});
