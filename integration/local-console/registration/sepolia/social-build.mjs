// Offline compiler profile. Preserve pinned local sources and deployed bytecode.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {keccak256} from 'ethers';
import solc from 'solc';
import {testTokenRuntimeHash, testTokenCreationHash, testTokenSettings} from './test-token.mjs';
const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const selection = {'*': {'*': ['abi','evm.bytecode.object','evm.deployedBytecode.object','evm.deployedBytecode.immutableReferences']}};
const pins = {
  'mldsa-solidity/src/MLDSA.sol':'7aa95db2f05088da253aea7e255e673129cb0a675542032135fc81edfd0fdc31',
  'mldsa-solidity/src/IMLDSAVerifier.sol':'3287a2be876246ddb69fea3eb4e6be1464d59cfa345c948daa23393c7eda251c'
};
const historical = '0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256';
const mainToken = '0xf3b9569F82B18aEf890De263B84189bd33EBe452';
function profile(file, edits) {
  let source = read(file);
  for (const [before, after] of edits) {
    assert.equal(source.split(before).length, 2, 'Unexpected input in ' + file + ' for ' + before);
    source = source.replace(before, () => after);
  }
  for (const forbidden of [historical, mainToken, '1337']) assert.ok(!source.includes(forbidden), file);
  return source;
}
function socialSources() {
  const sources = {};
  const add = (name, content) => { sources[name+'.sol'] = {content}; };
  add('UsernameTerms', read('../../UsernameTerms.sol'));
  add('registration/UsernameRegistration', read('../UsernameRegistration.sol'));
  add('registration/CawUsernameRegistration', profile('../CawUsernameRegistration.sol', [
    [historical, testTokenRuntimeHash],
    ['    address public constant ETHEREUM_CAW = '+mainToken+';', ''],
    ['(block.chainid == 1 && token != ETHEREUM_CAW)', 'block.chainid != 11155111']
  ]));
  for (const name of ['StakedNamePosts','PaidReCAWs','PaidFollows']) {
    add('registration/'+name, profile('../'+name+'.sol',
      [['block.chainid == 1337','block.chainid == 11155111'],['"LOCAL"', '"TEST_CHAIN_ONLY"']]));
  }
  add('registration/PaidLikes', read('PaidLikes.sol'));
  add('registration/quantum/CawPostQuantumCustody', profile('../quantum/CawPostQuantumCustody.sol', [
    ['constant CAW = IERC20('+mainToken+')', 'immutable CAW'],
    ['constructor(bytes memory publicKey, bytes32 domain) {',
     'constructor(bytes memory publicKey, bytes32 domain, address token) {\n        CAW = IERC20(token);'],
    ['block.chainid != 1337', 'block.chainid != 11155111'], [historical, testTokenRuntimeHash]
  ]));
  add('registration/quantum/CawUsernameCustody', profile('../quantum/CawUsernameCustody.sol', [
    ['CawPostQuantumCustody(publicKey,domain)', 'CawPostQuantumCustody(publicKey,domain,address(selected.paymentToken()))']
  ]));
  add('TestVault', profile('../../../../experiments/account-authority/CawAccountCustodyProbe.sol', [
    ['pragma solidity 0.8.10;', 'pragma solidity 0.8.30;\ninterface ITestRegistry { function paymentToken() external view returns (address); }'],
    ['constant TOKEN = ICawAccountToken('+mainToken+')', 'immutable TOKEN'],
    ['registry = registryAddress;', [
      'address token = ITestRegistry(registryAddress).paymentToken();',
      '        require(block.chainid == 11155111 && token.codehash == '+testTokenRuntimeHash+', "TEST_TOKEN");',
      '        TOKEN = ICawAccountToken(token);',
      '        registry = registryAddress;'
    ].join('\n')]
  ]));
  return sources;
}

export function compileSocial(checkout) {
  assert.match(solc.version(), /^0\.8\.30\+commit\.73712a01/);
  assert.equal(JSON.parse(read('../node_modules/@openzeppelin/contracts/package.json')).version, '5.4.0');
  const inputs = {}, hashes = {}, artifacts = {};
  function compile(key, sources, settings) {
    const input = {language:'Solidity', sources, settings:{...settings, outputSelection:selection}};
    const imports = {};
    const initial = JSON.parse(solc.compile(JSON.stringify(input), {import(path) {
      let contents;
      if (Object.hasOwn(pins,path)) {
        contents = readFileSync(resolve(checkout, path.slice('mldsa-solidity/'.length)), 'utf8');
        assert.equal(digest(contents), pins[path], path);
      } else {
        assert.ok(path.startsWith('@openzeppelin/contracts/') && !path.includes('..'), path);
        contents = read('../node_modules/'+path);
      }
      imports[path] = {content:contents};
      return {contents};
    }}));
    assert.deepEqual((initial.errors??[]).filter(e=>e.severity==='error'),[]);
    Object.assign(input.sources,imports);
    const encoded = JSON.stringify(input);
    inputs[key] = input;
    hashes[key] = digest(encoded);
    // Recompile the exact standalone inputs without a callback.
    const output = JSON.parse(solc.compile(encoded));
    assert.deepEqual((output.errors??[]).filter(e=>e.severity==='error'),[]);
    for (const [file, contracts] of Object.entries(output.contracts)) {
      if (Object.hasOwn(imports,file)) continue;
      for (const [name, artifact] of Object.entries(contracts)) {
        if (!artifact.evm.bytecode.object) continue;
        assert.equal(artifact.evm.bytecode.object,initial.contracts[file][name].evm.bytecode.object);
        assert.ok(artifact.evm.deployedBytecode.object.length <= 24576*2, name+' exceeds deployment size');
        artifacts[name] = artifact;
      }
    }
  }
  compile('token',{'TestCaw.sol':{content:read('TestCaw.sol')}},testTokenSettings);
  assert.equal(keccak256('0x'+artifacts.TestCaw.evm.bytecode.object),testTokenCreationHash);
  assert.equal(keccak256('0x'+artifacts.TestCaw.evm.deployedBytecode.object),testTokenRuntimeHash);
  compile('social',socialSources(),{...testTokenSettings, viaIR:true});
  return {inputs, hashes, artifacts, compiler:solc.version()};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  assert.equal(process.argv.length,3,'Pass the pinned mldsa-solidity checkout.');
  console.log(JSON.stringify(compileSocial(process.argv[2]).inputs));
}
