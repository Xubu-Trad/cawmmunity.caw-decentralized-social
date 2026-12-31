// Published integration example. It is impossible to select a private role here.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readPoint} from './outside-return.mjs';
import {compareReturn} from './entry-crossing/continued.mjs';
import {verifyReturn,outsideCheck} from './common-reader.mjs';
import {hash,clock} from './collect.mjs';
import {decode} from '../../independent/anchor.mjs';

const file=(f,second=false)=>readPoint(new URL('./common-window/'+(second==='fixed'?'fixed/':second?'return/':'')+f+'.json',import.meta.url));
// Locally observed readback of the public selection. GitHub's clock does
// not prove when a private observation occurred or who made it.
export function example(second=false){
  assert([true,false,'fixed'].includes(second));
  const mark=second==='fixed'?1798686480:second?1798685030:1798683783;
  const bytes=file('selection',second);
  assert.equal(hash(bytes),second==='fixed'?'357f42bf0d93d7674cf79f29a8263ed7a62f7849178308eeb6c6c1571a55d54c':second?'c8763ec907bdd08b815540fcddadc586c1f918125685503557d585f02da80290':'e98e6c582a3324b4db7bca2dd38f8015dc335a2e80167a1ce5e634d6b97c3ca8');
  const s=decode(bytes),raw=file('reference',second);
  assert.equal(hash(raw),s.observation.digest);
  const reference=decode(raw);
  const older=decode(readPoint(new URL('./entry-crossing/packet.json',import.meta.url))).tip;
  const policy={method:'public-example',error:s.clockUncertaintySeconds,
    prior:s.held,recent:s.reference,heldAt:1798472127,referencePin:s.observation.digest};
  outsideCheck(reference,policy,older,mark,clock());
  return {policy,older,reference,mark};
}
export async function earlier(second=false){
  const first=example(second),report=await compareReturn(),end=report.path.at(-1);
  assert.equal(end.slot,first.policy.prior.slot);
  assert.equal(end.root,first.policy.prior.root);
  assert.equal(end.hash,first.older.data.header.execution_block_hash);
  return {first,rotations:report.observedTransitions};
}
export function downloads(second=false){
  const a=file('publicnode',second),b=file('lodestar',second);
  return {one:decode(a),two:decode(b),digests:[hash(a),hash(b)]};
}
export const lateParents=()=>decode(file('parents','fixed'));
export async function run(mode,second=false,late=false){
  if(late)assert(mode==='historical'&&second==='fixed','historical diagnostic only');
  const {first,rotations}=await earlier(second);
  if(mode==='prior')return {scope:'HISTORICAL_ONLY',rotations,externalConfirmations:0};
  const {one,two,digests}=downloads(second);
  if(second==='fixed')for(const p of [one,two])assert(p.schema==='caw/sepolia/window-public-hold/1'&&
    +p.update.data.finalized_header.beacon.slot===first.policy.recent.slot+64,'precommitted separation');
  const result=await verifyReturn({mode,...first,one,two,...(late?{lateParents:lateParents()}:{})});
  return {...result,priorChanges:rotations,totalChanges:rotations+result.changes.length,digests};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert(process.argv.length===3||process.argv.length===4&&['return','fixed','parent'].includes(process.argv[3]));
  // No participant or private inputs in this command. Keep diagnostics
  // general and never include paths, raw bytes or exception stacks.
  try{ console.log(JSON.stringify(await run(process.argv[2],['fixed','parent'].includes(process.argv[3])?'fixed':process.argv[3]==='return',process.argv[3]==='parent'),null,2)) }
  catch(e){
    const m=String(e.message).split('\n')[0];
    const line=e.stack?.split('\n').filter(v=>v.includes('.mjs:')).slice(0,3).map(l=>l.match(/[a-z-]+\.mjs:\d+/)?.[0]);
    console.error('INCOMPLETE',e.code||'comparison',/^[A-Za-z ,.-]{1,88}$/.test(m)?m:'check evidence',line);
    process.exitCode=2;
  }
}
