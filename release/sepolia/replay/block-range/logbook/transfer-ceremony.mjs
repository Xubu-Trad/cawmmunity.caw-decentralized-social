// A station reopens its own original data on every step. Only the outside
// reference and two small pre-outage commitments need to cross machines.
// No selector, provider endpoint, signing or credential argument exists.
import {readFileSync,statfsSync,lstatSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {dirname} from 'node:path';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {one,put,pin,bytes,encode,privateDir} from './range-reader.mjs';
import {reopenTransfers,isolated,separate} from './transfer-station.mjs';
import {render} from './reading.mjs';
import {witness,transferIssue} from './custody-witness.mjs';
import {edges,visitContext,bootMark,prepareVisit,arrival,response} from './transfer-visit.mjs';

function boot(context){
  const id=readFileSync('/proc/sys/kernel/random/boot_id','ascii').trim();
  need(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id),'Linux boot marker');
  return bootMark(context,id);
}
function write(out,data){
  const content=encode(data);
  put(out,content);
  need(content.equals(one(out,4096)),'retained stage');
}
function holder([stage,run,revision,side,session,...args]){
  const counts={before:9,arrive:11,answer:13,page:14};
  need(Object.hasOwn(counts,stage)&&args.length===counts[stage],'holder input count');
  const out=args.pop();
  separate([session,...args,out]);
  const [previous,prior,history,issued,final]=args.slice(8);
  const files=args.slice(0,8);
  if(run==='observed')for(const f of [session,...args,dirname(out)]){
    need(!/^\/(tmp|var\/tmp|run|dev\/shm)(\/|$)/.test(f)&&
      ![0x01021994,0x858458f6].includes(statfsSync(f).type),'temporary holder data');
  }
  const {observation,original,supplement,result}=reopenTransfers(files);
  const context=visitContext(run,revision,pin(session),observation);
  const build=marker=>prepareVisit(side,context,original,supplement,marker,result);
  if(stage==='before')write(out,build(boot(context)));
  else{
    const held=one(previous,4096);
    need(bytes(held)===pin(prior),'exact pre-restart receipt');
    // Reconstruct rather than accepting any asserted account fields.
    const marker=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(held),4096).boot;
    const pre=build(marker);
    need(held.equals(encode(pre)),'different records since commitment');
    if(stage==='arrive')write(out,arrival(run,pre,boot(context)));
    else{
      const {lock,challenge}=transferIssue(history,pin(issued));
      const agreed=lock.pair[side==='a'?0:1];
      need(lock.context===context&&lock.run===run&&lock.revision===revision&&
        encode(agreed.pre).equals(held),'unwitnessed holder or changed exercise');
      const local=response(agreed,challenge,result);
      if(stage==='answer')write(out,local);
      else{
        // No selected name, spelling digest or private page on the witness
        // side. Consume stdin only after the full log and OUR answer match.
        const audited=transferIssue(history,pin(issued),pin(final));
        const actual=audited.reports[side==='a'?0:1];
        need(encode(local).equals(encode(actual)),'own post-outage result missing');
        const {view,blockTimes}=result.page(selection);
        put(out,render(view,blockTimes));
      }
    }
  }
  return {scope:'LOCAL_TRANSFER_HOLDER_ONLY',stage,requiresSeparateWitness:true,
    nameRequested:stage==='page',selectorSentToProvider:false,independentCustody:false,release:false};
}
// Read pins from private files. Intermediate receipts are never displayed
// on stdout. Preserve the separately checked digest of every stage.
export function visit(args){
  isolated();
  const [stage,dir,prev,margin,...rest]=args;
  if(['before','arrive','answer','page'].includes(stage))return holder(args);
  if(stage==='audit'){
    need(args.length===3,'audit arguments');
    separate([dir,prev]);
    const answer=witness(['audit',dir,pin(prev)]);
    need(answer.policy===edges,'different exercise');
    return answer;
  }
  const lens={lock:9,arm:2,stopped:2,issue:1,review:3};
  need(Object.hasOwn(lens,stage)&&rest.length===lens[stage],'witness inputs');
  const out=rest.pop();
  let parameters;
  if(stage==='lock'){
    need(prev==='-','first step');
    const [run,revision,session,card,a,b,left,right]=rest;
    separate([dir,session,card,a,b,left,right,out]);
    parameters=[run,revision,edges,pin(session),pin(card),pin(a),pin(b),'both-before-restart',left,right];
  }else{
    separate([dir,prev,...(stage==='review'?rest:[]),out]);
    parameters=rest;
  }
  privateDir(dirname(out));
  need(!lstatSync(out,{throwIfNoEntry:false}),'existing stage digest');
  const result=witness([stage,dir,stage==='lock'?'-':pin(prev),margin,...parameters],undefined,edges);
  const stamp=Buffer.from((result.nextPin??result.finalPin)+'\n');
  put(out,stamp);
  need(stamp.equals(one(out,65)),'stage digest');
  return result.comparison??{scope:'PRIVATE_WITNESS_STEP_ONLY',stage,retainDigestSeparately:true,release:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(visit(process.argv.slice(2)))}catch{
    console.error('INCOMPLETE. Check both pre-outage receipts, restarts, ordered stages, time bounds and separate pins. Keep all records.');
    process.exitCode=2;
  }
}
