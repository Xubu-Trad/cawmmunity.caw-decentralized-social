// Combine full or per-width runs. Never accept a missing screen, a second
// copy of one screen in place of another, or results for different releases.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [pair,...folders]=process.argv.slice(2);
assert(pair&&folders.length>=3&&folders.length<=12);
const build=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
const worker=createHash('sha256').update(readFileSync(join(pair,'cawmmunity.tech/dist/server/index.js'))).digest('hex');
assert.equal(worker,build.builds.tech.worker);
const targets=[[390,844,'en'],[820,1180,'ja'],[1440,900,'en'],[360,780,'fa']];
const engines=['chromium','firefox','webkit'];
const seen=new Set(),cases=[],versions={};
for(const folder of folders){
  const run=JSON.parse(readFileSync(join(folder,'browser.json'),'utf8'));
  assert.equal(run.case,'refresh-and-translate');
  assert.equal(run.mode,'local');
  assert.equal(run.worker,worker);
  assert.equal(run.revision,build.revision);
  assert.equal(run.stamp,build.after);
  assert(engines.includes(run.engine));
  assert.equal(typeof run.device,'string');
  assert(run.device.length>0&&run.device.length<80);
  assert.equal(versions[run.engine]??=run.device,run.device);
  assert(run.rows.length>=1&&run.rows.length<=4);
  for(const r of run.rows){
    const {w,h,lang}=r;
    assert(targets.some(([a,b,c])=>w===a&&h===b&&lang===c));
    const key=run.engine+'/'+w;
    assert(!seen.has(key));
    seen.add(key);
    const fields=['guestOnReload','consent','sameProvider','changedProviderRejected',
      'otherBrowserGuest','limitedStorageShape','translation'];
    if(w===390)fields.push('defaultOff','expired','oldServer','interruption','cancellation','explicitExit','oldOfferRejected','freshNavigationIsGuest');
    for(const k of fields)assert.equal(r[k],true,k);
    assert.equal(r.model,'local simulation');
    assert.equal(r.writes,2);
    cases.push({...r,engine:run.engine});
  }
}
assert.equal(cases.length,engines.length*targets.length);
cases.sort((a,b)=>engines.indexOf(a.engine)-engines.indexOf(b.engine)||a.w-b.w);
console.log(JSON.stringify({revision:build.revision,worker,versions,checked:cases.length,
  negativeScreens:cases.filter(r=>r.expired).length,localWrites:cases.reduce((n,r)=>n+r.writes,0),cases},null,2));
