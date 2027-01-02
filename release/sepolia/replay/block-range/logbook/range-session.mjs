// All commands are local. Share only the stage-specific private packets,
// using separate pre-existing channels. No URLs or wallet material.
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {one,pin,privateDir,put,bytes,encode} from './range-reader.mjs';
import {digest} from './custody-visit.mjs';
import {retainAttempt,reviewAttempts} from './range-progress.mjs';
import {profile,context,asymmetric,same,fields,attend,reopen,stages as names,stage as append,recordPin,audit,mine,answer,reveal} from './range-pair.mjs';

const room=fileURLToPath(new URL('range-room.py',import.meta.url));
const random=()=>randomBytes(32).toString('hex');
export function bootDigest(raw){
  need(typeof raw==='string'&&raw.length===37&&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\n$/.test(raw)&&
    /[1-9a-f]/.test(raw),'guest boot record');
  return digest('trial guest',raw);
}
const boot=()=>bootDigest(readFileSync('/proc/sys/kernel/random/boot_id','utf8'));
const packet=(s,max=16384)=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(s),max);
function read(path){
  const b=one(path,16384),o=packet(b);
  need(b.equals(encode(o)),'changed private packet');
  return o;
}
function save(path,o){
  put(path,encode(o));need(same(o,read(path)),'private write');
}
function counter(n){
  need(typeof n==='string'&&/^[1-9][0-9]{0,7}$/.test(n),'counter');
  return Number(n);
}
function observed(warn,stage,mode,rev,dir,n,round,ref,bound,...args){
  const itinerary=asymmetric(mode)?pin(args.shift()):undefined;
  const plan=context(mode,rev,counter(n),pin(round),pin(ref),itinerary);
  privateDir(dir);
  if(stage==='review'){
    need(counter(bound)<=86400000,'local bound');
    return reviewAttempts(dir,plan,args,read,warn);
  }
  const idx=names.indexOf(stage);
  need(idx>=0&&args.length===[2,4,3,2,4,4][idx],'witness command');
  const prior=idx?audit(read(args.shift()),plan,pin(args.shift()),names[idx-1]):[];
  const data=stage==='compare'?retainAttempt(dir,prior,args,read,warn):
    idx===3?random():idx===2?pin(args[0]):args.map(read);
  const row=append(prior,plan,Date.now(),counter(bound),data);
  const all=audit([...prior,row],plan,recordPin(row),stage);
  save(join(dir,stage+'.json'),all);
  put(join(dir,stage+'.pin'),Buffer.from(recordPin(row)+'\n'));
  return stage;
}

