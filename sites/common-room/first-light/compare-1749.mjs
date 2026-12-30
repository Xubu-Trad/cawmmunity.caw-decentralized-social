// Compare a downloaded HTML document with the pinned homepage without running it.
// Known strings describe the extra tag. They cannot establish who inserted it.
// Log only counts and build hashes. Never retain the response or its challenge.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const pair=process.argv[2];
const build=JSON.parse(readFileSync(join(pair,'build.json')));
assert.equal(build.revision,'71f3f5b0032f6cc4dd4fbbd37a20a7c789db034a');
const digest=v=>createHash('sha256').update(v).digest('hex');
const rows=[];
for(const z of ['codes','tech']){
 const host='cawmmunity.'+z;
 const local=readFileSync(join(pair,host,'public','index.html'),'utf8');
 const expected=build.builds[z].files['index.html'];
 assert.equal(digest(local),expected);
 const res=await fetch('https://'+host+'/',{redirect:'error',referrerPolicy:'no-referrer',credentials:'omit',signal:AbortSignal.timeout(18000),headers:{'cache-control':'no-cache'}});
 assert.equal(res.status,200);
 const data=await res.text();
 const eq=data===local;
 const found=data.match(/<script\b(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/gi)||[];
 const extra=found.length===1 ? found[0] : '';
 const marked=['__CF$cv$params','/cdn-cgi/challenge-platform/','/scripts/jsd/main.js'].every(m=>extra.includes(m));
 const plain=marked ? data.replace(extra,'') : data;
 const verified=plain===local && digest(plain)===expected;
 rows.push({host,checked:new Date().toISOString(),expected,eq,marked,verified,extraBytes:Buffer.byteLength(extra),inline:found.length,otherChanges:!verified});
}
console.log(JSON.stringify(rows));
assert(rows.every(r=>r.verified && (r.eq || (r.marked && r.inline===1))), 'Unexpected homepage difference');
