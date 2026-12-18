// The source is the published invented corpus. The receiver is never given
// the example's complete state. Only aggregate sizes and check counts leave.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {fromProofs} from './account.mjs';
import {combine} from './combine.mjs';
import {start,repair} from './plan.mjs';
import {answer} from './project.mjs';
import {unbonded} from './compact-check.mjs';

const read=n=>readFileSync(new URL('../logbook/example/'+n,import.meta.url));
export function examples(){
  const end=JSON.parse(read('pins.json'));
  const list=[unbonded()];
  for(const point of [11,12]){
    const frame=read(point===11?'before.json':'after.json');
    const roles=JSON.parse(frame)[3].map(row=>row.slice(0,2));
    for(const name of ['mist','fern'])list.push({frame,roles,pins:{...end,point,name},headers:[read('blocks.ndjson')]});
  }
  return list;
}

export function measure({headers,roles,frame,pins},compact){
  const files=[],blocks=new Set();
  let query=start(headers,roles,pins,{compact});
  while(query.length){
    assert(files.length<3);
    for(const row of query){
      assert.equal(row.params[2].requireCanonical,true);
      blocks.add(row.params[2].blockHash);
    }
    files.push(answer(frame,pins,query).raw);
    query=repair(headers,roles,files,pins);
  }
  assert.equal(blocks.size,1);
  const before=fromProofs(headers,roles,files,pins);
  const {bytes,summary}=combine(headers,roles,files,pins);
  const after=fromProofs(headers,roles,[bytes],pins);
  assert.deepEqual(after,before);
  assert.equal(after.status,'INCOMPLETE_HISTORY');
  assert.deepEqual(repair(headers,roles,[bytes],pins),[]);
  assert(bytes.equals(combine(headers,roles,[bytes],pins).bytes));
  return {bytes,measurements:{rounds:files.length,...summary}};
}
export function compare(){
  const cases=examples().map(example=>{
    const normal=measure(example,false),compact=measure(example,true);
    // Zero stake can leave the default with two extra, valid metadata keys.
    if(normal.measurements.storagePaths===compact.measurements.storagePaths)
      assert(normal.bytes.equals(compact.bytes));
    return {normal:normal.measurements,compact:compact.measurements,
      equalBundle:normal.bytes.equals(compact.bytes)};
  });
  return {scope:'PUBLIC_INVENTED_EXAMPLES',status:'INCOMPLETE_HISTORY',
    completeHistory:false,externalCustody:'NOT_RUN',networkSavingsMeasured:false,
    cases,viewsRechecked:cases.length*2};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log(JSON.stringify(compare(),null,2));
}
