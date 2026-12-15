// Only for disposable CAW_RECOVERY_DATA. Never import this module from the
// historical verifier. These partial roots cannot identify a public account.
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {localWorld} from '../onboard/local-world.mjs';
import {withSource} from '../onboard/source.mjs';
import {collect,recheck} from '../portable/reads.mjs';
import {accountSummary} from '../portable/archive.mjs';
import {compare,readEels} from './reads.mjs';

const actions=['register','deposit','stake','follow','like','recaw','unstake','withdraw','publish','move'];
export async function fixture(op,engine,control){
  assert.ok(actions.includes(op));
  const work=mkdtempSync(join(tmpdir(),'caw-partial-'));
  try{
    const {context,world}=await localWorld(op);
    writeFileSync(join(work,'fixture.json'),JSON.stringify(world),{flag:'wx',mode:0o600});
    const packet=await withSource(work,'fixture',rpc=>collect(context,[rpc]));
    const rows=JSON.parse(packet.body);
    const verified=await recheck(context,rows);
    assert.deepEqual(packet.result,verified);
    assert.equal(verified.op,op);
    assert.equal(verified.signingEnabled,false);
    const anchors=[world.before,world.after].map(a=>[a.hash,a.stateRoot]);
    const reply=readEels({...engine,work,rows,anchors,local:world});
    const counts=compare(rows,anchors,reply);
    assert.ok(counts.getters>0 && counts.code>0 && counts.slots>0);
    const summary=accountSummary(verified);
    const payer=verified.reports[0];
    assert.equal(payer.transactionIndex,op==='publish'?1:0);
    if(op==='move'){
      assert.equal(payer.before.owner,verified.wallet);
      assert.notEqual(payer.before.owner,payer.after.owner);
      assert.equal(payer.after.epoch,payer.before.epoch+1n);
      const {after,totalChange}=summary.accounts[0];
      assert.equal(after.availableIncludingPending,'38950.0');
      assert.equal(after.staked,'50.0');
      assert.equal(after.lifetimeStaking,'5000.0');
      assert.equal(after.total,'39000.0');
      assert.equal(totalChange,'0.0');
    }
    if(control)await control({rows,anchors,reply,world,work});
    return {op,tx:verified.txHash,index:payer.transactionIndex,counts,accounts:summary.accounts};
  }finally{rmSync(work,{recursive:true,force:true});}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const {CAW_RECOVERY_DATA,CAW_EELS_SOURCE:source,CAW_EELS_PYTHON:python}=process.env;
  assert.ok(CAW_RECOVERY_DATA && source && python && process.argv.length===2);
  const cases=[];
  for(const action of actions)cases.push(await fixture(action,{source,python}));
  console.log(JSON.stringify({scope:'LOCAL_PARTIAL_TRIES',publicDeployment:false,anvilStateRootsVerified:false,
    signingEnabled:false,cases,result:'PASS_WITHIN_SCOPE'},null,2));
}
