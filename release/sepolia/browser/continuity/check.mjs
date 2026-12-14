import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {recover} from './evidence.mjs';

if(process.argv.length!==3)throw Error('Usage: node check.mjs EXERCISE_DIRECTORY');
const read=name=>readFileSync(join(process.argv[2],name+'.json'),'utf8');
const {anchor,saved,outputs}=JSON.parse(read('controls'));
const original=read('publish'),lookup={digest:saved.publish,anchor};
const expected=await recover(original,lookup);
assert.equal(expected.txHash,outputs.publish);
assert.equal(expected.op,'publish');
assert.equal(expected.reports[0].before.epoch,1n);
assert.equal(expected.finalized,false);
assert.equal(expected.executionReplayed,false);
const altered=change=>{
  const file=JSON.parse(original);
  change(file);
  const tampered=JSON.stringify(file);
  assert.notEqual(tampered,original,'Test did not change the evidence');
  return tampered;
};
const readValue=(file,name)=>file.reads.find(([key])=>JSON.parse(key)[0]===name)[1];
const cases=[
  ['wrong digest',original,{...lookup,digest:saved.stake}],
  ['wrong tip',original,{...lookup,anchor:expected.blockHash}],
  ['another action',read('move')],
  ['truncated',original.slice(0,-4)],
  ['duplicate key','{"schema":"other",'+original.slice(1)],
  ['oversize',' '.repeat(1048577)],
  ['imported result',altered(x=>{x.verified=true;})],
  ['unrelated deployment',altered(x=>{x.record.deploymentDomain=saved.stake;})],
  ['wrong signer commitment',altered(x=>{x.record.keyHash=saved.withdraw;})],
  ['wrong chain',altered(x=>{x.record.chainId=1;})],
  ['duplicate read',altered(x=>x.reads.push(x.reads[0]))],
  ['missing read',altered(x=>x.reads.pop())],
  ['unexpected read',altered(x=>x.reads.push(['other',false]))],
  ['wrong index',altered(x=>{x.index=x.index===0?1:0;})],
  ['unsupported range',altered(x=>{x.distance=64;})],
  ['changed header',altered(x=>{readValue(x,'eth_getBlockByHash').stateRoot=anchor;})],
  ['changed signed bytes',altered(x=>{x.reads.find(([k])=>k.includes('RawTransaction'))[1]='0x01';})],
  ['missing log',altered(x=>x.reads.find(([k])=>k===JSON.stringify(['eth_getTransactionReceipt',[outputs.publish]]))[1].logs.pop())],
  ['wrong code',altered(x=>{x.reads.find(([k])=>k.includes('getCode'))[1]='0x00';})],
  ['false wallet nonce',altered(x=>{readValue(x,'eth_getProof').storageProof[0].value='0x99';})],
  ['incorrect name',altered(x=>{x.reads.find(([k])=>k.includes('eth_call'))[1]='0x00';})],
];
for(const [label,text,inputs=lookup] of cases){
  await assert.rejects(recover(text,inputs),undefined,label);
  console.log('Rejected',label);
}
console.log('PASS_WITHIN_SCOPE',cases.length,'incomplete or mismatched inputs rejected');
