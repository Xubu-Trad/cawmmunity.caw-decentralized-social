// Run against a fresh offline copy. Never modify the evidence being reviewed.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {options,selection,assemble,witnessMatch} from './verify.mjs';
import {links,linked,readProvider,ordered,stateRows,sources,HEIGHT} from './compare.mjs';
import {check} from '../checkpoint-cases/r02/proof.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';

const change=hex=>hex.slice(0,-1)+(hex.endsWith('1')?'0':'1');
const zero='0x'+'0'.repeat(64);

export async function controls(input){
  const {mode,root,witness,expected,retained,observations}=input;
  const providers=sources.map(name=>readProvider(observations,name));
  const [a,b]=providers.filter(v=>v.coverage.status==='INPUTS_PRESENT');
  assert.ok(a&&b);
  const {data,verified}=await links(a,b);
  assert.equal(verified.executionBlock,HEIGHT);
  const {execution,at}=data.tipRecord;
  const {raw}=await assemble(witness,expected);
  const old=snapshot(retained,16*1048576);
  assert.equal(sha(old),'12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73');
  witnessMatch(raw,old,execution);
  const {transactions}=unpack(raw,execution).body;
  const report=[];
  async function reject(name,run){
    await assert.rejects(async()=>run(),name);
    report.push(name);
  }
  await reject('no current-head mode',()=>selection('--current',root,9032384,at));
  await reject('unselected root',()=>selection(mode,undefined,9032384,at));
  await reject('wrong root',()=>selection(mode,change(root),9032384,at));
  await reject('wrong bootstrap slot',()=>selection(mode,root,11789184,at));
  await reject('old observation clock',()=>selection(mode,root,9032384,at-86400));
  await reject('same provider twice',()=>linked(a,a));
  for(const [name,edit] of [
    ['mismatched parent',x=>x.parent.parentHash=zero],
    ['changed proof',x=>{const first=x.pairs[0].storageProof[0];first.proof[0]=change(first.proof[0]);}],
    ['repeated key',x=>x.pairs[1].storageProof[1]=x.pairs[1].storageProof[0]],
    ['wrong time for signed update',x=>x.tipRecord.at+=7201],
    ['different child',x=>x.plan.headers[2].hash=zero],
    ['wrong first-hop value',x=>x.plan.proofs[0].storageProof[0].value='0x0']
  ]){
    const copy=structuredClone(data);edit(copy);
    await reject(name,()=>check(copy));
  }
  const {receipts,block}=a.data;
  assert.equal(ordered(block,transactions,receipts).logs,285);
  for(const [name,edit] of [
    ['missing last receipt',x=>x.pop()],
    ['duplicate receipt',x=>x[1]=x[0]],
    ['wrong gas billed',x=>x[0].gasUsed='0x0'],
    ['wrong cumulative gas',x=>x[0].cumulativeGasUsed='0x0'],
    ['reordered receipts',x=>x.reverse()],
    ['receipt has wrong block',x=>x[0].blockHash=zero],
    ['receipt status changed',x=>x[0].status=x[0].status==='0x1'?'0x0':'0x1'],
    ['log is removed',x=>x.find(v=>v.logs.length).logs[0].removed=true],
    ['log data differs',x=>x.find(v=>v.logs.length).logs[0].data+='0a']
  ]){
    const copy=structuredClone(receipts);edit(copy);
    await reject(name,()=>ordered(block,transactions,copy));
  }
  await reject('incorrect header gas',()=>ordered({...block,gasUsed:'0x0'},transactions,receipts));
  await reject('empty transaction set',()=>ordered(block,[],receipts));
  await reject('changed transaction',()=>ordered(block,[change(transactions[0]),...transactions.slice(1)],receipts));
  const account={before:a.rows[0].response,after:a.rows[1].response};
  assert.equal(stateRows(account,a.anchors).length,2);
  const state=structuredClone(account);
  state.after.storageProof[0].value='0x0';
  await reject('changed beacon value',()=>stateRows(state,a.anchors));
  await reject('parent and target exchanged',()=>stateRows(account,a.anchors.slice().reverse()));
  const shifted=Buffer.from(raw);
  shifted[19]^=1;
  await reject('changed payload',()=>witnessMatch(shifted,old,execution));
  const scratch=mkdtempSync(join(tmpdir(),'r02-empty-'));
  try{
    await reject('no witness',()=>assemble(scratch,expected));
    writeFileSync(join(scratch,'observation.json'),'{}',{flag:'wx'});
    await reject('source evidence missing',()=>readProvider(scratch,a.source));
  }finally{
    rmSync(scratch,{recursive:true,force:true});
  }
  return {scope:'HISTORICAL_INPUT_CONTROLS',changedInputsRejected:report.length,
    rejected:report,executionVerified:false,publicAcceptance:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    console.log(JSON.stringify(await controls(options(process.argv.slice(2))),null,2));
  }catch{
    console.error('INCOMPLETE. Missing, different or incorrectly accepted historical data.');
    process.exitCode=1;
  }
}
