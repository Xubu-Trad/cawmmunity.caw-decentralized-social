// Reuse the standard block and proof transport on public historical data.
// There are no funds or CAW installations implied by this control.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ordinaryBlocks,ordinaryNodes} from './ordinary.mjs';
import {join} from 'node:path';
import {advance} from '../corroborate/advance.mjs';
import {verifyBundle,examples} from '../corroborate/lineage.mjs';
import {publicReader} from '../../pilot/funding.mjs';
const [mode,convert,blocksVia,proofsVia,...args]=process.argv.slice(2);
const ring='0x0000f90827f1c53a10cb7a02335b175320002935';
const sha=b=>createHash('sha256').update(b).digest('hex');

let action='parameters';
try{
  assert(mode==='--online'&&convert&&blocksVia!==proofsVia&&args.length===8);
  const read=publicReader(blocksVia);
  const state=publicReader(proofsVia);
  action='verify trusted evidence';
  const [choice,history,prior,pin,next,latest,proof,digest]=args;
  const reopened=await advance(['verify',choice,history,prior,pin,next,latest]);
  const observed=await verifyBundle([join(next,'choice.json'),history,join(next,'checkpoint'),latest,proof,digest]);
  const last=reopened.chain.at(-1);
  assert.equal(observed.checkpoint,reopened.latestFingerprint);
  assert.equal(observed.slot,last.checkpoint);
  assert.equal(observed.beacon,last.beacon);
  assert.equal(observed.route[0].hash,last.parentHash);
  const cases=[];
  for(const n of examples){
    action='full block '+n;
    const {hash,stateRoot}=observed.headers.find(b=>b.number===n);
    const {blocks,stateRoot:root,txs}=await ordinaryBlocks(convert,read,n,n,hash);
    assert.equal(root,stateRoot);
    action='account proof '+n;
    const nodes=await ordinaryNodes(convert,state,n,stateRoot,[ring]);
    cases.push({height:n,hash,stateRoot,transactions:txs,
      blocksSha256:sha(blocks),nodesSha256:sha(nodes)});
  }
  console.log(JSON.stringify({scope:'SEPOLIA_TRANSPORT_ONLY',checkpoint:observed.checkpoint,
    slot:observed.slot,headerEvidence:observed.packetSha256,blocksVia,proofsVia,account:ring,
    applicationCalls:0,receiptRequests:0,storagePositions:0,
    fundedDeployment:false,worldStateProved:false,independentCustodyProved:false,cases},null,2));
}catch(e){
  const why=e.status?'rejected archive input':String(e.message).split('\n')[0].slice(0,120);
  console.error('INCOMPLETE. '+action+' / '+why);
  process.exitCode=1;
}
