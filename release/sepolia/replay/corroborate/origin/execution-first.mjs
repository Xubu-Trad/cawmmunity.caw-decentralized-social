// Additional veto around the full peer comparison. Read-only inputs from
// outside custody. No provider chooser, private keys or history fallback.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../../independent/acquire.mjs';
import {decode} from '../../independent/anchor.mjs';
import {fields} from '../../beacon/header.mjs';
import {clock,open,digest,hash,store,encode} from './collect.mjs';
import {inspect} from './operator.mjs';
import {check} from './peer-start.mjs';
import {backtrack,reservation,checkTiming,bind} from './execution-paths.mjs';

export function blockFrom(data){
  if(!Object.hasOwn(data,'result')&&!Object.hasOwn(data,'jsonrpc'))return data;
  assert(fields(data,'jsonrpc id result')&&data.jsonrpc==='2.0'&&data.result&&
    (typeof data.id==='string'||Number.isSafeInteger(data.id)),'block response');
  return data.result;
}

export function inputs(args){
  assert(args[0]==='joined'&&args[8]==='--current-inputs','full peer check required');
  const rest=args.slice(9),observations=rest[0]==='renew-observers'?rest.slice(7):rest;
  const [source,mode,e,,,,,old,prior,dir,observation,,,parents,,,a,pa,b,pb]=observations;
  assert(source==='observers'&&mode==='current'&&observations.indexOf('--')===20&&
    /^[1-9][0-9]?$/.test(e)&&Number(e)<=60&&[prior,observation,parents,pa,pb].every(digest)&&
    pa!==pb,'two observers and positive uncertainty required');
  return {old,prior,dir,observation,parents,a,pa,b,pb,error:Number(e)};
}

export async function main(args){
  const [op,path,expected,custody,...more]=args;
  const began=clock();
  if(op==='hold'){
    const [prior,e,out]=more;
    assert(more.length===3&&/^[1-9][0-9]?$/.test(e),'outside pin, uncertainty and destination');
    const raw=snapshot(path,1048576);
    const block=blockFrom(decode(raw));
    const at=clock();
    assert(at>=began&&at-began<=30,'clock changed during capture');
    const record=reservation(block,expected,prior,custody,at,Number(e));
    const note={record,file:hash(raw)};
    const pin=store(out,encode(note));
    assert.deepEqual(open(out,pin,4096),note,'outside record readback');
    return {scope:'PRIVATE_UNVERIFIED_FINALIZED_CLAIM',pin,height:record.number,
      slot:record.slot,expires:record.expires,independentCustody:false,initialTrustEstablished:false};
  }
  const [heldFile,pin,separator,...stack]=more;
  assert(op==='verify'&&separator==='--'&&digest(pin),'outside record required');
  const {old,prior,dir,observation,parents,a,pa,b,pb,error}=inputs(stack);
  const note=open(heldFile,pin,4096);
  assert(fields(note,'record file')&&[note.file,custody,pin,prior,pa,pb,observation,parents].every(digest)&&
    new Set([note.file,custody,pin,prior,pa,pb,observation,parents]).size===8,'distinct inputs');
  const block=blockFrom(open(path,note.file,1048576));
  const held=reservation(block,expected,prior,custody,note.record.at,error);
  assert.deepEqual(held,note.record,'outside reference changed');
  const previous=open(join(old,'when-recent.json'),prior,16384);
  const origin=open(join(dir,'origin.json'),observation);
  checkTiming(held,previous,origin,began);
  const left=inspect(open(a,pa,65536),began),right=inspect(open(b,pb,65536),began);
  assert.deepEqual(left,right,'outside beacon disagreement');
  const pathData=open(join(dir,'parents.json'),parents,131072);
  const derived=await backtrack(block,expected,left.tip.root,pathData,origin.proof,held.at);
  assert(derived.slot===left.start.slot&&derived.root===left.start.root&&
    derived.finalized===left.tip.slot,'wrong beacon path');
  // Reopen all signed inputs. This also checks the distinct observer times,
  // prior policy, original header/receipt pins, EIP-4788 ring and committee path.
  const {report,receipt}=await check(stack);
  const end=clock();
  assert(end>=began&&report.checkedAt>=began&&report.continuity.observation===observation&&
    report.continuity.parents===parents,'clock rollback or conflicting origin');
  checkTiming(held,previous,origin,end);
  return bind(held,derived,report,receipt,end);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the previous pin, separate execution capture, beacon observers, paths, signatures and time.');
    process.exitCode=2;
  });
}
