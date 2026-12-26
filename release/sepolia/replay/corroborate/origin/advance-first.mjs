// Turn two independently committed local-client samples into the *first*
// sealed proof, before relying on a history server. No archive-derived
// starting point or observer identity inferred from a hand-entered flag.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {agree,compare} from './observers.mjs';
import {digest,clock,open,stamp,store,hash,encode} from './collect.mjs';
import {reference} from './holder-window.mjs';
import {direct,second} from './cold-holder.mjs';
import {resume} from './advance-restart.mjs';

const positive=x=>Number.isSafeInteger(x)&&x>0;

export function reserve(a,pa,b,pb,error,at,now,live){
  const {start,tip}=agree(a,b,at,now,!live);
  assert([pa,pb].every(digest)&&pa!==pb&&[error,at,now].every(positive)&&error<=60&&
    Math.max(a.at,b.at)+error<at-error&&at<=now&&at+error<stamp(start.slot)+3600&&
    Math.min(a.began,b.began)-error>=stamp(tip.slot),'order, age or source duplication');
  return {schema:'caw/sepolia/first-observations/1',network:11155111,
    first:pa,second:pb,error,at,slot:start.slot,root:start.root,
    finalized:tip.slot,signedRoot:tip.root};
}

export async function initial(args){
  const [mode,margin,one,pa,two,pb,...rest]=args;
  const preparing=mode==='prepare',live=mode!=='historical';
  assert((preparing||mode==='current'||mode==='historical')&&
    /^[1-9][0-9]?$/.test(margin)&&rest.length===(preparing?1:live?13:12),
    'prepare with two captures, then verify against the two captures and their reserved pin');
  const error=Number(margin),began=clock();
  const pins=[pa,pb,...rest.filter((_,i)=>i%2)];
  assert(pins.every(digest)&&new Set(pins).size===pins.length,'independent pins');
  const a=open(one,pa,65536),b=open(two,pb,65536);
  if(preparing){
    const hold=reserve(a,pa,b,pb,error,began,began,true);
    return {scope:'TWO_CLIENT_OBSERVATIONS_ONLY',slot:hold.slot,root:hold.root,at:began,
      pin:store(rest[0],encode(hold)),initialTrustEstablished:false,independentCustody:false};
  }
  const [prior,pin,...more]=rest;
  const hold=open(prior,pin,4096);
  assert.deepEqual(hold,reserve(a,pa,b,pb,error,hold.at,began,live),'altered first record');
  const inputs=more.slice(0,10);
  const origin=open(inputs[2],inputs[3]);
  assert(positive(origin.began)&&hold.at+error<origin.began-error,'observations must precede source');
  const x=await compare([mode,one,pa,two,pb,...inputs]);
  const short=open(inputs[8],inputs[9]);
  const {start:bootstrap,steps:transitions,tip,execution,at}=short;
  assert(positive(at)&&at>=origin.at&&at+error<stamp(hold.slot)+3600,
    'outside signed proof window');
  const early={at,tip,execution};
  const packet={bootstrap,early,transitions};
  const subsequent=reference({network:hold.network,slot:hold.slot,root:hold.root,
    finalized:hold.finalized,signedRoot:hold.signedRoot,height:x.executionHeight,
    hash:x.executionHash,checkpoint:hash(encode(packet))});
  const s=direct(subsequent,bootstrap,early,transitions);
  assert(s.slot===hold.finalized&&s.root===hold.signedRoot&&s.height===subsequent.height&&
    s.hash===subsequent.hash&&x.root===hold.root&&x.slot===hold.slot,'independent inputs changed');
  second(subsequent,bootstrap,early,transitions,s,error);
  const end=clock(),expires=stamp(hold.slot)+3600-error;
  assert(end>=began&&(!live||end<expires),'clock rollback or stale observation');
  const report={scope:live?'CURRENT_RELATIVE_TO_TWO_CLIENT_RECORDS':'HISTORICAL_NO_OUTPUT',
    slot:hold.slot,root:hold.root,finalized:s.slot,height:s.height,execution:s.hash,
    rotations:s.rotations,participants:s.participants,expiresExclusive:expires,
    initialTrustEstablished:false,independentCustody:false,operatorIdentityVerified:false,
    fundedDeployment:false,signingEnabled:false};
  if(!live)return report;
  const record={previous:pin,at:end,error,subsequent,packet};
  const nextReference=hash(encode(subsequent));
  resume(record,pin,nextReference,end,error,end,true);
  const bytes=encode(record);
  assert(bytes.length<=1048576,'size limit');
  return {...report,retained:store(more[10],bytes),previous:pin,nextReference,
    nextProof:subsequent.checkpoint,received:end,error};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  initial(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the two original client files, timing, independent pins and proof.');
    process.exitCode=2;
  });
}
