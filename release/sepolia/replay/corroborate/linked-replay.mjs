// Recompute both the recent-to-historical path and all receipts. There is
// deliberately no flag to treat another operator's report as fresh evidence.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {examples,donors,verifyBundle} from './lineage.mjs';
import {replay} from '../archive-recovery/local.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {child,derive} from '../archive-recovery/neighbor.mjs';
import {sha} from '../archive-recovery/references.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {separate} from '../archive-recovery/records.mjs';

function requireOff(object,fields){
  for(const field of fields.split(' '))assert.equal(object[field],false,field);
}

// Used in-process and in negative tests only. Neither argument is ever
// loaded from a saved result by the command line.
export function combine(proof,run,neighbor){
  assert.equal(proof.scope,'SEPOLIA_HEADER_LINKS_ONLY');
  assert.deepEqual(proof.implementationAgreement,['JavaScript','Geth']);
  requireOff(proof,'executionReplayed initialTrustEstablished archiveIndependenceEstablished signingEnabled publicTransactions fundedAccountRecovered donorExecutionVerified');
  assert.equal(run.result,'LOCAL_RECEIPT_REPLAY_ONLY');
  assert.equal(run.executionVerified,true);
  assert.equal(run.readOnly,true);
  assert.equal(run.receiptControlsRejected,10);
  requireOff(run,'initialTrustEstablished operatorIndependenceEstablished fundedAccountVerified publicActivation signingEnabled acquisitionNetwork publicCawDeploymentVerified currentCheckpointUsable priorResultInput observerCheckout providerReceiptInput');
  assert.deepEqual(run.receiptEngines,['Geth','EELS']);
  assert.equal(run.payloadOnly,'Ethrex');
  assert.equal(run.blocks.length,examples.length);
  assert.equal(proof.commitments.length,examples.length);
  assert.equal(proof.headers.length,10);
  assert.equal(new Set(proof.headers.map(h=>h.number)).size,10);
  const at=n=>{
    const found=proof.headers.find(x=>x.number===n);
    assert(found,'missing header');
    return found;
  };
  const totals={transactions:0,successful:0,reverted:0,logs:0};
  const links=[];
  for(const [i,n] of examples.entries()){
    const row=run.blocks[i],b=at(n),p=at(n-1),c=at(n+2);
    const target=blocks[i],commit=proof.commitments[i];
    assert.deepEqual(commit,{block:n,slot:target.slot,hash:b.hash,childHash:c.hash,beacon:c.parentBeaconBlockRoot});
    assert.equal(target.number,n);
    assert.equal(target.hash,b.hash);
    assert.equal(target.childHash,c.hash);
    assert.equal(target.beacon,c.parentBeaconBlockRoot);
    assert.equal(run.chain.targets[n],b.hash);
    assert.equal(run.chain.targets[n+2],c.hash);
    assert.equal(row.block,n);
    for(const root of ['hash','stateRoot','transactionsRoot','receiptsRoot'])
      assert.equal(row[root],b[root],root);
    assert.equal(b.parent,p.hash);
    assert.equal(row.parentRoot,p.stateRoot);
    assert.equal(row.executionCheck,'Ethrex');
    assert.deepEqual(row.receiptEngines,['Geth','EELS']);
    const r=row.receipts;
    assert.equal(b.gasUsed,r.blockGas);
    assert.equal(r.consensusReceiptsVerified,true);
    assert.equal(row.transactions,r.matched);
    assert.equal(r.successful+r.reverted,r.matched);
    assert.match(r.orderedSha256,/^[0-9a-f]{64}$/);
    for(const k of ['successful','reverted','logs']){
      assert(Number.isSafeInteger(r[k])&&r[k]>=0);
      totals[k]+=r[k];
    }
    totals.transactions+=row.transactions;
    links.push({block:n,hash:b.hash,slot:target.slot,beacon:target.beacon,
      before:p.stateRoot,after:b.stateRoot,transactionsRoot:b.transactionsRoot,
      receiptsRoot:b.receiptsRoot,blockGas:r.blockGas,transactions:r.matched,
      successful:r.successful,reverted:r.reverted,logs:r.logs,orderedSha256:r.orderedSha256});
  }
  assert.deepEqual(totals,run.counts);
  assert(donors.includes(neighbor.sourceBlock));
  const donor=at(neighbor.sourceBlock);
  assert.equal(neighbor.sourceHeader,donor.hash);
  assert.equal(neighbor.parentRoot,links[1].before);
  assert.equal(neighbor.neighborExecutionVerified,false);
  assert.equal(neighbor.network,false);
  assert.equal(neighbor.providerProofInput,false);
  return {scope:'CHECKPOINT_LINKED_HISTORICAL_RECEIPTS',network:11155111,
    checkpoint:proof.checkpoint,slot:proof.slot,beacon:proof.beacon,history:proof.packetSha256,
    route:proof.route.map(r=>r.number),links,counts:totals,receiptReaders:run.receiptEngines,
    historyReaders:proof.implementationAgreement,executionCheck:run.payloadOnly,
    payloadBinary:run.binarySha256,candidate:{height:donor.number,hash:donor.hash,derivedProof:neighbor.proofSha256},
    donorExecutionVerified:false,providerReceiptsUsed:false,initialTrustEstablished:false,
    archiveIndependenceEstablished:false,fundedAccountRecovered:false,signingEnabled:false,
    publicTransactions:false,publicActivation:false,currentCheckpointUsable:false};
}


