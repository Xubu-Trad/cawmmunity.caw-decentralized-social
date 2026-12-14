// Local rehearsal only. The signed operations and receipts are retained as
// test inputs. No block execution, public deployment or finality is inferred.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collect,recheck} from '../portable/reads.mjs';
import {accountSummary} from '../portable/archive.mjs';
import {withSource} from './source.mjs';
import {localWorld} from './local-world.mjs';

const data=process.env.CAW_RECOVERY_DATA;
const local={skip:data?false:'Set CAW_RECOVERY_DATA to the disposable continuity exercise output.'};
const unit=10n**18n;
const amount=n=>BigInt(n)*unit;
const cases=[
  // payer credit and stake deltas, then recipient direct and staking earnings
  ['register',0,0],['deposit',80000,0],['stake',-100,100],
  ['follow',-30000,0,24000,6000],['like',-2000,0,1600,400],['recaw',-4000,0,2000,2000],
  ['unstake',50,-50],['withdraw',-5000,0],['publish',-5000,0],['move',0,0]
];

function workspace(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-local-witness-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

function writeWorld(path,world){
  mkdirSync(path,{mode:0o700});
  writeFileSync(join(path,'fixture.json'),JSON.stringify(world),{mode:0o600,flag:'wx'});
}

async function rebuild(path,context){
  return withSource(path,'fixture',async rpc=>{
    const methods=new Set();
    const packet=await collect(context,[async(method,params)=>{
      methods.add(method);
      const request=JSON.stringify(params);
      assert.equal(request.includes(context.digest),false);
      assert.equal(request.includes(context.raw),false);
      return rpc(method,params);
    }]);
    assert.deepEqual(methods,new Set(['eth_getCode','eth_getProof','eth_call']));
    return packet;
  });
}

test('ten local signed actions recover from replacement trie nodes and code without saved getter answers',local,async t=>{
  const dir=workspace(t);
  const {outputs}=JSON.parse(readFileSync(join(data,'controls.json')));
  const staged=join(dir,'original');
  mkdirSync(staged);
  const inputs=new Map();
  for(const [op] of cases){
    const {context,world}=await localWorld(op);
    const contents=JSON.stringify(world);
    for(const excluded of ['eth_call','eth_getProof',context.raw,context.digest])
      assert.equal(contents.includes(excluded),false);
    writeWorld(join(staged,op),world);
    mkdirSync(join(dir,op));
    copyFileSync(join(staged,op,'fixture.json'),join(dir,op,'fixture.json'));
    inputs.set(op,context);
  }
  // Remove only our temporary staging copy. The original capture directory
  // remains untouched, and is unavailable to the fixture driver via its env.
  rmSync(staged,{recursive:true});
  delete process.env.CAW_RECOVERY_DATA;
  t.after(()=>{process.env.CAW_RECOVERY_DATA=data;});
  await assert.rejects(rebuild(join(staged,'move'),inputs.get('move')));
  let rows=0;
  for(const [op,credit,stake,direct,rewards] of cases){
    const context=inputs.get(op);
    const packet=await rebuild(join(dir,op),context);
    // Repeat verification after the Geth proof process has exited.
    const checked=await recheck(context,JSON.parse(packet.body));
    assert.deepEqual(checked,packet.result);
    assert.equal(checked.signingEnabled,false);
    assert.equal(checked.op,op);
    assert.equal(checked.txHash,outputs[op]);
    const [payer,recipient]=checked.reports;
    assert.equal(payer.name,'nightjar');
    assert.equal(payer.transactionIndex,op==='publish'?1:0);
    assert.deepEqual(payer.change,{credit:amount(credit),stake:amount(stake),direct:0n,rewards:0n});
    if(direct){
      assert.equal(recipient.name,'evergreen');
      assert.deepEqual(recipient.change,{credit:amount(direct+rewards),stake:0n,
        direct:amount(direct),rewards:amount(rewards)});
    }else assert.equal(recipient,undefined);
    if(op==='move'){
      assert.equal(payer.before.owner,checked.wallet);
      assert.notEqual(payer.after.owner,payer.before.owner);
      assert.equal(payer.after.epoch,2n);
      assert.equal(payer.before.epoch,1n);
      const {after,totalChange}=accountSummary(checked).accounts[0];
      assert.equal(after.availableIncludingPending,'38950.0');
      assert.equal(after.staked,'50.0');
      assert.equal(after.lifetimeStaking,'5000.0');
      assert.equal(after.total,'39000.0');
      assert.equal(totalChange,'0.0');
    }
    rows+=packet.count;
  }
  t.diagnostic('Local synthetic states, ten actions, '+rows+' ordered proof, code and getter rows verified twice.');
});

test('missing world data, unrelated intent and wrong state cannot satisfy a local transfer',local,async t=>{
  const dir=workspace(t);
  const {context,world}=await localWorld('move');
  const good=join(dir,'complete');
  writeWorld(good,world);
  await assert.rejects(rebuild(good,{...context,digest:'0x'+'00'.repeat(32)}));
  await assert.rejects(rebuild(good,{...context,execution:{
    ...context.execution,StateRoot:context.execution.ParentState
  }}));
  for(const field of ['state','codes']){
    const path=join(dir,field);
    writeWorld(path,{...world,[field]:[]});
    await assert.rejects(rebuild(path,context));
  }
  // An explicit execution hash must enter the public branch, never fixture mode.
  await assert.rejects(withSource(good,context.execution.Hash,rpc=>collect(context,[rpc])));
});
