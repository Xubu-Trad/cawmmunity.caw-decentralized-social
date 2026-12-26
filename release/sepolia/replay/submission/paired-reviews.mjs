// Receipt-only recovery. No user-supplied transaction, address, executable
// content, key or external carrier. All possible measurements are pinned.
import assert from 'node:assert/strict';
import {openSync,closeSync,fstatSync,readSync,constants,readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {handoff} from './handoff.mjs';
import {evidence} from './inclusion-rows.mjs';
import {pairedPage} from './paired-page.mjs';

const limit=16384;
export const encodeRecord=record=>Buffer.from(JSON.stringify(record)+'\n');
export function decodeRecord(bytes){
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=limit,'bounded record');
  const data=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(bytes));
  assert(encodeRecord(data).equals(bytes),'record bytes');
  return data;
}
function readRecord(path){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const before=fstatSync(fd);
    assert(before.isFile()&&before.size>0&&before.size<=limit,'bounded regular file');
    const b=Buffer.alloc(before.size);
    let pos=0;
    while(pos<b.length){
      const count=readSync(fd,b,pos,b.length-pos,null);
      assert(count>0,'short record');
      pos+=count;
    }
    const after=fstatSync(fd);
    assert(after.size===before.size&&after.mtimeMs===before.mtimeMs,'input changed');
    return decodeRecord(b);
  }finally{closeSync(fd)}
}
const fail=['unavailable','refusal','silence','timeout'];
export function exercise(read){
  const cases=evidence(read),app=handoff(read);
  function sample(branch,payer,route,failure,position){
    const trial=cases.get(branch);
    assert(trial&&[0,1].includes(payer)&&payer<trial.scope.payers.length,'fixed review');
    assert(fail.includes(failure)&&['first','other'].includes(route),'fixed route');
    const tx=trial.scope.payers[payer].transaction;
    const q=app.review(tx);
    const now=q.scope.terms.Deadline+3;
    let state=app.query(app.start(tx),q,q.earliest,'first',failure);
    // Simulate process loss after the first refusal. Only request status.
    if(route==='other'){
      const reboot=app.inspect(decodeRecord(encodeRecord(state.record)),state.held,q.earliest);
      state=app.query(reboot,q,q.earliest,'other','hash');
    }
    if(position!==null)state=app.reopen(state,now,branch,position);
    const {record,held}=state;
    return {review:q.review,now,record,held};
  }
  return {sample,compare:app.reconcileCopies};
}

export function command(args,read,open=readRecord){
  const [task,...more]=args;
  const {sample,compare}=exercise(read);
  if(task==='sample'){
    const [name,payer,route,failure,position]=more;
    assert(more.length===5&&/^[01]$/.test(payer)&&/^(none|[01])$/.test(position));
    const {record,review,now,held}=sample(name,+payer,route,failure,position==='none'?null:+position);
    return {output:encodeRecord(record),controls:JSON.stringify({review,now,held})+'\n',code:0};
  }
  const [review,at,a,one,b,two]=more;
  assert(['check','page'].includes(task)&&more.length===6&&/^[1-9]\d{9}$/.test(at)&&
    [review,one,two].every(v=>/^[0-9a-f]{64}$/.test(v)),'local record arguments');
  const result=compare({record:open(a),held:one},{record:open(b),held:two},review,Number(at));
  return {output:task==='page'?pairedPage(result):JSON.stringify(result,null,2)+'\n',
    controls:'',code:result.decision==='COMPLETE_LOCAL_RECORD'?0:3};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const result=command(process.argv.slice(2),name=>readFileSync(new URL('./'+name,import.meta.url)));
    if(result.controls)process.stderr.write(result.controls);
    process.stdout.write(result.output);
    process.exitCode=result.code;
  }catch{
    console.error('INCOMPLETE. Check both retained records, their separate values, the original review and the time.');
    process.exitCode=2;
  }
}
