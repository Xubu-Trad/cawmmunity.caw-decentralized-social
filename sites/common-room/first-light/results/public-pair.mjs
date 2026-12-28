// Compare two local reports from each public domain. Keep a failed first
// read, including its clock time. This tool neither publishes nor fetches.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [pair,...reports]=process.argv.slice(2);
assert(pair&&reports.length===4,'usage: node public-pair.mjs PAIR CODES1 CODES2 TECH1 TECH2');
const build=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
assert.match(build.revision,/^[a-f0-9]{40}$/);
assert(build.after.includes(build.revision.slice(0,10)));
const seen=new Set();
const result=[];
for(const z of ['codes','tech']){
  const host='cawmmunity.'+z;
  const files=build.builds[z].files;
  const dictionaries=Object.keys(files).filter(n=>/^words-[a-zA-Z-]+-[a-f0-9]{16}\.json$/.test(n));
  assert.equal(dictionaries.length,28);
  const expected=['i18n.js','first-light.css','room.js','i-journal.js','i-social.js','edition.js',
    'reading.js','i-tools.js','reading.css','room.css','journal.css',...dictionaries].sort();
  const other=z==='codes'?'tech':'codes';
  const reads=[];
  for(const round of [1,2]){
    const file=reports.shift();
    const raw=readFileSync(file);
    const digest=createHash('sha256').update(raw).digest('hex');
    assert(!seen.has(digest),'Repeated report');seen.add(digest);
    const x=JSON.parse(raw);
    assert.equal(x.origin,'https://'+host+'/');
    assert.equal(x.revision,build.revision);
    assert.equal(x.reading,build.after);
    assert.deepEqual(x.failed,[]);
    assert.equal(x.redirect.status,308);
    assert.equal(x.redirect.path,'/'+other+'.html');
    assert.equal(x.redirect.to,'https://cawmmunity.'+other+'/');
    assert.equal(x.pages.length,1);
    const [page]=x.pages;
    assert.equal(page.path,'/');
    assert.equal(page.reading,build.after);
    assert.equal(page.samePagePolicy,true);
    assert.equal(page.sameScriptSources,true);
    for(const ttl of [x.redirect.hsts,page.hsts]){
      const seconds=Number(/^max-age=(\d+)(?:;|$)/i.exec(ttl)?.[1]);
      assert(seconds>=86400,'TLS policy shorter than recorded');
    }
    assert.deepEqual(x.assets.map(row=>row.name).sort(),expected);
    for(const {name,bytes,media,sha256} of x.assets){
      const expectedTypes=name.endsWith('.css')?['text/css']:name.endsWith('.json')?['application/json']:['application/javascript','text/javascript'];
      assert(expectedTypes.includes(media));
      const source=readFileSync(join(pair,host,'public',name));
      assert.equal(bytes,source.length);
      assert.equal(sha256,files[name]);
      assert.equal(sha256,createHash('sha256').update(source).digest('hex'));
    }
    assert.equal(x.at,new Date(x.at).toISOString());
    if(round===2)assert(Date.parse(x.at)-Date.parse(reads[0].at)>=60000,'Use a second observation at least a minute later for this check');
    reads.push({at:x.at,reportSha256:digest,externalFileCount:x.assets.length,
      sameHtmlBytes:page.samePageBytes,additionalInlineBlocks:page.inlineAdded,challengeMarkers:page.challengeMarkers});
  }
  result.push({host,reads});
}
console.log(JSON.stringify({revision:build.revision,reading:build.after,result},null,2));
