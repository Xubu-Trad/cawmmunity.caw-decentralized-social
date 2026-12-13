import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import solc from 'solc';
import {compileSocial} from '../sepolia/social-build.mjs';

// Both local deployments use the same validator as their respective post pool.
function addValidator(sources) {
  const source = sources['registration/StakedNamePosts.sol'].content;
  const validator = source.match(/    function _validateUtf8Text[\s\S]+?\n    \}/g);
  assert.equal(validator?.length, 1, 'Check the upstream UTF-8 validator');
  sources['LocalText.sol'] = {content:
    '// SPDX-License-Identifier: MIT\npragma solidity 0.8.30;\nabstract contract LocalText {\n' +
    validator[0] + '\n}\n'};
}

// Keep the additional code out of the seven existing hash-pinned portal builds.
export function compilePortalLedger(base) {
  const sources = {...base};
  addValidator(sources);
  sources['FundedNames.sol'] = {content:readFileSync(new URL('./FundedNames.sol',import.meta.url),'utf8')};
  const out = JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{
    viaIR:true,optimizer:{enabled:true,runs:200},evmVersion:'shanghai',
    outputSelection:{'FundedNames.sol':{FundedNames:['abi','evm.bytecode.object']}}
  }}),{import:path=>({contents:readFileSync(new URL('../node_modules/'+path,import.meta.url),'utf8')})}));
  assert.deepEqual((out.errors??[]).filter(e=>e.severity==='error'),[]);
  return out.contracts['FundedNames.sol'].FundedNames;
}

// Reuse the exact local Sepolia-ID token and registry artifacts. Recompile
// only the two exploratory contracts against the rehearsal's import closure.
export function compileFunded(verifierCheckout) {
  const {inputs, artifacts} = compileSocial(verifierCheckout);
  const {sources, settings} = inputs.social;
  addValidator(sources);
  const names = ['FundedNames', 'FundedWallet'];
  settings.outputSelection = {};
  for (const name of names) {
    const file = name + '.sol';
    sources[file] = {content:readFileSync(new URL(file, import.meta.url), 'utf8')};
    settings.outputSelection[file] = {[name]:['abi','evm.bytecode.object','evm.deployedBytecode.object',
      'evm.deployedBytecode.immutableReferences']};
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
