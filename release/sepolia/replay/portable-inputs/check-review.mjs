// A real checked-out observer selects the allowable digest. Never run the
// engine with the intentionally false test pin. No test reads an archive.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {preflight,reviewDiagnostic} from './measure.mjs';

assert.equal(process.argv.length,3);
const observer=resolve(process.argv[2]);
const reference='bb40d59c656bb707fcbd146fd2eb2d1e6a5b8792f24618fa8188517cb5defeaf';
const fake='a'.repeat(64);
const flag='--operator-reviewed-binary';
const script=name=>fileURLToPath(new URL(name+'.mjs',import.meta.url));
const sentinel='unused-private-archive';
const absent='unreadable-test-tool';
await preflight(observer);
await preflight(observer,[flag,reference]);
assert.equal(reviewDiagnostic(new Error(sentinel)),null);
let checked=0;
function refuse(cmd,mode,args,configured,expected,tool=process.env.CAW_ETHREX){
  const env={...process.env,CAW_ETHREX:tool,CAW_ETHREX_SHA256:configured};
  const base=cmd==='reproduce'?[sentinel,observer,sentinel,mode]:[observer,'12332195','files',sentinel];
  const run=spawnSync(process.execPath,[script(cmd),...base,...args],{env,timeout:30000,encoding:'utf8'});
  assert.equal(run.status,1);
  assert.equal(run.stdout,'');
  assert.equal(run.stderr.split('INCOMPLETE.').length,2);
  assert(run.stderr.includes(expected));
  assert(!run.stderr.includes('continuity, archival fallback'));
  for(const secret of [observer,tool,reference,fake,sentinel,absent,'private-value'])assert(!run.stderr.includes(secret));
  checked++;
}
const policy='Ethrex review pin rejected';
const file='local Ethrex file';
for(const mode of ['files','examples']){
  refuse('reproduce',mode,[],fake,policy);
  refuse('reproduce',mode,[flag,fake],reference,policy);
  refuse('reproduce',mode,[flag,'private-value'],fake,policy);
  refuse('reproduce',mode,[flag,fake],fake,file);
  refuse('reproduce',mode,[],reference,file,absent);
}
refuse('measure','files',[],fake,policy);
refuse('measure','files',[flag,fake],fake,file);
console.log(JSON.stringify({approvedSelections:2,refused:checked,replay:false,authorityChanged:false}));
