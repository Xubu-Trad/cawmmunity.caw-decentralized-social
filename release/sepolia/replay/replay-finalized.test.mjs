import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync,writeFileSync,rmSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyFinality} from '../observer/finality.mjs';

const root='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const success='0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430';
const failed='0xfeddbed75e044d67f39d8bdb6e3b29152642aee2a0030db831fdbde28b4aa66b';
const load=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)));
const p=load('../observer/previous-period'), r=load('../observer/rotation');
const proof={bootstrap:p.bootstrap,transitions:[p.transition,...r.transitions],...load('./sepolia-tip')};
const hash='0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5';
test('captured consensus update pins the replay header through two changes of committee',()=>{
  const tip=verifyFinality(root,proof,proof.at);
  assert.equal(tip.executionHash,hash);
  assert.equal(tip.executionBlock,12332195);
  assert.equal(tip.rotations.length,2);
  assert.equal(tip.executionReplayed,false);
});

const cli=fileURLToPath(new URL('./replay-finalized.mjs',import.meta.url));
function run(dir,tx,anchor=root) {
  return spawnSync(process.execPath,[cli,'verify',dir,anchor,tx],{encoding:'utf8',timeout:180000});
}
function scratch(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-replay-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
for(const [name,change] of Object.entries({
  anchor:()=>hash,
  transition:data=>{data.transitions.pop()},
  receiptRoot:data=>{data.execution.receiptsRoot=hash},
  txRoot:data=>{data.execution.transactionsRoot=hash},
  future:data=>{data.at=Number.MAX_SAFE_INTEGER}
})) test('reject '+name+' before executing',t=>{
  const dir=scratch(t), data=structuredClone(proof);
  const anchor=change(data);
  writeFileSync(join(dir,'finality.json'),JSON.stringify(data));
  const result=run(dir,failed,anchor);
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Sepolia light client|Invalid observation time|[Hh]eader|[Hh]ash/);
});
const capture=process.env.CAW_CAPTURE;
test('offline receipt selection, failed status and absence',{skip:!capture},t=>{
  const dir=scratch(t);
  for(const name of ['block.json','receipts.json','witness.json','finality.json'])
    copyFileSync(join(capture,name),join(dir,name));
  for(const [tx,status] of [[success,'0x1'],[failed,'0x0']]){
    const result=run(dir,tx);
    assert.equal(result.status,0,result.stderr);
    const out=JSON.parse(result.stdout);
    assert.equal(out.historical,true);
    assert.equal(out.allReceiptsVerified,true);
    assert.equal(out.execution.Hash,hash);
    assert.equal(out.execution.Selected.transactionHash,tx);
    assert.equal(out.execution.Selected.status,status);
    assert.ok(out.execution.Sender.Before!==out.execution.Sender.After);
    assert.equal(out.execution.Sender.NonceAfter,out.execution.Sender.NonceBefore+1);
    assert.equal(out.publicCawDeploymentVerified,false);
    assert.equal(out.deploymentEnabled,false);
  }
  const absent=run(dir,hash);
  assert.equal(absent.status,1);
  assert.match(absent.stderr,/selected transaction absent/);
  assert.equal(absent.stdout,'');
});

test('same-block storage is rechecked each time, including on a failed receipt',
  {skip:!capture || !process.env.CAW_STORAGE_FIXTURE}, t=>{
    const dir=scratch(t);
    for(const name of ['block.json','receipts.json','witness.json','finality.json','storage.json'])
      copyFileSync(join(capture,name),join(dir,name));
    const check=()=>spawnSync(process.execPath,[cli,'verify',dir,root,failed,'--beacon'],
      {encoding:'utf8',timeout:180000});
    const result=check();
    assert.equal(result.status,0,result.stderr);
    const out=JSON.parse(result.stdout);
    assert.equal(out.sameBlockBeacon.hash,hash);
    assert.equal(out.execution.Selected.status,'0x0');
    assert.equal(out.sameBlockBeacon.beaconStorageVerified,true);
    assert.equal(out.publicCawDeploymentVerified,false);
    const path=join(dir,'storage.json'), tape=JSON.parse(readFileSync(path));
    tape[0].response.storageProof[0].value='0x0';
    writeFileSync(path,JSON.stringify(tape));
    const bad=check();
    assert.equal(bad.status,1);
    assert.equal(bad.stdout,'');
    assert.match(bad.stderr,/CLAIM/);
  });
