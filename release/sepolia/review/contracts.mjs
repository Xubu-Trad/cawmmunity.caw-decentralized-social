// Rebuild the four funded contracts independently of the release JSON.
// No RPC, private input, deployment transaction, or modification of the pins.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {roles, verifyFundedArtifacts} from '../funded-build.mjs';

const root = new URL('../../../integration/local-console/', import.meta.url);
const load = createRequire(new URL('package.json', root));
const read = name => readFileSync(new URL(name, root));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = '5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38';
const token = 'TestCaw.address';
const registry = 'CawUsernameRegistration.address';
const ledger = 'FundedNames.address';
const plan = {
  TestCaw: {
    profile:'token', dependsOn:[], args:[], immutables:{}
  },
  CawUsernameRegistration: {
    profile:'social', dependsOn:['TestCaw'],
    args:[['token','address',token]], immutables:{paymentToken:token}
  },
  FundedNames: {
    profile:'funded', dependsOn:['CawUsernameRegistration','TestCaw'],
    args:[['selected','address',registry]], immutables:{registry,token}
  },
  FundedWallet: {
    profile:'funded', dependsOn:['FundedNames','CawUsernameRegistration','TestCaw'],
    args:[['key','bytes','fresh ML-DSA-65 public key (1952 bytes)'],
      ['domain','bytes32','fresh nonzero deployment domain'],['selected','address',ledger]],
    immutables:{ledger,registry,CAW:token,keyHash:'keccak256(key)',deploymentDomain:'domain'}
  }
};

function compile(solc, input) {
  const result = JSON.parse(solc.compile(JSON.stringify(input)));
  assert.deepEqual((result.errors ?? []).filter(e => e.severity === 'error'), []);
  return result;
}

// Independently assemble the exact funded input used in lifecycle/compile.mjs.
// Retain the original social input and the separate token compiler settings.
function fundedInput(social) {
  const input = structuredClone(social);
  const matches = input.sources['registration/StakedNamePosts.sol'].content
    .match(/    function _validateUtf8Text[\s\S]+?\n    \}/g);
  assert.equal(matches?.length, 1, 'Expected one UTF-8 validator');
  input.sources['LocalText.sol'] = {content:
    '// SPDX-License-Identifier: MIT\npragma solidity 0.8.30;\nabstract contract LocalText {\n' +
    matches[0] + '\n}\n'};
  input.settings.outputSelection = {};
  for (const role of ['FundedNames','FundedWallet']) {
    const file = role + '.sol';
    input.sources[file] = {content:read('registration/lifecycle/' + file).toString('utf8')};
    input.settings.outputSelection[file] = {[role]:social.settings.outputSelection['*']['*']};
  }
  return input;
}

// Recover the declaration name for each immutableReference from the compiler.
// IDs are specific to an input. Never assume IDs carry across compilations.
function declarations(solc, input) {
  const out = compile(solc, {...input, settings:{
    ...input.settings, stopAfter:'parsing', outputSelection:{'*':{'':['ast']}}
  }});
  const vars = new Map();
  for (const [file, {ast}] of Object.entries(out.sources)) {
    for (const contract of ast.nodes.filter(n => n.nodeType === 'ContractDefinition')) {
      for (const v of contract.nodes.filter(n => n.mutability === 'immutable')) {
        vars.set(String(v.id), {file,contract:contract.name,name:v.name});
      }
    }
  }
  return vars;
}

export function bindings(role, refs, vars) {
  const entries = Object.entries(refs).map(([id,ranges]) => {
    const decl = vars.get(id);
    assert.ok(decl && Object.hasOwn(plan[role].immutables,decl.name), role+' unknown immutable '+id);
    return [decl.name, {...decl,source:plan[role].immutables[decl.name],ranges,value:null}];
  });
  assert.deepEqual(entries.map(([name])=>name).sort(), Object.keys(plan[role].immutables).sort(),
    role+' immutable declarations');
  return Object.fromEntries(entries);
}

