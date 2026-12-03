import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {verifyPublicationBranch} from './publication-ancestor.mjs';

// Start our own empty chain so rollback never touches an operator's node.
const child = spawn(process.env.ANVIL_BIN || 'anvil', ['--host','127.0.0.1','--port','0'], {stdio:['ignore','pipe','inherit']});
try {
  const endpoint = await new Promise((resolve,reject) => {
    let output = '';
    const timeout = setTimeout(() => reject(Error('Anvil startup timed out')), 20000);
    child.once('error', reject);
    child.once('exit', () => { clearTimeout(timeout); reject(Error('Anvil exited')); });
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = /Listening on 127\.0\.0\.1:(\d+)\s/.exec(output);
      if (match) { clearTimeout(timeout); resolve('http://127.0.0.1:' + match[1]); }
    });
  });
  async function rpc(method, params) {
    const response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    const message = await response.json();
    if (message.error) throw Error(message.error.message);
    return message.result;
  }
  const checkpoint = await rpc('evm_snapshot', []);
  const latest = () => rpc('eth_getBlockByNumber',['latest',false]);
  const ref = b => ({blockHash:b.hash,blockNumber:b.number});
  await rpc('evm_mine', []);
  const first = await latest();
  assert.equal(await rpc('evm_revert',[checkpoint]), true);
  await rpc('evm_setNextBlockTimestamp',[Number(BigInt(first.timestamp)) + 5]);
  await rpc('evm_mine', []);
  const second = await latest();
  assert.equal(second.number, first.number);
  assert.notEqual(second.hash, first.hash);
  await rpc('evm_mine', []);
  await rpc('evm_mine', []);
  const tip = ref(await latest());
  await verifyPublicationBranch(rpc, tip, ref(second));
  await assert.rejects(verifyPublicationBranch(rpc, tip, ref(first)), /different branch/);
  const altered = async (method, params) => ({...await rpc(method, params),parentHash:first.hash});
  await assert.rejects(verifyPublicationBranch(altered, tip, ref(first)), /Header mismatch/);
  console.log('PASS canonical ancestor, replaced block rejection, and tampered header rejection');
} finally {
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    const exited = once(child,'exit');
    child.kill();
    await exited;
  }
}
