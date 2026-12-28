// Maintainer check. No participant setup or volunteer input.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8').replaceAll('\r\n','\n');
const sha = text => createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex');
const files = {
  "range-reader.mjs": "978787c15e39a46aab3ae0db34c243db07b73732",
  "range-capture.mjs": "e5ebdfbf34c38628fecd5940008e38927aa01373",
  "transfer-station.mjs": "1df46438649435a2cd3972ac5097fb4b0bf0ef6c",
  "transfer-ceremony.mjs": "7ea604157d7f8cc3d186693d3def28f589e71ff0",
  "watch.mjs": "4d1a5040962a37b781d733352358f5103b0a260e",
  "recover.mjs": "8d2fca122fa0aa9b460e028746115c63fc44d173",
  "transfer-boundaries.mjs": "a881063093eb038a857f7af6e2ed2c21f306bc11"
};
test('the published holder reader is unchanged at the reviewed pin',()=>{
  for(const [file,id] of Object.entries(files))assert.equal(sha(read(file)),id,file);
  const day=read('WITNESS-DAY.md');
  assert.match(day,/^REV=8a90899caae23809bcbf53d13bddfd853a092549$/m);
  assert.match(day,/^HELPER_REV=e92a512f62a2a572d3fb16399045eb15d1544a24$/m);
  assert.equal(createHash('sha256').update(day.match(/~~~[\s\S]*?~~~/g).join('\n')).digest('hex'),
    '0747152eb64e5c725027e871434ad5634a14e3f468d4acc37a70cbd589c50d4e');
});
test('all working invitations are private by default and agree on the shared notice',()=>{
  const day=read('WITNESS-DAY.md'),guide=read('role-report/README.md');
  for(const path of ['WITNESS-DAY.md','TRANSFER-VISIT.md','file-check/README.md','text-room/README.md','role-report/README.md','return-lab/README.md']){
    const body=read(path);
    assert.doesNotMatch(body,/\b(?:publish|post|announce) (?:your|a|only a) (?:role|time|window)|\[[^\]]+\]\(https:\/\/github\.com\/[\w.-]+\)|@[a-z0-9]{2,}/i,path);
    if(!path.startsWith('role-report/'))assert.match(body,/role-report\/README\.md/);
  }
  for(const text of [guide,day,read('TRANSFER-VISIT.md')])assert.match(text,/\/issues\/103\)/);
  assert.match(day,/No public post is required/);
  assert.match(day,/before either restart/);
  assert.match(day,/Never backfill a missed event/);
  assert.match(guide,/No silent switch/);
  assert.match(guide,/Nobody can veto/);
});
