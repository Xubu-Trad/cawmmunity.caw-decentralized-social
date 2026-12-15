// Verify only. This program has no host, registrar or deployment API.
import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogs,hash,read} from './catalog.mjs';
import {sha,build} from './host.mjs';
import {recover,unpack} from '../edition/recover.mjs';

const [preview,dist,out,...more]=process.argv.slice(2);
if(!out||more.length)throw Error('Usage: verify.mjs PREVIEW DISTRIBUTION NEW_DIRECTORY');
const expected=JSON.parse(read('candidate.json'));
assert.equal(expected.release,'HOLD');
assert.equal(expected.deploy||expected.publicSigning,false);
assert.equal(hash(catalogs().register),expected.catalogRegister);
const check=path=>readFileSync(join(dist,path));
const artifact=JSON.parse(check('artifacts.json'));
assert.deepEqual(expected.ledger,artifact);
assert.equal(sha(check('reading-preview.zip')),artifact.companion.sha256);
const bytes=check('ledger.car');
assert.equal(sha(bytes),artifact.carSha256);
assert.equal(bytes.length,artifact.bytes);
assert.equal(sha(readFileSync(join(preview,'SHA256SUMS'))),artifact.companion.inventory);
mkdirSync(out);
const restored=recover(join(dist,'ledger.car'),artifact.root,join(out,'recovered'));
for(const [file,entry] of Object.entries(artifact.files)){
  assert.equal(restored.files[file],entry.sha256,file);
}
const altered=Buffer.from(bytes);
altered[altered.length-1]^=1;
for (const bad of [altered,bytes.subarray(0,-1),Buffer.concat([bytes,bytes])])assert.throws(()=>unpack(bad,artifact.root));
assert.throws(()=>unpack(bytes,artifact.files['wallet.css'].cid));
assert.deepEqual(expected.sites.map(s=>s.domain),['cawmmunity.codes','cawmmunity.tech']);
const tools=fileURLToPath(new URL('.',import.meta.url));
for(const site of expected.sites){
  const spec=build(preview,site.domain,resolve(out,site.domain));
  assert.deepEqual(spec,site);
  assert.equal(spec.publicTransactions,false);
  assert.equal(spec.upgradedSchema,false);
}
const restore=JSON.parse(execFileSync(process.execPath,[join(tools,'restore.mjs'),realpathSync(preview)],{encoding:'utf8'}));
assert.deepEqual(restore.sites,expected.sites);
for(const k of ['restoredBeforeWrites','rollbackRetainedNewPost','mediaCompared'])assert.equal(restore[k],true,k);
const common=['native and financial/privacy review per newly released language',
  'real Safari and VoiceOver checks','exact owner publication authorization'];
const journal=['owner backup and actual isolated restore','gateway and direct-origin assurance',
  'real export, sign-out, retention and rollback evidence'];
const result={status:'PASS_WITHIN_SCOPE',candidate:sha(read('candidate.json')),
  verified:'Local static bytes, deployed-format workers, CAR, synthetic restore and rollback',
  ledgerRoot:artifact.root,negativeArchives:4,publication:'HOLD',contractsRequired:false,
  prerequisites:{'cawmmunity.codes':common,'cawmmunity.tech':[...common,...journal]},restore};
writeFileSync(join(out,'report.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(result.status, result.candidate, 'PUBLICATION HOLD');
