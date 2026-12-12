// Reuse the exact local social test without changing its file or any release pins.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {checkCandidate} from '../check.mjs';

assert.equal(process.argv.length,3,'Pass the pinned mldsa-solidity directory only.');
const gate = checkCandidate(readFileSync(new URL('../candidate.json', import.meta.url)));
assert.equal(gate.sepolia, 'BLOCKED');
assert.equal(gate.deploymentEnabled, false);
const harness = new URL('../../../integration/local-console/registration/sepolia/test-social.mjs', import.meta.url);
let source = readFileSync(harness, 'utf8');
const input = createHash('sha256').update(source).digest('hex');
assert.equal(input,'54031b8cf116b092227712283f2c142609995145022e0a6d95017f3ea296a291');

function insert(marker, replacement) {
  assert.equal(source.split(marker).length, 2, 'Expected exactly one insertion point');
  source = source.replace(marker, () => replacement);
}
// All existing transaction construction, mining, assertions and shutdown code runs unchanged.
// Only this single module URL gets an in-memory overlay. No generated source is written to disk.
insert("const node = spawn('anvil',", `import {initialize, replay} from '../../../../release/sepolia/replay/execute.mjs';
let twin;
const node = spawn('anvil',`);
insert("'--hardfork','cancun',", "'--hardfork','cancun','--timestamp','1900000000',");
insert('  async function mine(label,pending) {', `  twin = await initialize(provider._getConnection().url, rpc);
  async function mine(label,pending) {`);
insert('  console.log(JSON.stringify(report,null,2));', `  const replayProof = await replay(twin,report);
  console.log(JSON.stringify({...replayProof,sourceHarnessSha256:'${input}'},null,2));`);
insert('  await stopped;', '  await stopped;\n  await twin?.close();');
const hook = registerHooks({
  load(url, context, next) {
    if (url === harness.href) return {format:'module', source, shortCircuit:true};
    return next(url,context);
  }
});
try { await import(harness); }
finally { hook.deregister(); }
