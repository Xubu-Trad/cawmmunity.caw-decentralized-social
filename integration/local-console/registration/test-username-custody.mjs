import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLocalRpc} from '../local-rpc.mjs';
import {readUsernameCustody} from './read-username-custody.mjs';

const rpc = createLocalRpc(process.argv[2]);
const dir = new URL('./samples/signed-receiver-feed/',import.meta.url);
const trust = {file:new URL('checkpoint.json',dir).pathname,allowedSigners:new URL('fixture-allowed-signers',dir).pathname,signer:'disposable-observer'};
const read = endpoint => readUsernameCustody(endpoint,'reader01','0x28',trust);
const expected = JSON.parse(readFileSync(new URL('username-custody.json',dir)));
assert.deepEqual(await read(rpc),expected);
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
