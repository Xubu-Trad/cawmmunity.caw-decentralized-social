// Optional offline review of the local header measurements. No network or browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [pair,...folders]=process.argv.slice(2);
assert(pair&&folders.length,'usage: node controls.mjs PAIR MEASUREMENT_DIR ...');
const build=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
const langs=Object.keys(JSON.parse(readFileSync(new URL('../picker-help.json',import.meta.url),'utf8')));
const sizes=new Map([[320,720],[390,844],[820,1180],[1440,900]]);
const engines=['chromium','firefox','webkit'];
const devices=new Map(),missing=new Set(),files=[];
assert.equal(langs.length,29);
assert.match(build.revision,/^[0-9a-f]{40}$/);
for(const engine of engines)for(const site of ['codes','tech'])
  for(const w of sizes.keys())for(const lang of langs)missing.add([engine,site,w,lang].join('/'));
for(const dir of folders){
  const bytes=readFileSync(join(dir,'browser.json'));
  const r=JSON.parse(bytes),{engine,device,rows}=r;
  assert(engines.includes(engine));
  assert.equal(r.mode,'local');
  assert.equal(r.case,'reading-controls');
  assert.equal(r.revision,build.revision);
  assert.equal(r.stamp,build.after);
  assert.match(device,/^[0-9]+(?:\.[0-9]+){0,4}$/);
  if(devices.has(engine))assert.equal(devices.get(engine),device);
  devices.set(engine,device);
  assert(Array.isArray(rows)&&rows.length>0);
  const widths=new Set();
  for(const t of rows){
    const {site,w,h,lang,drift,minimum,over,clip,overlaps}=t;
    assert.deepEqual(Object.keys(t).sort(),['clip','drift','h','lang','minimum','over','overlaps','site','w']);
    assert.equal(typeof lang,'string');
    assert.equal(typeof site,'string');
    assert(sizes.has(w)&&h===sizes.get(w));
    assert(missing.delete([engine,site,w,lang].join('/')),'Duplicate or unknown case');
    assert([drift,minimum,over,clip].every(Number.isFinite));
    assert(drift>=0&&drift<=2&&minimum>=43.5&&minimum<=w);
    assert(over>=0&&over<=1&&clip>=0&&clip<=2&&overlaps===0);
    widths.add(w);
  }
  assert.equal(rows.length,2*langs.length*widths.size);
  const max=k=>Math.max(...rows.map(x=>x[k]));
  files.push({engine,device,widths:[...widths],cases:rows.length,maxDrift:max('drift'),
    minimum:Math.min(...rows.map(x=>x.minimum)),over:max('over'),clip:max('clip'),
    sha256:createHash('sha256').update(bytes).digest('hex')});
}
assert.equal(missing.size,0,'Some local header checks are missing');
process.stdout.write(JSON.stringify(files,null,2)+'\n');
