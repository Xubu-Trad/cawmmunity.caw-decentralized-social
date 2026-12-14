// Disposable Anvil fixture only. No public finality claims or RPC selection.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {singletonEvidence,encodeHeader} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {accountChange} from './account-change.mjs';
const {decodeRlp,keccak256,Transaction,id}=createRequire(
  new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');

async function localEntry(rpc,rc) {
  const b=await rpc('eth_getBlockByHash',[rc.blockHash,false]);
  const parent=await rpc('eth_getBlockByHash',[b.parentHash,false]);
  assert.equal(parent.hash,b.parentHash);
  assert.equal(BigInt(parent.number)+1n,BigInt(b.number));
  encodeHeader(parent);
  const {receipt,txBytes,header}=await singletonEvidence(rpc,b,rc.hash);
  assert.equal(keccak256(header),rc.blockHash);
  const tx=Transaction.from(txBytes);
  assert.ok(tx.isSigned() && tx.from && tx.hash===rc.hash && tx.chainId===11155111n);
  if(tx.type) assert.equal(parseInt(receipt.slice(2,4),16),tx.type);
  const [status,,,logs]=decodeRlp(tx.type?'0x'+receipt.slice(4):receipt);
  assert.equal(status,'0x01');
  return {Block:Number(b.number),Hash:b.hash,StateRoot:b.stateRoot,ParentHash:parent.hash,
    ParentState:parent.stateRoot,Transactions:1,OtherEmitters:[],Selected:{
      transactionHash:rc.hash,transactionIndex:'0x0',blockNumber:b.number,blockHash:b.hash,
      status:'0x1',logs:logs.map(([address,topics,data])=>({address,topics,data}))}};
}

export async function verifyLocalChange(views,record,rc,name,operation,role) {
  const reports=[];
  for(const rpc of views) {
    const execution=await localEntry(rpc,rc);
    const args={execution,txHash:rc.hash,record,name,rpc,localAnvil:true};
    const result=await accountChange(args);
    assert.equal(result.operation,operation);
    if(role) assert.equal(result.role,role);
    reports.push(result);
    if(reports.length===1 && operation==='transfer') {
      const reject=async (patch,pattern)=>assert.rejects(accountChange({...args,...patch}),pattern);
      const receipt=patch=>({execution:{...execution,Selected:{...execution.Selected,...patch}}});
      await reject({txHash:id('other')},/successful selected/);
      await reject(receipt({status:'0x0'}),/successful selected/);
      await reject(receipt({transactionIndex:'0x1'}),/successful selected/);
      await reject(receipt({blockHash:execution.ParentHash}),/successful selected/);
      await reject({name:'daybreak'},/username transfer/);
      await reject({execution:{...execution,OtherEmitters:[record.contracts.FundedNames.address]}},/another transaction/);
      await reject({execution:{...execution,ParentState:execution.StateRoot}},/./);
      await reject({execution:{...execution,StateRoot:execution.ParentState}},/./);
      await reject(receipt({logs:[]}),/expected one/);
      await reject(receipt({logs:execution.Selected.logs.map(log=>({...log,address:record.contracts.TestCaw.address}))}),/expected one/);
      const changed=structuredClone(execution.Selected.logs);
      const transfer=changed.find(l=>l.topics[0]===id('Transfer(address,address,uint256)'));
      transfer.topics[2]=transfer.topics[1];
      await reject(receipt({logs:changed}),/username transfer/);
    }
  }
  assert.equal(reports.length,2);
  assert.deepEqual(...reports);
  return reports[0];
}
