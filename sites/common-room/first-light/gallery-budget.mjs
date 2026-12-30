// Compare four local builds from one revision. No hosting access or network.
// FIRST must be a default build. The remaining plans can follow in any order.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {readGallery} from './art-library.mjs';
import {themes} from './scenes8.mjs';

const targets=process.argv.slice(2);
assert.equal(targets.length,4,'node gallery-budget.mjs DEFAULT ROSEGLASS NORTHLIGHT BOTH');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const snapshots=targets.map(dir=>JSON.parse(readFileSync(join(dir,'build.json'),'utf8')));
const baseline=snapshots[0];
const limit=32*1024*1024;
const rows=[],seen=new Set();
const galleryRoot=join(import.meta.dirname,'gallery');
const baseArt=readGallery(galleryRoot,baseline.builds.tech.gallery);
let sharedNotice;
for(const [n,build] of snapshots.entries()){
  assert.equal(build.after,baseline.after,'Mixed release labels');
  assert.equal(build.revision,baseline.revision,'Mixed revisions');
  const choices=build.builds.tech.onDemandCovers??[];
  assert.deepEqual(choices,themes.filter(t=>choices.includes(t)));
  assert.deepEqual(build.builds.codes.onDemandCovers??[],choices);
  if(!n)assert.equal(choices.length,0,'Put the default pair first');
  const key=choices.join(',');
  assert(!seen.has(key),'Repeated plan');seen.add(key);
  const book=readGallery(galleryRoot,baseline.builds.tech.gallery,choices);
  const remote=Object.keys(baseArt.core).filter(f=>!Object.hasOwn(book.core,f)).sort();
  const row={onDemand:choices,removedCovers:remote,sites:{}};
  for(const zone of ['codes','tech']){
    const host='cawmmunity.'+zone,root=join(targets[n],host);
    const ref=baseline.builds[zone],cur=build.builds[zone];
    assert.equal(cur.gallery,baseline.builds.tech.gallery);
    assert.equal(cur.journal,ref.journal,'Journal API differs');
    const bytes=readFileSync(join(root,'dist/server/index.js'));
    assert.equal(digest(bytes),cur.worker,'Worker digest');
    assert.equal(bytes.length,cur.size);
    assert(bytes.length<limit,'Hosting budget exceeded');
    const pub=join(root,'public');
    assert(lstatSync(pub).isDirectory());
    assert.deepEqual(readdirSync(pub).sort(),Object.keys(cur.files).sort(),'Public inventory');
    if(zone==='tech')assert.equal(digest(readFileSync(join(root,'flock-api.mjs'))),ref.journal);
    const missing=Object.keys(ref.files).filter(f=>!Object.hasOwn(cur.files,f)).sort();
    assert.deepEqual(missing,remote,'Unexpected public file change');
    for(const name of remote)assert.equal(digest(baseArt.core[name]),ref.files[name]);
    for(const [file,pin] of Object.entries(cur.files)){
      assert(Object.hasOwn(ref.files,file));
      const path=join(pub,file);
      assert(lstatSync(path).isFile());
      assert.equal(digest(readFileSync(path)),pin,'Published bytes for '+file);
      if(file==='i18n.js'&&choices.length){
        sharedNotice??=pin;
        assert.equal(pin,sharedNotice,'Different optional disclosures');
        assert.notEqual(pin,ref.files[file],'Missing optional disclosure');
      }else assert.equal(pin,ref.files[file],file);
    }
    const webps=Object.keys(cur.files).filter(f=>f.endsWith('.webp')).length;
    const onDemand=book.groups.reduce((sum,g)=>sum+g.parts.length,0);
    assert.equal(webps,829+Object.keys(book.core).length);
    assert.equal(onDemand,cur.additionalScenes);
    assert.equal(webps+onDemand,925);
    row.sites[zone]={worker:cur.worker,bytes:bytes.length,margin:limit-bytes.length,
      saving:ref.size-bytes.length,embedded:webps,onDemand};
  }
  rows.push(row);
}
console.log(JSON.stringify({label:baseline.after,limit,source:baseline.builds.tech.gallery,rows},null,2));
