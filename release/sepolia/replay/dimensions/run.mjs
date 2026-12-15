// Offline Sepolia replay. Never take a provider URL, signer or raw account input.
import {join,resolve} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {reviewedBinary} from './reviewed.mjs';
import {prepare,parent} from './inputs.mjs';
import {drivers,python} from './driver.mjs';
import {verify,controls} from './compare.mjs';
import {fromGeth} from '../receipts/compare.mjs';
import {unpack} from '../onboard/stateless.mjs';
import {execute,sha} from '../diverse/engines.mjs';

const [samples,funding,archive,newDir,...extra]=process.argv.slice(2);
assert.ok(newDir,'Usage: run.mjs STATELESS_DIRECTORY PR82_EXECUTION_DIRECTORY 12339300_BATCH NEW_DIRECTORY [--operator-reviewed-binary SHA256]');
const binarySha256=reviewedBinary(extra,process.env.CAW_ETHREX_SHA256);
const dir=resolve(newDir);
mkdirSync(dir,{mode:0o700});
const save=(p,v)=>writeFileSync(p,JSON.stringify(v)+'\n',{flag:'wx',mode:0o600});
const stamp=buf=>sha(Buffer.isBuffer(buf)?buf:JSON.stringify(buf));
const cases=await prepare(samples,funding,archive,dir);
const go=drivers(dir);
const blocks=[];
let last;
for(const {header,input} of cases){
  const n=Number(header.number);
  const prev=parent(input,header);
  const carry=n>12339356;
  const prior=carry?{carry:true,point:last.point}:{carry:false};
  const {body,witness}=unpack(input,header);
  function folder(name,anchor=prior,supplied=witness){
    const root=join(dir,n+'-'+name);
    mkdirSync(root,{mode:0o700});
    for(const [key,value] of Object.entries({body,witness:supplied,header,prior:anchor}))save(join(root,key+'.json'),value);
    return root;
  }
  function log(stage){console.error(n,stage);}
  log('Geth reference');
  const raw=folder('reference');
  go.run(raw,header.hash,false);
  const commitments=go.commitments(raw,header.hash);
  for(const k of ['StateRoot','ParentHash','Hash','ReceiptsRoot','TransactionsRoot'])
    assert.equal(commitments[k],header[k[0].toLowerCase()+k.slice(1)],k);
  log('Geth observer');
  const traced=folder('observed');
  const measured=JSON.parse(go.run(traced,header.hash,true));
  for(const f of ['block','receipts'])
    assert.equal(stamp(readFileSync(join(traced,f+'.json'))),stamp(readFileSync(join(raw,f+'.json'))),'instrumented '+f);
  const a=fromGeth(raw,header.hash);
  const {point,before,after}=measured;
  assert.deepEqual(point,{number:n,hash:header.hash,stateRoot:header.stateRoot,gasUsed:Number(header.gasUsed)});
  assert.equal(after.word,header.parentHash,'history storage');
  assert.notEqual(before.word,after.word);
  if(carry){
    assert.equal(last.point.stateRoot,prev.stateRoot);
    assert.equal(last.point.hash,prev.hash);
    assert.equal(last.point.gasUsed,Number(prev.gasUsed));
    assert.deepEqual(last.after.history,before.history,'history account continuity');
  }
  log('Ethrex payload');
  const rust=execute(input,{binary:process.env.CAW_ETHREX,binarySha256});
  log('EELS receipts, settlement and independent state fold');
  const b=python(input,dir);
  assert.deepEqual(b.anchors,[[prev.hash,prev.stateRoot],[point.hash,point.stateRoot]]);
  assert.deepEqual(b.before,before,'parent account and slot');
  assert.deepEqual(b.after,after,'post account and slot');
  if(n===12339359){
    assert.equal(before.funding,null);
    assert.equal(after.funding.wei,'2500000000000000000');
    assert.equal(after.funding.nonce,'0');
  }
  log('transaction, receipt, dimension and state comparison');
  const args=[input,header,a,b.report,rust,measured.rows,b.rows];
  const summary=verify(...args);
  assert.equal(summary.matched,body.transactions.length);
  assert.equal(BigInt(summary.blockGas),BigInt(point.gasUsed));
  const negative=controls(...args);
  if(carry){
    const reject=(id,delta,reason)=>go.refuse(folder(id,{...prior,point:{...prior.point,...delta}}),header.hash,reason);
    reject('state',{stateRoot:header.stateRoot},/previous computed state/);
    reject('gas',{gasUsed:prior.point.gasUsed+1},/previous measured gas/);
    reject('receipt',{gasUsed:Number(blocks.at(-1).receipts.cumulativeGas)},/previous measured gas/);
    reject('stale',{number:n-2},/unlinked prior result/);
    go.refuse(folder('ancestors',prior,{...witness,headers:[]}),header.hash,/witness header count/);
    go.refuse(folder('proof',prior,{...witness,state:[]}),header.hash,/missing trie node|missing state|not found|incomplete witness|unavailable state/);
    negative.rejectedInputs=['substituted state','gas plus one','receipt gas as fee parent','stale point','missing ancestor','missing state'];
  }
  blocks.push({block:n,hash:header.hash,parentHash:prev.hash,carried:carry,inputSha256:sha(input),
    parentState:prev.stateRoot,parentGas:BigInt(prev.gasUsed).toString(),baseFeeWei:BigInt(header.baseFeePerGas).toString(),
    stateRoot:header.stateRoot,transactionsRoot:header.transactionsRoot,receiptsRoot:header.receiptsRoot,
    requestRoot:rust.requestRoot,receipts:summary,before,after,negative});
  last={point,after};
  log('PASS_WITHIN_SCOPE');
}
assert.deepEqual(blocks.map(x=>x.block),[12332195,12333044,12339356,12339357,12339358,12339359]);
const totals=Object.fromEntries(['matched','successful','reverted','logs'].map(k=>[k,blocks.reduce((s,b)=>s+b.receipts[k],0)]));
const report={result:'PASS_WITHIN_SCOPE',scope:'FIXED_HISTORICAL_AMSTERDAM_WITNESSES',chainId:11155111,
  conditionalOnPinnedHeaders:true,independentOperator:false,checkpointProvenance:false,
  publicCawState:false,currentBalance:false,receiptAndChargeEngines:['Geth','EELS'],
  additionalPayloadOnly:'Ethrex',binarySha256,consecutiveBlocks:4,carriedTransitions:3,totals,blocks};
const bytes=JSON.stringify(report,null,2)+'\n';
writeFileSync(join(dir,'result.json'),bytes,{mode:0o600,flag:'wx'});
console.log(JSON.stringify({totals,sha256:sha(bytes)}));
