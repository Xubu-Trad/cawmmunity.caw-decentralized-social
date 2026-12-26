// Offline only. No host names or identifiers in command arguments. A new
// station checks three private values without possessing the old answers.
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {one,put,pin,encode,settings} from './range-reader.mjs';
import {profile,same,context} from './range-pair.mjs';
import {replacement} from './range-session.mjs';
import {render} from './reading.mjs';
import {issue,corroborate,checkSources,restoredJournal} from './replacement-core.mjs';

function record(path){
  const raw=one(path,16384);
  const value=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),16384);
  need(raw.equals(encode(value)),'original record bytes');
  return value;
}
function values(files){
  const [witness,a,b]=files.map(pin);
  return {witness,a,b};
}
export function run([op,mode,revision,n,round,reference,...args]){
  process.umask(0o077);
  const offline=()=>need(process.platform==='linux'&&
    Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated Linux guest');
  offline();
  need(['witness','a','b','restore'].includes(op)&&/^[1-9][0-9]{0,3}$/.test(n),'local operation');
  const files=args.splice(0,6),height=Number(n);
  const plan=()=>({mode,revision,height,round:pin(round),reference:pin(reference),pins:files.map(pin)});
  const x=plan(),policy=profile(mode,height);
  context(mode,revision,height,x.round,x.reference);
  const check=()=>{offline();need(same(plan(),x),'comparison pins changed')};
  if(op!=='restore'){
    need(args.length===(op==='witness'?2:3),'witness or holder inputs');
    const [history,own]=args;
    const value=op==='witness'?issue(x,record(history)):
      corroborate(x,record(own),op,record(history));
    check();
    put(args.at(-1),Buffer.from(value+'\n'));
    need(pin(args.at(-1))===value,'private receipt readback');
  }else{
    need(args.length===(policy.linked?11:8),'replacement archive fields');
    const match=args.splice(0,3),expected=values(match);
    checkSources(x,expected);
    const [parent,roles,archive,saved,dir,...extra]=args;
    const opts=settings(n,parent,roles);
    const {book,local,blockTimes}=replacement([n,parent,roles,round,reference,archive,saved,...extra],dir,mode);
    const view=restoredJournal(x,expected,book,local,opts.binding);
    const html=render(view,blockTimes);
    check();
    need(same(values(match),expected)&&same(settings(n,parent,roles),opts),'inputs changed');
    put(join(dir,'private.html'),html);
  }
  return {scope:'PRIVATE_COMPARISON_ONLY',event:op,practice:policy.practice,
    sameRecordedAnswers:op==='restore',independentCustody:false,eligibleForWitness:false,
    builderOutageProved:false,initialTrustEstablished:false,signingEnabled:false,
    publicTransactions:false,signingAuthorityRecovered:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(run(process.argv.slice(2)))}
  catch{
    console.error('INCOMPLETE. Keep the original files, separate values and first failure private. No fallback.');
    process.exitCode=2;
  }
}
