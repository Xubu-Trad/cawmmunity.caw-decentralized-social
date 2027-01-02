// Reopen this one public example only. Recompute the cryptographic result
// before comparing it with the published report. No current mode or network.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {checkStart} from '../direct-finality.mjs';
import {recoverPrior} from '../boundary-restore.mjs';
import {bootstrapPin} from '../common-reader.mjs';
import {readPoint} from '../outside-return.mjs';
import {hash,encode} from '../collect.mjs';
import {decode} from '../../../independent/anchor.mjs';

const pins=Object.freeze({
  "timely-plan": "b8a45fd6940dea4f4ea05622e19420ace36c0a98c307b57651915d982f4dc9d0",
  "observation": "568ddb7f8bb85ddd6e128fbe97471638bf31cb07b46fd7d7cc6edf06210116e0",
  "selection": "27c3cd3e6cc80b5e2c3a93ab49a885abe23b8e87d227bef12be4eb32080b32b7",
  "boundary-publicnode": "69fa3be841abc8d4cc77f31c2b8fa571fbe69a2915d2d25fed82dfb21529c9b6",
  "boundary-lodestar": "d648d8310beb121bb4787ab0bf3a68977971692739b7d8bfee7adb9607c38a6f",
  "reference": "5e07a7e08de75b979c2f2c818e5ee7d3a7a2a4086aa3848e99a808992a2d9115",
  "publicnode-early": "4085e0c444856fc12a1721e5cbae49ff4e3904b72783c44fb992f1a25f61b16e",
  "lodestar-early": "87c3f0f573df5be123d357400f3e0df92c6102135ee4c86e17dfb8982602ed5f",
  "first-check": "2e851c5f95ea125128286fdea3fde170a4a627788d70e6d6b3424127e94480b9",
  "stopped": "28d16944824ab5549800ea2239441d039a5365364deb091a3b519c3045fd5715"
});

function input(name){
  assert(Object.hasOwn(pins,name));
  const local=name==='selection'?'../direct-example/selection':name;
  const bytes=readPoint(new URL(local+'.json',import.meta.url));
  assert.equal(hash(bytes),pins[name]);
  return bytes;
}
const json=name=>decode(input(name));
const noNetwork=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));

// A date in a local file is a claim. It cannot supply independent time.
// The original measurement must be consistent with the replayed result.
function compareSaved(actual,saved,from,to){
  assert(saved.scope==='TIMELY_RELATIVE_CHECK_ONLY'&&actual.scope==='HISTORICAL_ONLY');
  assert(Number.isSafeInteger(saved.checkedAt)&&saved.checkedAt>=from&&saved.checkedAt<=to);
  assert(saved.checkedAt<actual.expiresExclusive);
  assert.deepEqual({...saved,checkedAt:null,scope:'HISTORICAL_ONLY'},actual);
}

function start(){
  noNetwork();
  const plan=json('timely-plan'),s=json('selection'),step=json('observation');
  assert.equal(s.chain,11155111);
  assert.equal(plan.olderReceipt,pins.selection);
  assert.equal(plan.slot,11918368);
  assert.equal(plan.returnSlot,plan.slot+64);
  assert.equal(step.returnSlot,plan.returnSlot);
  const held=encode({schema:'caw/sepolia/retained-boundary/1',chain:s.chain,heldAt:s.heldAt,prior:s.prior});
  const left=input('boundary-publicnode'),right=input('boundary-lodestar');
  assert.deepEqual(plan.missingBootstrapPackets,[hash(left),hash(right)]);
  assert(Math.max(decode(left).end,decode(right).end)<plan.preparation);
  const {mark}=step,older=decode(recoverPrior(held,left,right,mark));
  const reference=json('reference'),first=json('publicnode-early'),second=json('lodestar-early');
  assert.equal(step.referencePin,pins.reference);
  assert.deepEqual(step.early,[pins['publicnode-early'],pins['lodestar-early']]);
  assert(plan.preparation<reference.began&&Math.max(first.end,second.end)<=step.saved&&step.saved<=mark);
  const recent=bootstrapPin(reference.bootstrap);
  assert.equal(recent.slot,plan.slot);
  const policy={method:'public-example',prior:s.prior,heldAt:s.heldAt,error:plan.clockError,recent,referencePin:step.referencePin};
  const context={mode:'historical',policy,reference,older,mark};
  const earlier=checkStart({...context,first,second});
  const limit=earlier.expiresExclusive;
  assert.equal(limit,Date.parse(plan.exclusiveCutoff)/1000);
  const receipt=json('first-check');
  compareSaved(earlier,receipt.earlier,mark,receipt.checkedAt);
  assert(receipt.checkedAt<limit&&receipt.headroom===limit-receipt.checkedAt);
  assert(receipt.later===null&&!receipt.releaseEnabled&&!receipt.olderFileRequired);
  assert.deepEqual(receipt.prior,s.prior);
  const {'first-check':report,stopped,...seen}=pins;
  assert.deepEqual(receipt.inputDigests,seen);
  assert(receipt.gethRowsPerPath===0&&receipt.externalConfirmations===0);
  assert(receipt.scope===receipt.earlier.scope&&Number.isSafeInteger(receipt.checkedAt));
  assert(receipt.initialTrustEstablished===false);
  noNetwork();
  return {context,earlier,plan};
}

export function reproduceFirst(){
  const {context,earlier,plan}=start();
  return {scope:'HISTORICAL_ONLY',checkedAt:null,originalBootstrapRequired:false,
    prior:context.policy.prior,rotations:earlier.changes.length,first:earlier.end,
    unconfirmedLaterSlot:plan.returnSlot,historyCheckCompleted:false,
    externalConfirmations:0,initialTrustEstablished:false,
    independentCustody:false,timestampAuthenticated:false,releaseEnabled:false};
}

// The only remaining record of the failed request is a local account of
// the stop. Never infer its exact cause, retry it or accept a replacement.
export function readStop(){
  noNetwork();
  const report=json('stopped'),plan=json('timely-plan');
  assert.equal(report.scope,'INCOMPLETE');
  assert.equal(report.selectedSlot,plan.slot);
  assert.equal(report.returnSlot,plan.returnSlot);
  assert.equal(report.savedLaterPackets,0);
  assert.equal(report.exactCause,null);
  assert(!report.historyCheckCompleted&&!report.releaseEnabled);
  return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const mode=process.argv[2];
    assert(process.argv.length===3&&(mode==='first'||mode==='result'));
    if(mode==='first')console.log(JSON.stringify(reproduceFirst()));
    else{
      readStop();
      console.error('INCOMPLETE. No later packets saved. Original timing reason unknown.');
      process.exitCode=2;
    }
  }catch{
    console.error('INCOMPLETE. No historical comparison.');
    process.exitCode=2;
  }
}
