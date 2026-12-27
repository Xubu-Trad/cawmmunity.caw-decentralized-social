// Compile only the frozen reader checkout and verify the four artifact pins.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {networkInterfaces} from 'node:os';
assert.equal(process.argv.length,5,'REVIEWED_CHECKOUT VERIFIER NEW_COMPILER_FILE');
assert.ok(process.argv.slice(2).every(isAbsolute));
assert.ok(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolate the compiler');
const [root,verifier,destination]=process.argv.slice(2);
const get=path=>import(pathToFileURL(join(root,path)).href);
const {compileFunded}=await get('integration/local-console/registration/lifecycle/compile.mjs');
const {verifyFundedArtifacts,roles}=await get('release/sepolia/funded-build.mjs');
const a=compileFunded(verifier);
const pins=verifyFundedArtifacts(a);
const rows=roles.map(k=>[k,a[k].evm.bytecode.object,pins[k].creationSha256]);
writeFileSync(destination,JSON.stringify(rows),{flag:'wx',mode:0o600});
console.log('Matched all four compiler outputs. No transactions.');
