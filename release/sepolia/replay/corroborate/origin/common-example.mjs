// Published integration example. It is impossible to select a private role here.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readPoint} from './outside-return.mjs';
import {compareReturn} from './entry-crossing/continued.mjs';
import {verifyReturn,outsideCheck} from './common-reader.mjs';
import {hash,clock,stamp} from './collect.mjs';
import {decode} from '../../independent/anchor.mjs';

// Only these exact preselected fixtures can be opened. The marks are local
// observation times after a public readback, not independent clocks.
const records=new Map([
  [false,['',1798683783,'e98e6c582a3324b4db7bca2dd38f8015dc335a2e80167a1ce5e634d6b97c3ca8']],
  [true,['return/',1798685030,'c8763ec907bdd08b815540fcddadc586c1f918125685503557d585f02da80290']],
  ['fixed',['fixed/',1798686480,'357f42bf0d93d7674cf79f29a8263ed7a62f7849178308eeb6c6c1571a55d54c']],
  ['linked',['linked/',1798688226,'582ac3426d8cf6422da316a1584e0d5bc20be651327bc197bb90920fd27cc702']]
]);
function file(f,second=false){
  assert(records.has(second));
  return readPoint(new URL('./common-window/'+records.get(second)[0]+f+'.json',import.meta.url));
}

export function example(second=false){
  const bytes=file('selection',second);
  const [,mark,digest]=records.get(second);
  assert.equal(hash(bytes),digest);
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
// This diagnostic describes the public third packet only. Its byte digests
// describe what was checked. They cannot date a file or prove possession.
const publicPacket=Object.freeze({
  publicnode:'d77d925d1803b69adf985d4eeac27273bd0e2a0211560ebe6a9e67e0a7df5928',
  lodestar:'d2fb055e883109593063071280066a5ab8a5cd7a92c9e4adccbe70f18c3b93fc',
  parents:'f2b9be079e3856fed57fc46329ea20fe37a09a6ee19714a8c9ab2cde32fe4b67'
});
export async function publicParentHistory(){
  const {first,rotations}=await earlier('fixed');
  const {one,two,digests}=downloads('fixed');
  assert.deepEqual(digests,[publicPacket.publicnode,publicPacket.lodestar]);
  assert(!Object.hasOwn(one,'preceding')&&!Object.hasOwn(two,'preceding'));
  const base={mode:'historical',...first,one,two};
  // Reproduce the specific old stop first. An unavailable tool or a
  // different refusal must not appear as evidence for this explanation.
  await assert.rejects(verifyReturn(base),{message:'wrong finalized execution'});
  // The refusal text covers more than one condition. Report the actual
  // timing discrepancy from both pinned inputs, without relaxing verification.
  const timing=p=>{
    const finalizedSlot=Number(p.update.data.finalized_header.beacon.slot);
    const expectedSlot=finalizedSlot-1,expectedTimestamp=stamp(expectedSlot);
    const observedTimestamp=Number(p.execution.timestamp);
    const observedSlot=(observedTimestamp-stamp(0))/(stamp(1)-stamp(0));
    assert(Number.isSafeInteger(observedSlot)&&observedSlot===expectedSlot-1);
    return {finalizedSlot,expectedSlot,expectedTimestamp,observedSlot,observedTimestamp,
      secondsEarly:expectedTimestamp-observedTimestamp};
  };
  const executionTiming=timing(one);
  assert.deepEqual(timing(two),executionTiming);
  const extra=file('parents','fixed');
  assert.equal(hash(extra),publicPacket.parents);
  const check=await verifyReturn({...base,lateParents:decode(extra)});
  assert.equal(check.scope,'HISTORICAL_ONLY');
  for(const [name,expected] of Object.entries(publicPacket))
    assert.equal(hash(file(name,'fixed')),expected);
  return {
    schema:'caw/sepolia/public-parent-history/1',scope:check.scope,
    selectionSha256:records.get('fixed')[2],referenceSha256:first.policy.referencePin,
    original:{routeDigests:digests,parentsInDownloads:false,
      replay:'REFUSED',reason:'wrong finalized execution'},
    executionTiming,
    supplement:{file:'parents.json',sha256:hash(extra),included:'SEPARATELY_SUPPLIED',
      originalPossessionEstablished:false,acquisitionTimeAuthenticated:false},
    historical:{verified:check,priorChanges:rotations,totalChanges:rotations+check.changes.length},
    originalOutcomeChanged:false,initialTrustEstablished:false,releaseEnabled:false
  };
}
export async function run(mode,second=false,late=false){
  if(mode==='provenance'){
    assert(second===false&&late===false,'public packet only');
    return publicParentHistory();
  }
  if(late)assert(mode==='historical'&&second==='fixed','historical diagnostic only');
  const {first,rotations}=await earlier(second);
  if(mode==='prior')return {scope:'HISTORICAL_ONLY',rotations,externalConfirmations:0};
  const {one,two,digests}=downloads(second);
  if(second==='fixed'||second==='linked'){
    const format=second==='fixed'?'window-public-hold':'window-linked-hold';
    for(const p of [one,two])assert(p.schema==='caw/sepolia/'+format+'/1'&&
      +p.update.data.finalized_header.beacon.slot===first.policy.recent.slot+64,'precommitted separation');
  }
  const result=await verifyReturn({mode,...first,one,two,...(late?{lateParents:lateParents()}:{})});
  return {...result,priorChanges:rotations,totalChanges:rotations+result.changes.length,digests};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert(process.argv.length===3||process.argv.length===4&&['return','fixed','parent','linked'].includes(process.argv[3]));
  // No participant or private inputs in this command. Keep diagnostics
  // general and never include paths, raw bytes or exception stacks.
  const sample=process.argv[3],late=sample==='parent';
  const choice=late?'fixed':sample==='return'?true:sample??false;
  try{ console.log(JSON.stringify(await run(process.argv[2],choice,late),null,2)) }
  catch(e){
    const m=String(e.message).split('\n')[0];
    const line=e.stack?.split('\n').filter(v=>v.includes('.mjs:')).slice(0,3).map(l=>l.match(/[a-z-]+\.mjs:\d+/)?.[0]);
    console.error('INCOMPLETE',e.code||'comparison',/^[A-Za-z ,.-]{1,88}$/.test(m)?m:'check evidence',line);
    process.exitCode=2;
  }
}