function describe(role, artifact, hashes, vars, ethers) {
  const {profile,dependsOn,args} = plan[role];
  const {evm,abi} = artifact;
  const constructors = abi.filter(entry => entry.type === 'constructor');
  assert.equal(constructors.length,1);
  const [{inputs,stateMutability}] = constructors;
  assert.equal(stateMutability,'nonpayable');
  assert.deepEqual(inputs.map(({name,type})=>[name,type]),args.map(arg=>arg.slice(0,2)));
  const encodedBytes = args.length*32 + (role === 'FundedWallet' ? 32+1952 : 0);
  const creation = '0x'+evm.bytecode.object;
  const template = '0x'+evm.deployedBytecode.object;
  const creationBytes = evm.bytecode.object.length/2;
  assert.ok(creationBytes+encodedBytes<=49152,role+' initcode size');
  return {
    profile,dependsOn, address:null,
    constructor:{stateMutability,encodedBytes,inputs:inputs.map((input,i)=>({
      ...input,source:args[i][2],value:null
    }))},
    creationBytes,creationSha256:hashes.creationSha256,creationKeccak256:ethers.keccak256(creation),
    runtimeTemplateBytes:evm.deployedBytecode.object.length/2,templateSha256:hashes.templateSha256,
    templateKeccak256:ethers.keccak256(template),deployedRuntimeKeccak256:null,
    immutables:bindings(role,evm.deployedBytecode.immutableReferences,vars),
    abiSha256:hashes.abiSha256,abi
  };
}

export async function rebuild(verifierCheckout) {
  assert.equal(sha(readFileSync(new URL('../funded-build.json',import.meta.url))), pins, 'Build pins changed');
  const solc = load('solc');
  const ethers = load('ethers');
  const {compileSocial} = await import(new URL('registration/sepolia/social-build.mjs',root));
  const {inputs, artifacts, compiler} = compileSocial(verifierCheckout);
  inputs.funded = fundedInput(inputs.social);
  const {contracts} = compile(solc,inputs.funded);
  for (const role of ['FundedNames','FundedWallet']) artifacts[role] = contracts[role+'.sol'][role];
  const hashes = verifyFundedArtifacts(artifacts);
  const profiles = {}, sources = {}, vars = {};
  for (const [key,input] of Object.entries(inputs)) {
    vars[key] = declarations(solc,input);
    profiles[key] = {inputSha256:sha(JSON.stringify(input)),language:input.language,
      settings:input.settings,sources:Object.keys(input.sources)};
    for (const [file,{content}] of Object.entries(input.sources)) {
      const digest = sha(content);
      if (Object.hasOwn(sources,file)) assert.equal(sources[file],digest,file);
      sources[file] = digest;
    }
  }
  return {
    schema:'caw-sepolia-contract-review/1', chainId:11155111, status:'BLOCKED',
    deploymentEnabled:false, fundedBuildSha256:pins,
    compiler:{solc:compiler,soljsonSha256:sha(readFileSync(load.resolve('solc/soljson.js'))),
      openZeppelin:JSON.parse(read('registration/node_modules/@openzeppelin/contracts/package.json')).version,
      ethers:ethers.version, verifierRevision:'088fee22dcacfc788fbf79bcc1b62daf4f26a5cf',
      lockfilesSha256:Object.fromEntries(['package-lock.json','registration/package-lock.json']
        .map(file=>[file,sha(read(file))]))},
    profiles, sourcesSha256:sources, creationOrder:roles,
    contracts:Object.fromEntries(roles.map(role=>[role,
      describe(role,artifacts[role],hashes[role],vars[plan[role].profile],ethers)]))
  };
}

export const encode = review => Buffer.from(JSON.stringify(review,null,2)+'\n');
export function check(rebuilt, bytes) {
  assert.ok(encode(rebuilt).equals(bytes),'Contract review drift. Compare the build with contracts.json');
  return sha(bytes);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [checkout,mode,...extra] = process.argv.slice(2);
  assert.ok(checkout && (!mode || mode==='--print') && !extra.length,
    'Usage: node release/sepolia/review/contracts.mjs VERIFIER_CHECKOUT [--print]');
  const review = await rebuild(checkout);
  if (mode === '--print') process.stdout.write(encode(review));
  else {
    const digest = check(review,readFileSync(new URL('./contracts.json',import.meta.url)));
    console.log('Rebuilt four contracts. Package SHA-256',digest,'Deployment BLOCKED');
  }
}
