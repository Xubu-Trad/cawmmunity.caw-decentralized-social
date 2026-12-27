// Node 24. The input may be a clean Night Gallery pair or the same pair
// with the exact December 27 notice. Only three public files per site are read.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {hash,withNotice} from './notice.mjs';

const root=process.env.CAW_BEFORE;
assert(root,'Set CAW_BEFORE to the 17.3 pair');
const pins=JSON.parse(readFileSync(new URL('../lanterns/results/build.json',import.meta.url)));

function original(file,bytes){
  const body=bytes.toString();
  if(file==='i18n.js'){
    const line=body.split('\n')[2];
    const json=line.slice(line.indexOf('{'),-1);
    const data=JSON.parse(json);
    for(const dict of Object.values(data)){
      for(const key of ['gate.recovery27','gate.exercise27','gate.roadmap27'])delete dict[key];
    }
    return Buffer.from(body.replace(json,()=>JSON.stringify(data)));
  }
  return Buffer.from(body.replace(/^    <time class="gate-context" datetime="2026-12-27"[^\n]*\n    <p data-msg="gate.recovery27"[^\n]*\n/m,'')
    .replace(/<a data-msg="gate.exercise27"[^\n]*\n      <a data-msg="gate.roadmap27"[^\n]*\n      /,''));
}

for(const key of ['codes','tech']){
  const place=join(root,'cawmmunity.'+key);
  const folder=join(existsSync(place)?place:join(root,key,'.sites-checkout'),'public');
  for(const name of ['index.html',key==='codes'?'tech.html':'codes.html','i18n.js']){
    test(key+' '+name+' reproduces the exact notice and rejects unrelated edits',()=>{
      const bytes=readFileSync(join(folder,name)),pin=pins.builds[key].files[name];
      const before=original(name,bytes);
      assert.equal(hash(before),pin);
      const later=withNotice(key,name,before,pin);
      assert.notEqual(hash(later),pin);
      assert.deepEqual(original(name,later),before);
      assert.deepEqual(withNotice(key,name,later,pin),later);
      assert.deepEqual(withNotice(key,name,bytes,pin),later);
      for(const testCase of [before,later]){
        const bad=Buffer.from(testCase);
        bad[3]^=1;
        assert.throws(()=>withNotice(key,name,bad,pin),{name:'AssertionError'});
      }
    });
  }
}