function isolated(mode,args,dir,policy){
  mkdirSync(dir,{mode:0o700});
  // Read a spelling only after the isolated whole-book replay succeeds.
  const input=mode==='one'?selection()+'\n':'';
  const {linked,paired,prefix}=policy;
  const res=spawnSync('python3',['-I','-B',room,prefix+mode,
    ...args.slice(0,7),dir,...args.slice(7)],{
    input,env:{PATH:process.env.PATH},maxBuffer:8192,timeout:930000,killSignal:'SIGKILL'});
  need(res.status===0&&!res.signal&&res.stderr.length===0,'isolated reader');
  const report=packet(res.stdout,4096);
  need(report.transactionAssociation===linked&&report.transactionReplay===false&&
    (!linked||report.signaturesChecked===report.receiptCount&&report.bodyBlocks===report.blocks)&&
    report.positiveFiveComponentTransfers>0&&report.terminalValuesCompared===true&&
    report.independentCustody===false&&report.eligibleForWitness===false,
    'checked trial with a funded transfer required');
  if(paired){
    const n=counter(args[0]);
    need(report.blocks===n&&same(report.checkedStorageHeights,n===12?[11,12]:[97,170])&&
      report.storagePolicy===(prefix.startsWith('legacy-')?'legacy-zero':'paths')&&
      report.originalComparisonViews===n-4&&report.scope!=='DERIVED_PRACTICE_ONLY','both heights');
  }
  if(mode==='check'||mode==='restore')return report;
  const value=packet(one(join(dir,'private.json'),1<<20),1<<20);
  need(same(value.report,report),'inconsistent private report');
  return value;
}
// A replacement machine has none of the prior room's private outputs.
// First compare a regenerated receipt against the independently kept hash.
// Only after the full book is checked may the selector read local stdin.
export function replacement(inputs,dir,mode){
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal),
    'isolated replacement only');
  const policy=profile(mode,counter(inputs[0]));
  need(inputs.length===(policy.linked?10:7),'ordinary inputs');
  privateDir(dir);
  need(!readdirSync(dir).length,'fresh replacement directory');
  const prior=pin(inputs[6]),receipt=join(dir,'recheck','receipt');
  const result=isolated('restore',inputs,join(dir,'recheck'),policy);
  const confirm=()=>need(bytes(one(receipt,1024))===prior&&pin(inputs[6])===prior,
    'receipt not retained before loss');
  confirm();
  const args=inputs.with(6,receipt);
  const book=isolated('time-all',args,join(dir,'complete'),policy);
  need(same(result,book.report)&&
    (policy.practice||result.scope!=='DERIVED_PRACTICE_ONLY'),'missing full book');
  confirm();
  const local=isolated('one',args,join(dir,'selected'),policy);
  confirm();
  const blockTimes=packet(one(join(dir,'complete','block-times.json'),128<<10),128<<10);
  need(Array.isArray(blockTimes)&&blockTimes.length===book.report.blocks,'missing block times');
  return {book,local,blockTimes};
}
function holder(op,mode,rev,who,dir,...args){
  privateDir(dir);
  const checked=op==='check-freeze'||op==='open-checked';
  need((checked||['arrive','restart','hold','open'].includes(op))&&['a','b'].includes(who),'holder command');
  const policy=profile(mode,counter(args[0]));
  // Linked readers carry three extra archive inputs before any stage
  // records. Never reuse the fixed offsets of the unlinked reader.
  const count=policy.linked?10:7;
  const records=checked?3:['hold','open'].includes(op)?2:0;
  need(args.length===count+records,'holder inputs');
  const inputs=args.slice(0,count);
  const [height,,,round,ref,,receipt]=inputs;
  const h=k=>join(dir,k);
  const plan=context(mode,rev,counter(height),pin(round),pin(ref));
  const seal=bytes(one(receipt,1024));
  const current=boot();
  const verify=()=>{
    need(seal===bytes(one(receipt,1024))&&
      context(mode,rev,counter(height),pin(round),pin(ref))===plan,'plan changed');
  };
  if(op==='arrive'){
    need(!readdirSync(dir).length,'empty private station');
    isolated('check',inputs,h('before'),policy);
    verify();
    const secret=random(),card=attend(plan,who,seal,secret,current);
    save(h('private.json'),{secret,boot:current,card});
    save(h('arrival.json'),card);
    return op;
  }
  const p=read(h('private.json'));
  fields(p,'secret boot card');
  const card=reopen(plan,who,seal,p.secret,p.boot,current,mode);
  need(same(card.arrival,p.card)&&same(card.arrival,read(h('arrival.json'))),'arrival');
  if(op==='restart'){
    isolated('check',inputs,h('after'),policy);
    verify();save(h('check-in.json'),card);
    return op;
  }
  need(same(card,read(h('check-in.json'))),'readiness changed');
  const rows=audit(read(args[count]),plan,pin(args[count+1]),op==='hold'?'challenge':'freeze');
  mine(rows,card);
  if(op==='hold'){
    const book=isolated('all',inputs,h('complete'),policy);
    const local=isolated('one',inputs,h('selected'),policy);
    verify();
    const value=answer(rows,card,book,local,random());
    save(h('answer.private.json'),value);
    save(h('sealed.json'),value.held);
    return op;
  }
  const local=read(h('answer.private.json'));
  need(same(local.held,read(h('sealed.json'))),'changed frozen answer');
  verify();
  // The second copy must come through an independent route. Checking
  // two files can reject a split view but cannot authenticate their source.
  if(checked)need(args[count+1]!==args[count+2]&&pin(args[count+2])===recordPin(rows[4]),
    'separate freeze record');
  const opening=reveal(rows,card,local);
  if(op==='check-freeze')return op;
  save(h('opening.json'),opening);
  return op;
}

export function ceremony([role,...args],warn=()=>{}){
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal),
    'disconnect for this comparison');
  process.umask(0o077);
  need(role==='holder'||role==='witness','role');
  const event=role==='witness'?observed(warn,...args):holder(...args);
  return {scope:'LOCAL_RANGE_COMPARISON_ONLY',mode:args[1],event,
    privateCommitmentsMatched:event==='compare'||event==='review-log'?2:0,
    independentCustody:false,builderOutageProved:false,initialTrustEstablished:false,
    authenticatedClock:false,eligibleForWitness:false,signingEnabled:false,
    publicTransactions:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  let check=false;
  try{privateResult(ceremony(process.argv.slice(2),()=>{check=true}))}
  catch{
    console.error('INCOMPLETE. Stop and check the ordered private records, reboot, time bounds and isolated replay.');
    process.exitCode=2;
  }finally{
    if(check)console.error('PRIVATE REVIEW. Preserve the earlier notes. Check their consistency and remaining capacity locally.');
  }
}
