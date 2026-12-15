// This opt-in comparator is isolated from the release compiler and manifest.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const requireConsole=createRequire(new URL('../../integration/local-console/package.json',import.meta.url));
const registration=createRequire(new URL('../../integration/local-console/registration/package.json',import.meta.url));
const solc=requireConsole('solc');
export function compile(name='LocalConsent'){
  assert.ok(name==='LocalConsent'||name==='Declined');
  const file=name+'.sol';
  assert.equal(solc.version(),'0.8.30+commit.73712a01.Emscripten.clang');
  assert.equal(registration('@openzeppelin/contracts/package.json').version,'5.4.0');
  const input={language:'Solidity',
    sources:{[file]:{content:readFileSync(new URL(file,import.meta.url),'utf8')}},
    settings:{optimizer:{enabled:true,runs:200},viaIR:true,evmVersion:'cancun',
      outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}};
  const compiled=JSON.parse(solc.compile(JSON.stringify(input),{import(name){
    assert.match(name,/^@openzeppelin\/contracts\/[a-zA-Z0-9_/]+\.sol$/);
    return {contents:readFileSync(registration.resolve(name),'utf8')};
  }}));
  for(const message of compiled.errors??[])assert.fail(message.formattedMessage);
  return compiled.contracts[file][name];
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log({localRuntimeBytes:compile().evm.deployedBytecode.object.length/2});
