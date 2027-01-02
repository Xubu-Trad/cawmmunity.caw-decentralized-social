// Offline mixed-format holder. The witness uses range-session.mjs
// and range-window.mjs with the identical mixed-* mode and terminal point.
import {randomBytes} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {settings,openParts,encode,pin,put,one,privateDir} from './range-reader.mjs';
import {manifest,mixed} from './mixed-reader.mjs';
import {levelsOf,different,exact} from './segment-files.mjs';
import {bootDigest} from './range-session.mjs';
import {attend,reopen,audit,mine,reveal,same,fields,stages,asymmetric} from './range-pair.mjs';
import {issue,corroborate,mixedReceipt} from './replacement-core.mjs';
import {render} from './reading.mjs';

const random=()=>randomBytes(32).toString('hex');
const boot=()=>bootDigest(readFileSync('/proc/sys/kernel/random/boot_id','utf8'));
function isolate(){
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal),
    'disconnected Linux room');
}
function read(path){
  const raw=one(path,16384);
  const obj=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),16384);
  need(encode(obj).equals(raw),'packet bytes');
  return obj;
}
function write(path,obj){
  put(path,encode(obj));
  need(same(read(path),obj),'private packet readback');
}
export function route(levels,points){
  const cuts=levelsOf(levels);
  exact(points,['parent','roles.json',...cuts.flatMap(n=>[n+'.round',n+'.ref'])]);
  return cuts.map(n=>({
    settings:settings(n,join(points,'parent'),join(points,'roles.json')),
    round:pin(join(points,n+'.round')),reference:pin(join(points,n+'.ref'))
  }));
}

function group(folder,names){
  exact(folder,names.map(k=>k+'.pin'));
  return names.map(k=>pin(join(folder,k+'.pin')));
}
function answers(folder){
  const [witness,a,b]=group(folder,['witness','a','b']);
  return {witness,a,b};
}
// Prepare these private checks after comparison. Use a different copy
// of the six pins and a separate source for each of the three tickets.
function ticket(levels,points,last,mode,revision,role,agreed,six,...more){
  need(asymmetric(mode)&&['a','b','witness','bundle'].includes(role)&&
    more.length===('ab'.includes(role)?3:2),'ticket operation');
  different([points,last,agreed,six,...more]);
  const files=()=>{
    const list=route(levels,points),reference=pin(last),itinerary=pin(agreed);
    need(manifest(list,reference)===itinerary,'different comparison');
    const {settings,round}=list.at(-1);
    return {mode,revision,height:settings.end,round,reference,itinerary,pins:group(six,stages)};
  };
  const value=x=>role==='witness'?issue(x,read(more[0])):role==='bundle'?
    mixedReceipt(x,answers(more[0])):corroborate(x,read(more[1]),role,read(more[0]));
  const x=files(),saved=value(x),out=more.at(-1);
  isolate();
  need(same(x,files())&&saved===value(x),'ticket inputs changed');
  put(out,Buffer.from(saved+'\n'));
  need(pin(out)===saved,'ticket readback');
  return {scope:'PRIVATE_MIXED_COMPARISON_ONLY',event:'ticket',role,
    independentCustody:false,builderOutageProved:false,selectedNameRequested:false,release:false};
}

