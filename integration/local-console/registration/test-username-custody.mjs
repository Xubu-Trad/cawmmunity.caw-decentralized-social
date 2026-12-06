import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLocalRpc} from '../local-rpc.mjs';
import {readUsernameCustody,usernameAction} from './read-username-custody.mjs';

const rpc = createLocalRpc(process.argv[2]);
const dir = new URL('./samples/signed-receiver-feed/',import.meta.url);
const trust = {file:new URL('checkpoint.json',dir).pathname,allowedSigners:new URL('fixture-allowed-signers',dir).pathname,signer:'disposable-observer'};
const read = endpoint => readUsernameCustody(endpoint,'reader01','0x28',trust);
const expected = JSON.parse(readFileSync(new URL('username-custody.json',dir)));
assert.deepEqual(await read(rpc),expected);
const mint = expected.history[0];
assert.equal(mint.outerSigner,mint.to);
assert.equal(mint.payment.caw,'1000000.0');
const mintBytes = await rpc('eth_getRawTransactionByHash',[mint.tx]);
const mintArgs = {from:mint.from,to:mint.to};
const stripped = {txBytes:mintBytes,transactionHash:mint.tx,receiptLogs:[]};
assert.throws(() => usernameAction(expected.name,stripped,mintArgs), /registration payment/);
assert.throws(() => usernameAction(expected.name,stripped,{...mintArgs,to:expected.owner}), /recipient differs/);
assert.throws(() => usernameAction(expected.name,{...stripped,transactionHash:expected.history[2].tx},mintArgs), /signed registry transaction/);
const withdrawal = expected.history.at(-1);
assert.equal(withdrawal.kind,'Withdrawn');
assert.equal(withdrawal.amount,'900.0');
assert.equal(withdrawal.to,expected.owner);
await assert.rejects(read(async (method,params)=>{
  const response = await rpc(method,params);
  return method==='eth_getLogs' ? response.filter(log=>log.transactionHash!==withdrawal.tx) : response;
}), /omitted a withdrawn event/);
await assert.rejects(readUsernameCustody(rpc,'reader01','0x28',{...trust,signer:'untrusted-test-identity'}), /signature did not verify/);
console.log('PASS: custody timeline, new-owner payment, omitted withdrawal rejection, wrong identity rejection');
let alteredProof = false;
await assert.rejects(read(async (method,params)=>{
  const response = await rpc(method,params);
  if (method === 'eth_getProof' && params[1].length === 1) {
    alteredProof = true;
    response.storageProof[0].value = '0x1';
  }
  return response;
}));
assert.ok(alteredProof,'the receiver must request a checkpoint storage proof');
console.log('PASS: rejected altered checkpoint storage value');

for (const index of [0,1]) {
  let altered = false;
  await assert.rejects(read(async (method,params)=>{
    const response = await rpc(method,params);
    if (method === 'eth_getProof' && params[1].length === 2) {
      const slot = response.storageProof.find(entry => BigInt(entry.key) === BigInt(params[1][index]));
      slot.value = '0x0';
      altered = true;
    }
    return response;
  }));
  assert.ok(altered,'expected a registry storage proof');
}
console.log('PASS: altered owner and epoch rejected independently');
