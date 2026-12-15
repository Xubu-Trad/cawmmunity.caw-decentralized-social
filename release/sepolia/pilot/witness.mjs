// Recover the funding block from the public SSZ execution input. No
// eth_getProof response about the funded address enters this code path.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {extractMember} from '../replay/independent/extract.mjs';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';
import {unpack} from '../replay/onboard/stateless.mjs';
import {cwd,offline} from '../replay/onboard/source.mjs';
import {verifyReceipts} from '../replay/receipts/compare.mjs';
import {checkedHead,committedBlock} from './funding.mjs';
import {address,compareFunding,height,sha,paid,need,eth} from './roots.mjs';

const pin=Object.freeze({
  hash:'0x13fa71601e1124af3b8fc4e8765422273a45710a3894ed6e916f11742a2f8aaa',
  batch:'12339300-12339399.tar.zst',length:87024052,
  sha256:'baf0897d43ba92229b25f265476e339d826bdbe39e8e06201534803c0458621d',
  bytes:8934376,digest:'7a06031ce6acb17afe82d11e66cad2afeced228b7a8bc6839ec7b9c66c834009',
  ssz:'e628f64abf1b9071ba0e586f0049f9dfef2603315b55b9863a84992581b427bd'
});
export function rawFixture(bytes){
  need(sha(bytes)===pin.digest,'fixture');
  const records=Object.values(JSON.parse(bytes));
  const [f]=records,meta=f._info.metadata.witness_generator;
  need(records.length===1&&meta.schemaVersion===3&&meta.network==='sepolia'&&meta.blockHash===pin.hash&&
    f.network==='Amsterdam'&&meta.slotNumber===11796753&&meta.statelessInputSchemaId==='0x1501'&&
    f.engineNewPayloads.length===1,'archive metadata');
  const input=Buffer.from(f.engineNewPayloads[0].statelessInputBytes.slice(2),'hex');
  need(input.length===4466592&&input.length===meta.statelessInputByteLength&&sha(input)===pin.ssz,'SSZ');
  return input;
}
const file=x=>fileURLToPath(new URL(x,import.meta.url));
export async function replay(head,source,batch,work,engine){
  const {tip,report}=await checkedHead(head);
  const get=name=>decode(snapshot(join(source,name+'.json')));
  const block=get('block'),link=get('history');
  need(Object.keys(link).sort().join()==='chainId,ring','only block history may be supplied');
  const trusted=await committedBlock(tip,link,block);
  need(trusted.hash===pin.hash&&trusted.number===height,'funding block');
  const external=compareFunding(block,get('receipts'));
  const {transactions,withdrawals,uncles,size,totalDifficulty,...header}=block;
  mkdirSync(work,{mode:0o700});
  const member=join(work,'selected.json');
  await extractMember(height,batch,member,pin);
  const input=rawFixture(snapshot(member,pin.bytes));
  const {body,witness}=unpack(input,header);
  const parent=witness.headers.at(-1);
  need(eth.keccak256(parent)===header.parentHash,'parent');
  for(const [k,v] of Object.entries({body,witness,header}))
    writeFileSync(join(work,k+'.json'),JSON.stringify(v),{mode:0o600,flag:'wx'});
  const go=name=>execFileSync('go',['run','-mod=readonly','../independent/'+name+'.go',work,header.hash],
    {cwd,timeout:240000,env:offline(),maxBuffer:1048576,stdio:['ignore','pipe','inherit']});
  // Geth starts from the parent witness. Its receipt file is generated here.
  go('restore');
  const result=decode(go('roots'));
  need(result.Block===height&&result.Hash===header.hash&&result.Transactions===body.transactions.length&&
    result.StateRoot===header.stateRoot&&result.ReceiptsRoot===header.receiptsRoot&&
    result.TransactionsRoot===header.transactionsRoot,'Geth execution');
  const checked=verifyReceipts({input,header,dir:work,work,engine});
  const c=checked.receipts;
  need(c.matched===external.receipts&&c.orderedSha256===external.orderedSha256&&
    c.logs===external.logs&&c.reverted===external.reverts&&c.cumulativeGas===external.cumulativeReceiptGas,
    'archive and RPC receipt comparison');
  // Fresh EELS execution gets only SSZ. Compare parent and post balances
  // from its validated state diff, including non-membership at the parent.
  const delta=decode(execFileSync(resolve(engine.eels.python),['-B','-P',file('state.py')],{input,
    cwd:work,timeout:480000,maxBuffer:8192,stdio:['pipe','pipe','inherit'],
    env:{LANG:'C',LC_ALL:'C',HOME:work,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(engine.eels.source)}}));
  const anchors=[[header.parentHash,eth.decodeRlp(parent)[3]],[header.hash,header.stateRoot]];
  need(JSON.stringify(delta.anchors)===JSON.stringify(anchors)&&delta.validationResult===checked.validationResult&&
    delta.before===null&&delta.after.wei===paid.toString()&&delta.after.nonce==='0'&&
    delta.after.codeHash===eth.keccak256('0x')&&delta.after.storageRoot===eth.keccak256('0x80'),'EELS account delta');
  return {result:'PASS_WITHIN_SCOPE',scope:'ONE_HISTORICAL_SEPOLIA_FUNDING_BLOCK',chainId:11155111,
    checkpoint:report.checkpoint,descendant:tip.number,block:height,hash:header.hash,source:pin,
    stateRoot:header.stateRoot,receiptsRoot:header.receiptsRoot,transactionsRoot:header.transactionsRoot,
    address,deposit:external.deposit,delta,externalReceiptSetMatched:true,...checked,
    accountRpcProofUsed:false,independentOperatorProven:false,publicCawDeploymentVerified:false,
    currentBalance:false,signingEnabled:false,broadcastEnabled:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [dir,periods,digest,slot,root,source,batch,work,...extra]=process.argv.slice(2);
  const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_SOURCE:path,CAW_EELS_PYTHON:python}=process.env;
  need(work&&!extra.length&&binary&&binarySha256&&path&&python,'need pinned archive and three engines');
  const result=await replay({dir,periods,digest,slot,root},source,batch,resolve(work),
    {binary,binarySha256,eels:{python,source:path}});
  console.log(JSON.stringify(result,null,2));
}
