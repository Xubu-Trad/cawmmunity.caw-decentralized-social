// Offline input and join controls. These checks use the published result
// solely as a fixture. receiver.mjs never loads precomputed status files.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {copyFileSync,existsSync,mkdirSync,mkdtempDisposableSync,readFileSync,symlinkSync,writeFileSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {bind,preflight,run} from './receiver.mjs';
import {prepare,envelope} from './browser-kit.mjs';

const origin=process.argv[2];
assert(origin,'node receiver-controls.mjs EXTRACTED_INPUTS');
const src=resolve(origin);
const pinned='f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc';
const known=JSON.parse(readFileSync(new URL('./reference-pilot/offline-verified.json',import.meta.url)));
const evidence=prepare(src);
const rows=['point7/checkpoint/witness.json','body/block.json','receipts/receipts.json'];
const altered=(base,apply)=>{const d=structuredClone(base);apply(d);return d;};
test('pin is mandatory and the preparation report keeps every action off',()=>{
  for(const v of [null,'',pinned.toUpperCase(),'0'.repeat(64)])assert.throws(()=>preflight(v),/digest/);
  const report=preflight(pinned);
  assert.deepEqual([report.stage,report.sourceFiles,report.fundedInputs,report.candidateInputs],
    ['PREPARATION',133,121,148]);
  assert.equal(report.blockers.length,5);
  assert.equal(report.outstanding.length,7);
  for(const key of ['deploymentEnabled','signingEnabled','walletEnabled','broadcastEnabled'])
    assert.equal(report[key],false);
});
test('proof placement, number, parent, selected state and claims must agree',()=>{
  assert.equal(bind(known,evidence).block,12373674);
  for(const change of [
    a=>a.snapshots.reverse(),a=>a.snapshots.pop(),a=>a.snapshots[1].stateRoot=a.snapshots[0].stateRoot,
    a=>a.receiptRoot=a.snapshots[0].hash,a=>a.receipts--,a=>a.network=1,a=>a.slot++,a=>a.scope='FRESH',
    a=>a.executionReplayed=true,a=>a.fundedUsernameRecovered=true,a=>a.currentBalanceProven=true,
    a=>a.initialTrustEstablished=true,a=>a.independentCustody=true,a=>a.deploymentApproved=true,
    a=>a.signingEnabled=true,a=>a.publicTransactions=true,a=>a.spendingApprovedWei='1'
  ])assert.throws(()=>bind(altered(known,change),evidence),/disagreement|unsupported/);
  for(const change of [
    b=>b.txs.pop(),b=>b.rows.pop(),b=>b.block.parentHash=b.block.hash,
    b=>b.block.stateRoot=b.parent.stateRoot,b=>b.proof.execution.hash=b.parent.hash,
    b=>b.proof.update.data.finalized_header.beacon.slot='11833568',
    b=>b.proof.update.data.finalized_header.execution_block_hash=b.parent.hash
  ])assert.throws(()=>bind(known,altered(evidence,change)),/disagreement/);
});
test('only the reviewed sample formats can be repacked',()=>{
  const types=JSON.parse(readFileSync(join(src,rows[1]))).transactions;
  assert.deepEqual([...new Set(types.map(t=>t.type))].sort(),['0x0','0x1','0x2','0x3']);
  for(const i of [0,6,38,55]){
    const tx=types[i];
    assert.equal(envelope(tx),evidence.txs[i]);
    assert.throws(()=>envelope({...tx,chainId:'0x1'}));
    assert.throws(()=>envelope({...tx,type:'0x4'}));
    if(i!==6)assert.throws(()=>envelope({...tx,yParity:tx.v==='0x0'?'0x1':'0x0'}));
  }
});
test('changed bytes, missing files and symlinked packet members fail before import',()=>{
  for(const target of rows)for(const kind of ['extra','empty','absent','symlink']){
    const t=mkdtempDisposableSync(join(tmpdir(),'caw-review-input-'));
    try{
      for(const f of rows){
        const a=join(src,f),b=join(t.path,f);
        mkdirSync(dirname(b),{recursive:true,mode:0o700});
        if(f!==target)copyFileSync(a,b);
        else if(kind==='extra')writeFileSync(b,readFileSync(a,'utf8')+' ',{flag:'wx'});
        else if(kind==='empty')writeFileSync(b,'',{flag:'wx'});
        else if(kind==='symlink')symlinkSync(a,b);
      }
      assert.throws(()=>prepare(t.path),/ENOENT|ELOOP|unexpected file|mismatch/);
    }finally{t.remove();}
  }
});
test('invalid source, missing verifier pin and existing output cannot create a kit',async()=>{
  const t=mkdtempDisposableSync(join(tmpdir(),'caw-review-output-'));
  try{
    const dest=join(t.path,'no-output');
    const args=[pinned,t.path,src,join(t.path,'work'),'0x'+'00'.repeat(32),'0'.repeat(64),dest];
    await assert.rejects(run(args),/outside starting/);
    await assert.rejects(run([...args.slice(0,5),'',dest]),/separate/);
    await assert.rejects(run([...args.slice(0,6),src]),/separate/);
    await assert.rejects(run([...args.slice(0,6),t.path]),/separate/);
    assert(!existsSync(dest));
  }finally{t.remove();}
});
