import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import solc from 'solc';
import {compileSocial} from '../sepolia/social-build.mjs';

// Reuse the exact local Sepolia-ID token and registry artifacts. Recompile
// only the two exploratory contracts against the rehearsal's import closure.
export function compileFunded(verifierCheckout) {
  const {inputs, artifacts} = compileSocial(verifierCheckout);
  const {sources, settings} = inputs.social;
  const source = sources['registration/StakedNamePosts.sol'].content;
  const validator = source.match(/    function _validateUtf8Text[\s\S]+?\n    \}/g);
  assert.equal(validator?.length, 1, 'Check the upstream UTF-8 validator');
  sources['LocalText.sol'] = {content:
    '// SPDX-License-Identifier: MIT\npragma solidity 0.8.30;\nabstract contract LocalText {\n' +
    validator[0] + '\n}\n'};
  const names = ['FundedNames', 'FundedWallet'];
  settings.outputSelection = {};
  for (const name of names) {
    const file = name + '.sol';
    sources[file] = {content:readFileSync(new URL(file, import.meta.url), 'utf8')};
    settings.outputSelection[file] = {[name]:['abi','evm.bytecode.object','evm.deployedBytecode.object']};
  }
  const out = JSON.parse(solc.compile(JSON.stringify(inputs.social)));
  assert.deepEqual((out.errors ?? []).filter(e => e.severity === 'error'), []);
  for (const name of names) {
    const contract = out.contracts[name + '.sol'][name];
    assert.ok(contract.evm.deployedBytecode.object.length <= 24576 * 2, name);
    artifacts[name] = contract;
  }
  return artifacts;
}
