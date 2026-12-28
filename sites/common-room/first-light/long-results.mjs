// Require all four widths per engine. A series of one-screen runs must
// cover the same matrix, Worker and browser versions as a full run.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {hash} from './notice.mjs';

const [pair,...runs]=process.argv.slice(2);
assert(pair&&runs.length,'node long-results.mjs PAIR REPORT_DIR [REPORT_DIR ...]');
const bytes=(dir,file)=>readFileSync(join(dir,file));
const build=JSON.parse(bytes(pair,'build.json'));
const {revision,after}=build;
assert(/^[a-f0-9]{40}$/.test(revision)&&after.includes(revision.slice(0,10)));
const worker=hash(bytes(pair,'cawmmunity.tech/dist/server/index.js'));
assert.equal(worker,build.builds.tech.worker);
const versions=new Map(),records=new Map(),sources=[];
const screen=[[390,844,'en'],[820,1180,'ja'],[1440,900,'en'],[360,780,'fa']];
const matrix=['chromium','firefox','webkit'].flatMap(engine=>screen.map(([w,h,lang])=>({engine,w,h,lang})));
for(const run of runs){
  const raw=bytes(run,'browser.json');
  const report=JSON.parse(raw);
  const {engine,device,rows}=report;
  assert.equal(report.mode,'local');
  assert.equal(report.case,'older-posts');
  assert.equal(report.stamp,after);
  assert.equal(report.revision,revision);
  assert.equal(report.worker,worker);
  assert(/^\d+(\.\d+){1,4}$/.test(device));
  if (versions.has(engine)) assert.equal(versions.get(engine),device,'Mixed browser versions');
  versions.set(engine,device);
  assert(Array.isArray(rows)&&rows.length);
  const widths=[];
  for(const r of rows) {
    const slot=matrix.findIndex(i=>i.engine===engine&&i.w===r.w);
    assert(slot>=0&&!records.has(slot),'Unknown or repeated screen');
    assert(typeof r.drift==='number'&&r.drift>=0&&r.drift<=1);
    assert.deepEqual(r,{...matrix[slot],writes:13,checks:15,drift:r.drift,
      expanded:50,threadReplies:56,board:50,draft:true,retries:2,viewerRefused:true,
      duplicateRefused:true,guestPrompt:true,guestWrites:0,olderKeptCards:true,filtersUpdated:true});
    records.set(slot,r);
    widths.push(r.w);
  }
  sources.push({engine,device,widths,sha256:hash(raw)});
}
assert.equal(records.size,matrix.length,'Missing engine or screen');
const rows=matrix.map((_,i)=>records.get(i));
console.log(JSON.stringify({after,revision,network:'Loopback only, fictional data',worker,
  screens:rows.length,maxScrollDrift:Math.max(...rows.map(r=>r.drift)),sources,rows},null,2));
