// Historical regression data. Reuse byte-identical fields already checked in.
// Both original network captures and the independent inputs are needed for
// a fresh attempt. Never use this module to produce a live observation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readPoint} from '../outside-return.mjs';
import {crossing} from '../crossing.mjs';

const load=name=>readPoint(new URL(name+'.json',import.meta.url));
const get=name=>JSON.parse(load(name));
const encode=obj=>Buffer.from(JSON.stringify(obj)+'\n');
const hash=b=>createHash('sha256').update(b).digest('hex');

export const choices=Object.freeze([
  "15",
  "11840320",
  "0x199adaecfb34c93cdb2dd1be2f07166cdc7e1395be0b7df13a13212ea57a4ca1",
  "11840384",
  "0x64272bad7a53d0f4c8389cd60d1b95e52341de9f1fe4ca8b888b4f648bff5305",
  "0x6c132d9c5f347e911df11205c9f128a7b7db2f872ec0f878d4ee5e27fe82e7b7",
  "1797824934",
  "11886592",
  "0x3df26074b531ee86c51669061b09acb2615fa4dee082bf504eccf4630f30eee6",
  "1798373524",
  "0x684809ea414c5c50f04693b4fa24e8e4b32838a7e5f63bf3a7bc855f7aef3b0f",
  "12421117",
  "2e02dc51d410d23c1de0f86f853153968c564ccce1c0d086df963fe8d6db1a18",
  "1798372425",
  "1b818bf13a47412ff5e7d7a664b120b6b4276c03f342073fc12c0e62623156aa",
  "70e9fe459c8f03a67d86b4b522e87f5340ccc406ffafa7e8790344bce62cff41"
]);

// 27 December captures. The full-period updates and bootstraps were fetched
// again. Both sets match the earlier public material field for field. One
// service serialized version before data, and sorted execution header fields.
export function reopen(){
  const past=get('../reopened/fourteen/checkpoint/witness');
  const extra=get('../rotation-five/seventeen/checkpoint/witness');
  const step=get('turn-first-step');
  const {tip,update}=get('turn-committee');
  const response={
    schema:'caw/sepolia/public-committees/1',route:'lodestar',method:'period',
    selection:'0daac46bc085612a2a7865f056e59ec3b12c66f8f3437fb60045fe45d8242ba8',
    began:1798373567,observed:1798373568,end:1798373570,
    first:get('../holder-check/short-path').bootstrap,
    second:get('../public-committee/peer-later'),
    earlier:past.steps[0].bridge.bootstrap,
    steps:[...past.steps.map(s=>s.update),extra.steps[0].update,step.step],
    tip,update,execution:get('turn-later').execution
  };
  const order=({version,data})=>({version,data});
  const {execution}=response;
  const publicnode=encode({...response,route:'publicnode',
    began:1798373567,observed:1798373568,end:1798373568,
    first:order(response.first),second:order(response.second),earlier:order(response.earlier),
    steps:response.steps.map(order),tip:order(tip),update:order(update),
    execution:Object.fromEntries(Object.keys(execution).sort().map(k=>[k,execution[k]]))});
  const lodestar=encode(response);
  assert.equal(hash(publicnode),choices[14],'PublicNode file');
  assert.equal(hash(lodestar),choices[15],'Lodestar file');
  return [load('../public-committee/target'),load('../outside-return/second'),
    load('turn-first'),load('turn-first-start'),load('turn-first-step'),load('turn-later'),
    publicnode,lodestar];
}

export function compareSaved(report){
  // Time of observation is a record kept by one operator. Do not infer
  // time from an offline repeat. Compare every other field recursively.
  const earlier=get('at-observation');
  const retired=r=>({...r,scope:'HISTORICAL_ONLY',checkedAt:null});
  assert.deepEqual(report,{...retired(earlier),deadlineMargin:null,
    retained:retired(earlier.retained),downloads:retired(earlier.downloads)});
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2,'no additional arguments');
    const replay=await crossing('historical',choices,reopen());
    compareSaved(replay);
    console.log(JSON.stringify(replay,null,2));
  }catch{
    console.error('INCOMPLETE. Check the archived inputs, field order and timing policy.');
    process.exitCode=2;
  }
}