export function station(args){
  process.umask(0o077);
  isolate();
  const [step,levels,points,last,...more]=args;
  if(step==='itinerary'){
    need(more.length===1,'observer path');
    const [output]=more;
    different([points,last,output]);
    privateDir(dirname(output));
    const list=route(levels,points);
    const id=manifest(list,pin(last));
    put(output,Buffer.from(id+'\n'));
    need(pin(output)===id,'observer write failed');
    return {scope:'LOCAL_STOP_LIST_ONLY',stops:list.length,authenticatedOrigin:false,release:false};
  }
  if(step==='ticket')return ticket(levels,points,last,...more);
  const [mode,revision,who,agreed,folder,record,retained,dir,...log]=more;
  // Both checked commands start with a sealed station. Neither trusts
  // the success of an earlier check or adds a new witness stage.
  const checked=step==='check-freeze'||step==='open-checked';
  const started=checked?3:['arrive','restart','hold','open','check'].indexOf(step);
  const cold=step==='restore';
  need((cold||started>=0)&&log.length===(cold||checked?3:started>=2?2:0)&&['a','b'].includes(who),'holder operation');
  different([points,last,agreed,folder,record,retained,dir,...log]);
  const planFiles=['private.json','arrival.json','ready.json','commit.private.json',
    'sealed.json','opening.json'];
  const inventory=()=>exact(dir,planFiles.slice(0,cold?0:[0,2,3,5,6][started]));
  inventory();
  const entries=route(levels,points);
  const latest=pin(last),expected=pin(agreed),receiptPin=pin(retained);
  need(manifest(entries,latest)===expected,'different independently held stops');
  let ordinary;
  if(who==='a')ordinary=openParts(folder);
  else{
    exact(folder,levelsOf(levels));
    let size=0;
    for(const item of entries){
      item.held=openParts(join(folder,String(item.settings.end)));
      for(const raw of item.held)size+=raw.length;
      need(size<=64<<20,'interval budget');
    }
  }
  const originalReceipt=one(record,8192);
  const account=mixed({mode,revision,who,points:entries,latest,expected,
    ordinary,original:originalReceipt,receiptPin});
  const {plan,seal,summary}=account;
  const now=boot(),path=k=>join(dir,k);
  const unchanged=()=>{
    isolate();inventory();
    need(boot()===now&&receiptPin===pin(retained)&&pin(last)===latest&&
      pin(agreed)===expected&&manifest(route(levels,points),latest)===expected,'station inputs changed');
  };
  const outcome={...summary,event:step};
  if(cold){
    const outside=()=>[group(log[0],stages),answers(log[1]),pin(log[2])];
    const values=outside();
    const journal=account.restore(...values,selection);
    const html=render(journal,account.blockTimes);
    unchanged();
    need(same(values,outside())&&one(record,8192).equals(originalReceipt),
      'recovery inputs changed');
    need(html.length<=2<<20,'output budget');
    const page=path('private.html');
    put(page,html);
    need(one(page,2<<20).equals(html),'private reading readback');
    return {...outcome,selectedNameRequested:true,compared:true,signingAuthorityRecovered:false};
  }
  if(step==='arrive'){
    const secret=random(),arrival=attend(plan,who,seal,secret,now);
    unchanged();
    write(path('private.json'),{secret,boot:now,arrival});
    write(path('arrival.json'),arrival);
    return outcome;
  }
  const saved=read(path('private.json'));
  fields(saved,'secret boot arrival');
  const ready=reopen(plan,who,seal,saved.secret,saved.boot,now,mode.slice(6));
  need(same(ready.arrival,saved.arrival)&&same(read(path('arrival.json')),saved.arrival),'arrival changed');
  if(step==='restart'){
    unchanged();write(path('ready.json'),ready);
    return outcome;
  }
  need(same(ready,read(path('ready.json'))),'station changed after restart');
  const outside=pin(log[1]);
  const rows=audit(read(log[0]),plan,outside,['challenge','freeze','compare'][started-2]);
  const index=mine(rows,ready);
  // audit has bound outside to this log, both seals, revision and itinerary.
  // Distinct files cannot establish who actually retained either reference.
  const second=()=>{
    if(!checked)return;
    const [a,b]=log.slice(1).map(p=>lstatSync(p,{bigint:true}));
    need((a.dev!==b.dev||a.ino!==b.ino)&&pin(log[2])===outside,'separate freeze record');
  };
  second();
  const finish=()=>{
    unchanged();
    need(pin(log[1])===outside&&same(read(log[0]),rows),'witness changed');
    second();
  };
  if(step==='hold'){
    const value=account.hold(rows,outside,ready,selection,random());
    finish();
    write(path('commit.private.json'),value);write(path('sealed.json'),value.held);
    return {...outcome,selectedNameRequested:true};
  }
  const value=read(path('commit.private.json'));
  need(same(read(path('sealed.json')),value.held),'local commitment changed');
  const opening=reveal(rows.slice(0,5),ready,value);
  finish();
  if(step==='check'){
    need(same(opening,read(path('opening.json')))&&
      same(rows[5].data[index],opening),'observed opening differs');
    return {...outcome,compared:true};
  }
  // The legacy 'open' remains available to replay historical fixtures.
  // Never fall back to it after a checked refusal.
  const openingWritten=step!=='check-freeze';
  if(openingWritten)write(path('opening.json'),opening);
  return {...outcome,compared:false,secondFreezePinChecked:checked,openingWritten};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(station(process.argv.slice(2)))}
  catch{
    console.error('INCOMPLETE. Keep the first failure and the original files. Check the outside points, backup, reboot and stage.');
    process.exitCode=2;
  }
}
