// An outage witness's *local* order check. A separately retained digest
// must accompany each transition. No authority, trusted clock or identity.
import {constants,openSync,closeSync,lstatSync,realpathSync,writeFileSync,fsyncSync,statfsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {file} from './private-files.mjs';
import {digest,pin,distinct,session} from './custody-visit.mjs';
import {dual,differentContext,differentArrival} from './custody-dual.mjs';

import {edges,lockVisits,checkArrivals,checkResponses,visitSummary} from './transfer-visit.mjs';

const stages=['lock','arm','stopped','issue','review'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=x=>createHash('sha256').update(x).digest('hex');
const hex=(v,n)=>typeof v==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(v)&&!/^0+$/.test(v);
const own=(value,keys)=>need(value&&typeof value==='object'&&!Array.isArray(value)&&
  same(Object.keys(value).sort(),keys.split(' ').sort()),'unexpected fields');
function checkPair(x){
  need(['practice','observed'].includes(x.run)&&hex(x.revision,40)&&pin(x.context),'plan');
  if(x.kind===edges)return checkArrivals(x);
  need(dual(x.kind)||['example-paths','trial-paths','trial-legacy-zero'].includes(x.kind),'profile');
  need(x.run==='practice'||x.kind==='trial-paths'||x.kind==='split-canonical','only ordinary trial paths');
  need(Array.isArray(x.pair)&&x.pair.length===2,'both arrivals');
  for(const [n,p] of x.pair.entries()){
    own(p,'type context side mode commitment temporary files');
    need(p.type===(dual(x.kind)?'private-split-arrival-1':'private-arrival-1')&&p.side==='ab'[n]&&p.context===x.context,'same assignment');
    need(typeof p.temporary==='boolean'&&(!p.temporary||x.run==='practice'),'temporary history');
    if(dual(x.kind)){
      need(p.mode===(n?'body':'receipts')&&p.files===(n?2:3),'different reader coverage');
      continue;
    }
    need(['held','records'].includes(p.mode)&&
      p.files===(p.mode==='records'?8:x.kind==='example-paths'?33:209),'files');
  }
  distinct([x.context,...x.pair.map(p=>p.commitment)]);
}

function checkReports(x,challenge,results){
  if(x.kind===edges)return checkResponses(x,challenge,results);
  need(Array.isArray(results)&&results.length===2,'two reports');
  const sample=x.kind==='example-paths';
  const expected=sample?[12,8,17,1,2,2,11,12]:[170,166,29,2,2,3,dual(x.kind)?170:97,170];
  for(const [n,r] of results.entries()){
    own(r,'type arrival challenge sent received result totals');
    need(r.type===(dual(x.kind)?'private-split-report-1':'private-outcome-1')&&same(r.arrival,x.pair[n])&&
      r.challenge===challenge,'previous attendance and challenge');
    distinct([r.sent,r.received,r.result,challenge,x.context,r.arrival.commitment]);
    need(Array.isArray(r.totals)&&r.totals.length===9&&same(r.totals.slice(0,8),expected)&&
      Number.isSafeInteger(r.totals[8])&&r.totals[8]>=2&&r.totals[8]<=expected[1],'replay counts');
  }
  const [a,b]=results;
  need(a.sent===b.received&&a.received===b.sent&&a.result===b.result&&
    same(a.totals,b.totals),'reciprocal reports');
}

class UncertainOrder extends Error{
  constructor(ms){
    super('overlapping time ranges');
    this.minimum=ms+1;
  }
}

function after(previous,row){
  need(Number.isSafeInteger(row.at)&&row.at>=1_600_000_000_000&&row.at<4_102_444_800_000&&
    Number.isSafeInteger(row.error)&&row.error>0&&row.error<=86_400_000,'time and clock bound');
  // Even touching uncertainty intervals are inconclusive. The witness
  // brackets the outage instead of inferring its start from a late command.
  if(previous&&previous.at+previous.error>=row.at-row.error)
    throw new UncertainOrder(previous.error+row.error);
}

function validate(rows){
  let previous;
  for(const [i,row] of rows.entries()){
    const extra=['run revision kind context pair','consent','observation','salt challenge','reports'][i];
    own(row,'stage at error previous '+extra);
    need(row.stage===stages[i]&&row.previous===(i?hash(encoded(previous)):null),'broken sequence');
    after(previous,row);
    const [x]=rows;
    if(i===0)checkPair(row);
    if(i===1)need(row.consent===(x.run==='observed'?'prior-reopens-observed':'practice'),'both before cutoff');
    if(i===2)need(row.observation===(x.run==='observed'?'builder-and-fallbacks-offline':'practice'),'shutdown');
    if(i===3){
      distinct([x.context,row.previous,row.salt,row.challenge,...x.pair.map(p=>p.commitment)]);
      need(row.challenge===digest('post-cutoff',row.previous,row.salt),'challenge');
    }
    if(i===4)checkReports(x,rows[3].challenge,row.reports);
    previous=row;
  }
}

const encoded=v=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function trusted(p,dir=false){
  const s=lstatSync(p);
  need(resolve(p)===p&&realpathSync(p)===p&&s.uid===process.getuid()&&!(s.mode&0o077)&&
    (dir?s.isDirectory():s.isFile()&&s.nlink===1&&s.size<=16384),'private path');
}
function decode(p){
  trusted(p);
  const v=file(p);
  return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(v),16384);
}
function install(dir,p,bytes){
  const fd=openSync(p,'wx',0o600);
  try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
  const d=openSync(dir,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{fsyncSync(d)}finally{closeSync(d)}
  trusted(p);
  need(file(p).equals(bytes),'record changed');
}
function read(dir,index,expected){
  need(index===0?expected==='-':pin(expected),'independent prior pin');
  const rows=[];
  for(const name of stages.slice(0,index)){
    const p=join(dir,name+'.json');
    const row=decode(p);
    need(file(p).equals(encoded(row)),'exact stored bytes');
    rows.push(row);
  }
  validate(rows);
  if(index)need(hash(encoded(rows.at(-1)))===expected,'different prior record');
  return rows;
}
// An optional pre-exchange comparison must start from the existing four
// exact, ordered records. Never infer a valid issue from its timestamp alone.
export function issuedForPair(dir,issued){
  trusted(dir,true);
  const [lock,,,issue]=read(dir,4,issued);
  need(!dual(lock.kind)&&lock.pair[0].mode==='records'&&lock.pair[1].mode==='held',
    'private record and directory holders');
  return issue;
}
// A transfer holder must recheck the same four records as the witness
// before answering. A challenge copied into a message cannot replace them.
export function transferIssue(dir,issued,final=null){
  trusted(dir,true);
  const [lock,,,issue,review]=read(dir,final===null?4:5,final??issued);
  need(lock.kind===edges&&hash(encoded(issue))===issued,'different witness profile or challenge');
  return {lock,challenge:issue.challenge,reports:review?.reports};
}
function summary(rows){
  const [x,arm,stopped,issued,review]=rows;
  if(!review)return {privateOutput:true,stage:rows.at(-1).stage,
    nextPin:hash(encoded(rows.at(-1))),...(issued?{challenge:issued.challenge}:{})};
  if(x.kind===edges)return visitSummary(x);
  const [blocks,views,receipts,failed,names,posts,first,last,changes]=review.reports[0].totals;
  return {scope:'WITNESS_COMPARISON_ONLY',revision:x.revision,policy:x.kind,
    witnessesClaimed:x.run==='observed',practice:x.run==='practice',
    strictlyOrderedRanges:true,pairedReopensReported:true,reciprocalRepliesMatch:true,
    ...(dual(x.kind)?{receiptViewsComparedToExecution:views,executedAccountProofHeights:[last],
      receiptStorageCompared:false}:{restoredOutputComparisonMatches:true,comparedStorageHeights:[first,last]}),
    blocks,views,receipts,failed,names,posts,changes,
    independentCustody:false,identityProved:false,clockAuthenticated:false,restartProved:false,
    builderAbsenceProved:false,externalReviewRequired:true,publicFinality:false,signingEnabled:false};
}

// Clock injection is for deterministic tests. The command line accepts a
// conservative uncertainty, never an asserted timestamp or a chosen challenge.
export function witness(args,clock=Date.now,profile=null){
  const [stage,dir,earlier,error,...parts]=args;
  need(process.platform==='linux'&&typeof dir==='string'&&dir.length<=2048,'location');
  trusted(dir,true);
  if(stage==='audit'){
    need(args.length===3,'audit inputs');
    return summary(read(dir,5,earlier));
  }
  const index=stages.indexOf(stage);
  need(index>=0&&typeof error==='string'&&/^[1-9][0-9]{0,7}$/.test(error),'clock uncertainty in ms');
  need(parts.length===[10,1,1,0,2][index],'arguments');
  const rows=read(dir,index,earlier);
  const kind=index?rows[0].kind:parts[2];
  need(profile===edges?kind===edges:kind!==edges,'different procedure');
  if((index?rows[0].run:parts[0])==='observed'){
    const fs=statfsSync(dir);
    need(!/^\/(tmp|var\/tmp|run|dev\/shm)(\/|$)/.test(dir)&&
      ![0x01021994,0x858458f6].includes(fs.type),'temporary witness store');
  }
  for(const name of stages.slice(index))
    need(!lstatSync(join(dir,name+'.json'),{throwIfNoEntry:false}),'already advanced');
  const row={stage,at:0,error:Number(error),previous:index?earlier:null};
  if(index===0){
    const [run,revision,kind,id,fp,a,b,seal,left,right]=parts;
    const pair=[decode(left),decode(right)];
    const context=kind===edges?lockVisits(run,revision,id,fp,a,b,seal,pair):
      dual(kind)?differentContext(revision,kind,id,fp,a,b):session(revision,kind,id,fp,a,b,seal);
    if(dual(kind)){
      need(seal===context,'holder plan');
      for(const [i,p] of pair.entries()){
        const expected=differentArrival(revision,kind.slice(6),i?'body':'receipts',
          id,fp,a,b,i?b:a,p.temporary);
        need(same(p,expected),'previously committed inputs');
      }
    }
    Object.assign(row,{run,revision,kind,context,pair});
    checkPair(row);
  }
  if(index===1)row.consent=parts[0];
  if(index===2)row.observation=parts[0];
  if(index===4)row.reports=parts.map(decode);
  row.at=clock();
  after(rows.at(-1),row);
  if(index===3){
    row.salt=randomBytes(32).toString('hex');
    row.challenge=digest('post-cutoff',earlier,row.salt);
  }
  rows.push(row);
  validate(rows);
  const bytes=encoded(row);
  install(dir,join(dir,stage+'.json'),bytes);
  const confirmed=read(dir,index+1,hash(bytes));
  return index===4?{privateOutput:true,finalPin:hash(bytes),comparison:summary(confirmed)}:summary(confirmed);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(witness(process.argv.slice(2)))}catch(error){
    if(error instanceof UncertainOrder)
      console.error('INCOMPLETE. Clock ranges overlap or touch. Verify the clocks and allow at least '+
        error.minimum+' ms between observations. Keep defensible bounds. Do not backdate an event.');
    else console.error('INCOMPLETE. Check separate pins, both arrivals, clock bounds, observed order and reciprocal reports.');
    process.exitCode=2;
  }
}
