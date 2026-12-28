// Historical evidence only. The two original local station identities,
// starting policy and early receipt in withExample are fictional.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {withExample} from '../entry-crossing.example.mjs';
import {audit} from '../entry-crossing.mjs';
import {readPoint} from '../outside-return.mjs';
import {checkPrevious,files,recorded} from './prior.mjs';
import {collected,receipts} from './retained-change.mjs';

const archived=f=>JSON.parse(readPoint(new URL(f+'.json',import.meta.url)));
export async function withReturn(run){
  const saved=files();
  await checkPrevious(saved);
  const [previous,midpoint,bootstrap]=saved;
  const packets=[bootstrap,midpoint,...collected()];
  return withExample(({args,keep})=>{
    const extra=['single',String(recorded.receipt),keep(previous),recorded.pin,
      ...receipts,...packets.map(keep)];
    return run({earlier:args,extra,full:[...args,'--',...extra],keep});
  });
}

export async function compareReturn(){
  const report=await withReturn(({full})=>audit(full));
  const before=archived('retained'),observation=archived('comparison');
  const {downloads,retained}=observation;
  const [prior,next]=report.path;
  assert.equal(report.scope,'HISTORICAL_ONLY');
  assert.equal(report.originPolicy,'example');
  assert.equal(report.path.length,2);
  assert.deepEqual(prior,before.path[0]);
  assert.equal(prior.link,'pair');
  assert.equal(next.link,'single');
  assert.equal(next.prior,11887936);
  assert.equal(next.slot,11894784);
  assert.equal(report.observedTransitions,7);
  assert.equal(next.changes,prior.changes+1);
  for(const key of ['slot','root','height','hash','stateRoot']){
    assert.equal(next[key],downloads.end[key]);
    assert.equal(next[key],retained.later[key]);
  }
  assert.equal(next.closed,retained.laterEnded);
  assert.equal(next.receipt,retained.announcement);
  assert.equal(report.latestUseExclusive,observation.latestUseExclusive);
  assert.equal(report.returnReceipt,null);
  assert.equal(report.checkedAt,null);
  assert.equal(report.additionalIndependentConfirmations,0);
  for(const k of ['freshVetoChecked','sourceIndependenceEstablished','initialTrustEstablished',
    'timestampAuthenticated','independentCustody','provesContinuousBlockHistory',
    'signingEnabled','publicTransactions','releaseEnabled'])assert.equal(report[k],false);
  return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(await compareReturn(),null,2));
  }catch{
    console.error('INCOMPLETE. Recheck offline tools, earlier inputs, retained committees and both later packets.');
    process.exitCode=2;
  }
}
