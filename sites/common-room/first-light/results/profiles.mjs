// Optional offline cross-check. Each test uses new loopback-only databases,
// with a separate browser context for the guest. These reports are local
// measurements and cannot attest to real provider sessions or user consent.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [pair,...folders]=process.argv.slice(2);
assert(pair&&folders.length,'usage: node profiles.mjs PAIR DIR ...');
const build=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
assert.match(build.revision,/^[a-f0-9]{40}$/);
const engines=['chromium','firefox','webkit'];
const screens=[[390,844,'ja'],[820,1180,'ja'],[1440,900,'en'],[360,780,'fa']];
const pending=new Set(engines.flatMap(e=>screens.map(s=>[e,...s].join('/'))));
const devices=new Map(),reports=[];
let writes=0,phrases=0,checks=0;
for(const dir of folders){
  const bytes=readFileSync(join(dir,'browser.json'));
  const data=JSON.parse(bytes);
  const {engine,device,rows}=data;
  assert(engines.includes(engine));
  assert.equal(data.mode,'local');
  assert.equal(data.case,'profile-citations');
  assert.equal(data.revision,build.revision);
  assert.equal(data.stamp,build.after);
  assert.match(device,/^[0-9]+(?:\.[0-9]+){0,4}$/);
  if(devices.has(engine))assert.equal(devices.get(engine),device);
  devices.set(engine,device);
  assert(Array.isArray(rows)&&rows.length>0);
  for(const row of rows){
    const {w,h,lang}=row;
    assert(Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&typeof lang==='string');
    assert(pending.delete([engine,w,h,lang].join('/')),'Duplicate or unrecognized viewport');
    const change=lang!=='en';
    assert.deepEqual(row,{w,h,lang,profile:true,editor:true,share:true,guest:true,
      photo:true,draft:true,quote:true,legacy:true,lostPhoto:true,phrases:change,interrupted:change,
      model:change?'test double':'no translation',authenticLink:true,deleted:true,writes:6,guestWrites:0});
    checks++;
    writes+=row.writes;
    if(row.phrases)phrases++;
  }
  reports.push({engine,device,screens:rows.map(r=>r.w),sha256:createHash('sha256').update(bytes).digest('hex')});
}
assert.equal(pending.size,0,'Incomplete profile and citation run');
process.stdout.write(JSON.stringify({revision:build.revision,checks,phrases,writes,guestWrites:0,reports},null,2)+'\n');
