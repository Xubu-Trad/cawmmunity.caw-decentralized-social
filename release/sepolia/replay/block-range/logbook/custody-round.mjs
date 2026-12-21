// A prospective rehearsal. Two separately retained checks before a planned
// outage, two role-specific responses afterwards. No account data goes on
// the wire. These are equality tests, never proof of identity or possession.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {input,privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {retained} from './retain.mjs';
import {collect} from './acquire.mjs';
import {build,buildWithState,buildWithPaths} from './custody.mjs';

const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&x!=='0'.repeat(64);
const pin=(...fields)=>createHash('sha256').update(
  JSON.stringify(['caw/next-outage/1',...fields])).digest('hex');
function different(fields,blocked=[]){
  need(fields.every(x=>digest(x)&&!blocked.includes(x))&&new Set(fields).size===fields.length,
    'separate public challenges');
}
export function run(local,operation,side,id,fields,choose=selection){
  const r=local.receipt,prior=r.commitment;
  need(side==='a'||side==='b','role');
  const other=side==='a'?'b':'a';
  different([id],[prior]);
  const answer=(phase,role,...info)=>local.answer(prior,pin(phase,role,id,...info)).response;
  const meta={scope:r.scope,scenario:'PROSPECTIVE_COMPARISON_ONLY',side,blocks:r.blocks,
    views:r.views,names:r.names,posts:r.posts,receipts:r.receipts,failed:r.failed,
    ...(r.storageCompared?{checkedStorageHeights:r.checkedStorageHeights,priorViewsCompared:0,
      allHeightsStorageChecked:false}:{}),
    originalOutageReproduced:false,independentCustody:false,independentOperationProved:false,
    timeProved:false,priorPossessionProved:false,identityProved:false,builderAbsenceProved:false,
    publicFinality:false,transactionReplay:false,signingAuthorityRecovered:false};
  const offer=answer('enroll',side);
  if(operation==='offer'){
    need(!fields.length,'extra inputs');
    return {...meta,offer};
  }
  // Agree on the exact ordered pair. Each receiver must independently
  // reconstruct the other side's offer from records, not just echo it.
  const [a,b,seal,challenge,response]=fields;
  different([a,b],[prior,id]);
  const joined={a,b};
  need(joined[side]===offer&&joined[other]===answer('enroll',other),'different offers');
  const frozen=pin('both',id,a,b);
  if(operation==='confirm'){
    need(fields.length===2,'offer pair');
    return {...meta,seal:frozen};
  }
  need(seal===frozen,'outside seal');
  if(operation==='ready'){
    // In a fresh process main() has reopened this side's actual retained
    // inputs, repeated the selected policy and recomputed both offers.
    // Do not generate a test challenge or disclose the transcript.
    need(fields.length===3,'pre-cutoff only');
    return {...meta,stage:'LOCAL_PRE_CUTOFF_CHECK_ONLY',retainedSealMatches:true,
      otherStorageChecked:false,outageObserved:false,challengeIssued:false};
  }
  different([challenge],[id,prior,a,b,seal]);
  if(operation==='answer'){
    need(fields.length===4,'separate challenge');
    return {...meta,response:answer('reopen',side,frozen,challenge)};
  }
  need((operation==='check'||operation==='restore'||operation==='read-name')&&fields.length===5&&digest(response),'answer needed');
  const expected=pin('reopen',other,id,frozen,challenge);
  local.verify(prior,expected,response);
  if(operation==='check')return {...meta,otherResponseMatches:true,handoff:r.handoff,activity:r.activity};
  // A name is chosen locally only after peer verification. Neither the
  // source requests nor an offer depends on this choice.
  const recovered=operation==='read-name'?local.read(prior,expected,response,choose()):
    local.readTransfer(prior,expected,response);
  return {...meta,privateOutput:true,otherResponseMatches:true,recovered};
}

export async function main(argv){
  const [op,side,id,kind,tip,binding,...parts]=argv;
  const policy=kind==='trial-paths'||kind==='example-paths'?'paths':
    kind==='trial-legacy-zero'?'legacy-zero':null;
  const state=!!policy||kind==='trial-state'||kind==='example-state';
  need(state||kind==='trial'||kind==='example','local history only');
  const extra=parts.splice(0,state?2:1);
  const opts={end:kind.startsWith('trial')?170:12,tip,binding,
    ...(state?{}:{control:extra[0]})};
  const marker=parts.indexOf('--');
  need(marker>=0&&marker===parts.lastIndexOf('--')&&marker<=5,'explicit source');
  const fields=parts.slice(0,marker);
  const [mode,...paths]=parts.slice(marker+1);
  let files;
  if(mode==='held'){
    // This route can open only local retained directories, never a URL.
    // Only the owner chooses the expected programs and height.
    need(paths.length>=2&&paths.length<=5,'roles and retained stores');
    const roles=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(paths.shift())));
    const options={...opts,roles};
    need(new Set(paths.map(p=>resolve(p))).size===paths.length,'different stores');
    const local=paths.map(p=>retained(p,options));
    files=(await collect(local,options)).files;
  }else{
    need(mode==='records'&&paths.length>0&&paths.length<=64,'bounded archive');
    let count=0;
    files=paths.map(path=>{
      const bytes=input(path);count+=bytes.length;
      need(count<=32*1024*1024,'records budget');
      return bytes;
    });
  }
  const local=policy?buildWithPaths(files,opts,extra.map(path=>input(path)),policy):
    state?buildWithState(files,opts,extra.map(path=>input(path))):build(files,opts);
  return run(local,op,side,id,fields);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(await main(process.argv.slice(2)))}
  catch{console.error('INCOMPLETE. Recheck independent inputs, prospective round, role and peer response.');process.exitCode=2}
}
