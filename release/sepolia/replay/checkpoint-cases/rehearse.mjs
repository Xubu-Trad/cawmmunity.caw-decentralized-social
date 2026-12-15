// Same frozen selectors and contract-free execution as the parent public controls.
// All attempts run offline. The first archive is deliberately absent.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {fixtures,observers,signed} from './verify.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {enroll} from '../onboard/checkpoint.mjs';
import {materialize} from '../onboard/stateless.mjs';
import {restore} from '../onboard/recover.mjs';
import {recover} from '../independent/recover.mjs';

const controls=[
  [12332195,105,4,'12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73'],
  [12333044,117,3,'9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d']
];

export async function run(periods,inputs,destination){
  const evidence=await signed(periods);
  mkdirSync(destination,{mode:0o700});
  const sample=join(destination,'controls');
  execFileSync(process.execPath,[fileURLToPath(new URL('../independent/sepolia-examples.mjs',import.meta.url)),
    evidence.startingRoot,sample],{timeout:60000,stdio:['ignore','pipe','pipe']});
  const rows=[];
  for(const p of observers){
    const dir=join(destination,String(p.slot)),file=join(fixtures,p.slot+'.json');
    mkdirSync(dir,{mode:0o700});
    const receipt=join(dir,'record');
    const {execution,receiptSha256:fingerprint}=await enroll(file,p.beacon,receipt,'observe');
    assert.equal(execution,p.execution);
    const restored=[],transactions=[];
    for(const [block,count,reverts,sha] of controls){
      const output=join(dir,String(block));
      const build=await materialize(file,receipt,fingerprint,join(sample,String(block),'finality.json'),
        join(inputs,block+'.ssz'),sha,output);
      assert.equal(build.transactions,count);
      assert.equal(build.reverted,reverts);
      assert.equal(build.successful,count-reverts);
      assert.equal(build.hash,evidence.targets[block]);
      assert.ok(build.executionReplayed && build.receiptsReconstructed);
      const a=await restore({file,receipt,fingerprint,block,archives:[join(dir,'absent'),output]});
      assert.deepEqual(a.attempts,['INCOMPLETE','PASS_WITHIN_SCOPE']);
      assert.equal(a.mode,'observe');
      assert.equal(a.summary.beaconStorageVerified,true);
      assert.equal(a.summary.stateRoot,build.stateRoot);
      assert.equal(a.hash,build.hash);
      assert.equal(a.executionReplayed,true);
      restored.push({block,hash:build.hash,stateRoot:build.stateRoot,receiptsRoot:build.receiptsRoot,
        transactionsRoot:build.transactionsRoot,count,reverts,attempts:a.attempts});
    }
    for(const [index,status] of [[0,'SUCCESS'],[76,'REVERTED']]){
      const selector=decode(snapshot(join(sample,'selector-'+index+'.json'),1024));
      const a=await recover('replay',p.beacon,p.execution,file,selector,[join(dir,'absent'),join(dir,'12333044')]);
      assert.deepEqual(a.attempts.map(x=>x.result),['INCOMPLETE','PASS_WITHIN_SCOPE']);
      assert.equal(a.transactionIndex,index);
      assert.equal(a.status,status);
      assert.equal(a.executionReplayed,true);
      assert.equal(a.blockHash,restored[1].hash);
      assert.equal(a.receiptsVerified,117);
      transactions.push({index,status,hash:a.transactionHash,gasUsed:a.gasUsed});
    }
    rows.push({slot:p.slot,restored,transactions});
  }
  assert.deepEqual(rows[0].restored,rows[1].restored);
  assert.deepEqual(rows[0].transactions,rows[1].transactions);
  return {...evidence,executionReplayed:true,retainedStatelessInputs:true,
    uniqueBlocks:2,uniqueReceipts:222,uniqueReverts:7,rows};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    assert.equal(args.length,3);
    console.log(JSON.stringify(await run(...args.map(x=>resolve(x))),null,2));
  }catch{
    console.error('INCOMPLETE. Verify the committee history, two SSZ inputs, locked tools and fresh output directory.');
    process.exitCode=1;
  }
}
