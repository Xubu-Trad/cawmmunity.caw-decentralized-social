// Offline compiler check. No provider, signer, remote argument or deployment.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../public/bounded-json.mjs';

export const roles = ['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'];
const sha = value => createHash('sha256').update(value).digest('hex');

function bytecode(hex) {
  assert.equal(typeof hex, 'string');
  assert.ok(hex.length && hex.length % 2 === 0 && !/[^0-9a-f]/.test(hex), 'Expected linked compiler bytes');
  return Buffer.from(hex,'hex');
}

// Solc inserts constructor-specific values at declared offsets. Check the
// complete zero-filled template and offsets before inspecting mined code.
export function describeFundedArtifacts(artifacts) {
  return Object.fromEntries(roles.map(name => {
    const {abi, evm} = artifacts[name];
    const code = bytecode(evm.deployedBytecode.object);
    assert.ok(code.length <= 24576 && Array.isArray(abi) && abi.length, name);
    const immutableReferences = Object.values(evm.deployedBytecode.immutableReferences)
      .flat().sort((a,b) => a.start - b.start);
    let end = 0;
    for (const {start,length} of immutableReferences) {
      assert.ok(Number.isSafeInteger(start) && start >= end && length === 32 &&
        start+length <= code.length && code.subarray(start,start+length).equals(Buffer.alloc(length)),
        'Unexpected immutable range in ' + name);
      end = start+length;
    }
    return [name, {
      creationSha256:sha(bytecode(evm.bytecode.object)),
      templateSha256:sha(code),
      abiSha256:sha(JSON.stringify(abi)),
      immutableReferences
    }];
  }));
}

export function verifyFundedArtifacts(artifacts) {
  const actual = describeFundedArtifacts(artifacts);
  const pins = parseBoundedJson(readFileSync(new URL('./funded-build.json', import.meta.url),'utf8'),32768);
  for (const name of roles) assert.deepEqual(actual[name],pins[name],name+' compiler output changed');
  assert.deepEqual(actual,pins,'Expected exactly four funded artifacts');
  return actual;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length,3,'Pass only the pinned mldsa-solidity checkout');
  const {compileFunded} = await import('../../integration/local-console/registration/lifecycle/compile.mjs');
  console.log(JSON.stringify(verifyFundedArtifacts(compileFunded(process.argv[2])),null,2));
}
