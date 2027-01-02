// Optional comparison for public observations. No network or creation of
// receipts. Does not ask any operator to disclose a private observation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {tree} from '../../../beacon/header.mjs';
import {chronology,earlyId} from './publication.mjs';
import {reopen,choices} from '../crossing/replay.mjs';
import {files,recorded} from './prior.mjs';
import {receipts,collected} from './retained-change.mjs';
const read=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url),'utf8'));
export const stamps=()=>read('public-records').slice(1);

// Match the three published roots and time against both the command
// inputs and the saved early headers. Consensus validation and history
// replay stay with the two existing readers. A late publication can veto
// a conflicting return, never authenticate a fresh bootstrap.
export function startingRecord(mark=read('public-records')[0],args=choices){
  const {bootstrap,early}=read('../holder-check/short-path');
  const first=Number(bootstrap.data.header.beacon.slot);
  const later=early.tip.data.finalized_header;
  const slot=Number(later.beacon.slot);
  const block=Number(early.execution.number);
  assert.equal(mark.id,earlyId);
  assert(mark.created===mark.updated&&/^[a-f0-9]{64}$/.test(mark.bodySha256));
  assert.equal(mark.roots.length,3);
  assert.equal(later.execution_block_hash,early.execution.hash);
  const [beacon,finalized,execution]=mark.roots;
  assert.equal(beacon,tree(bootstrap.data.header.beacon));
  assert.equal(finalized,tree(later.beacon));
  assert.equal(execution,early.execution.hash);
  assert.deepEqual(args.slice(0,7),['15',String(first),beacon,String(slot),finalized,execution,String(mark.updated)]);
  const ages=[first,slot].map(x=>mark.updated-(1655733600+12*x));
  assert(ages.every(age=>age>1800+15),'earlier report intentionally outside the live window');
  return {id:earlyId,first,slot,block,reportedAgesSeconds:ages,recent:false,
    originAuthenticated:false,independentTimeProved:false};
}

export function rotation(args,earlier,later,checked,returnTime){
  const [first,after,a,b]=[earlier,...later];
  const slot=bytes=>Number(JSON.parse(bytes).update.data.finalized_header.beacon.slot);
  const end=bytes=>JSON.parse(bytes).end;
  assert.equal(later.length,3);
  assert.equal(args.length,16);
  assert.equal(args[0],'15');
  assert.equal(Number(args[7]),slot(after));
  assert.equal(checked.retained.announcement,Number(args[13]));
  assert.equal(checked.downloads.end.slot,slot(after));
  assert.equal(checked.scope,'TIMELY_RELATIVE_CHECK_ONLY');
  assert.equal(checked.timestampAuthenticated,false);
  assert(checked.checkedAt>=Math.max(...later.map(end))&&checked.checkedAt<returnTime);
  return [
    {files:[first],slot:slot(first),posted:Number(args[13]),ended:end(first),periodChange:slot(after)},
    {files:[after,a,b],slot:slot(after),posted:returnTime,ended:Math.max(...later.map(end)),periodChange:null}
  ];
}

export function entries(){
  const earlier=reopen(),[,mid,bootstrap]=files();
  const m=JSON.parse(mid);
  const passage={files:[mid,bootstrap],slot:Number(m.update.data.finalized_header.beacon.slot),
    posted:recorded.receipt,ended:m.end,periodChange:null};
  const list=[...rotation(choices,earlier[2],earlier.slice(5),read('../crossing/at-observation'),1798373724),passage];
  const [before,,,after,a,b]=collected();
  list.push(...rotation(receipts,before,[after,a,b],read('comparison'),1798472143));
  return list;
}

export function compare(){
  const notices=stamps();
  assert.deepEqual(notices.map(c=>c.id),[8119670816,8120070822,8125297536,8154489853,8155391564]);
  const earlierReport=startingRecord();
  const marks=read('public-records');
  assert(marks[0].updated+15<notices[0].created-15,'publications overlap');
  assert.deepEqual(startingRecord(marks[0],receipts),earlierReport);
  return {...chronology(notices,entries()),earlierReport};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(compare(),null,2));
  }catch{
    console.error('INCOMPLETE. Check retained records, observation order and expiry.');
    process.exitCode=2;
  }
}