function exercise(proof,run,neighbor,expected){
  const refused=[];
  function test(label,change){
    const original=[proof,run,neighbor],args=structuredClone(original);
    change(...args);
    assert.throws(()=>combine(...args),label);
    refused.push(label);
  }
  const flip=h=>h.slice(0,-1)+(h.endsWith('1')?'2':'1');
  test('unverified chain',p=>{p.implementationAgreement.pop()});
  test('duplicate header',p=>{p.headers[1].number=p.headers[0].number});
  test('unverified result',(_,r)=>{r.executionVerified=false});
  test('provider receipts',(_,r)=>{r.providerReceiptInput=true});
  test('skipped refusal check',(_,r)=>{r.receiptControlsRejected--});
  test('reordered examples',(_,r)=>{r.blocks.reverse()});
  test('missing history',(_,r)=>{r.blocks.pop()});
  test('different total',(_,r)=>{r.counts.reverted++});
  for(const [i,n] of examples.entries()){
    for(const k of ['hash','transactionsRoot','receiptsRoot','parentRoot','stateRoot']){
      test(n+' changed '+k,(_,r)=>{r.blocks[i][k]=flip(r.blocks[i][k])});
    }
    test(n+' receipts engine',(_,r)=>{r.blocks[i].receiptEngines.pop()});
    test(n+' gas',(_,r)=>{r.blocks[i].receipts.blockGas='0'});
    test(n+' transaction count',(_,r)=>{r.blocks[i].transactions++});
    test(n+' changed outcome counts',(_,r)=>{r.blocks[i].receipts.reverted++});
    test(n+' changed beacon',p=>{p.commitments[i].beacon=flip(p.commitments[i].beacon)});
    test(n+' alternative child',(_,r)=>{r.chain.targets[n+2]=flip(r.chain.targets[n+2])});
  }
  test('alternate donor',(_,r,d)=>{d.sourceBlock=donors.find(n=>n!==d.sourceBlock)});
  test('donor from outside the proof',(_,r,d)=>{d.sourceBlock++});
  test('source header mismatch',(_,r,d)=>{d.sourceHeader=flip(d.sourceHeader)});
  test('supplement against the wrong state',(_,r,d)=>{d.parentRoot=flip(d.parentRoot)});
  test('donor execution claimed',(_,r,d)=>{d.neighborExecutionVerified=true});
  test('funded result claimed',(_,r)=>{r.fundedAccountVerified=true});
  test('activation claimed',(_,r)=>{r.publicActivation=true});
  assert.deepEqual(combine(proof,run,neighbor),expected);
  return {refused:refused.length,cases:refused,acceptedBeforeAndAfter:true};
}

export async function run(args){
  const tests=args[0]==='--controls';
  if(tests)args=args.slice(1);
  assert.equal(args.length,9,'use POLICY PERIODS WITNESS PIN HISTORY DIGEST ROOT RECEIVED ASSEMBLED');
  const [policy,periods,witness,pin,history,digest,root,received,assembled]=args;
  const proof=await verifyBundle([policy,periods,witness,pin,history,digest]);
  separate(received,assembled);
  const {bytes,evidence}=derive(resolve(received));
  assert.equal(sha(bytes),evidence.proofSha256);
  const source=snapshot(join(received,'neighbor.json'),10*1048576);
  assert.equal(sha(source),evidence.sourceSha256);
  // derive() pins and validates this exact member before JSON decoding.
  const [item]=Object.values(JSON.parse(source.toString('utf8')));
  const sourceHeader=item._info.metadata.witness_generator.blockHash;
  const supplement=join(assembled,'12333044','sibling-'+child+'.json');
  const same=()=>assert.deepEqual(decode(snapshot(supplement)),decode(bytes),'different recovered path');
  same();
  const result=await replay(root,periods,assembled,stage=>console.error('Checking',stage));
  same();
  const neighbor={...evidence,sourceHeader};
  const checked=combine(proof,result,neighbor);
  return tests?{checked,controls:exercise(proof,result,neighbor,checked)}:checked;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{
    console.error('INCOMPLETE. Review the independently selected checkpoint, header paths and replay inputs.');
    process.exitCode=1;
  });
}
