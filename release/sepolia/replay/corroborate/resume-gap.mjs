// Reopen an already paired journal, recover across missed committee
// periods, then require a NEW paired observation. A linked gap alone
// cannot serve as the latest state or provide an independent trust root.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkedPrefix,parse,edge} from './continue.mjs';
import {derive} from './advance.mjs';
import {executionChoice,route} from './route.mjs';
import {mayCollect,gapCheck} from './bridge.mjs';
import {run as observe,verify} from './witness.mjs';
import {provePair} from './window.mjs';
import {snapshot} from '../independent/acquire.mjs';

const stamp=slot=>1655733600+12*slot;
const clock=()=>Math.floor(Date.now()/1000);
const pin=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const put=(file,data)=>writeFileSync(file,data,{mode:0o600,flag:'wx',flush:true});
const disabled={initialTrustEstablished:false,independentCustody:false,
  distinctOperatorsProved:false,offlineProofOfTLS:false,fundedDeployment:false,
  signingEnabled:false,publicTransactions:false};
const bounds=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;

// MODE [NEW] GAP PIN [NEXT PIN STORAGE]... -- verify COUNT tenderly ...
// --gap takes just NEW before the separator. --pair appends to a retained
// gap and zero to three *fully paired* steps. No implicit latest pointer.
export function options(argv){
  const cut=argv.indexOf('--');
  assert(cut>0&&argv.lastIndexOf('--')===cut,'one retained prefix');
  const prefix=argv.slice(cut+1);
  assert(prefix[0]==='verify','verify the retained prefix offline');
  const base=parse(prefix);
  const args=argv.slice(0,cut),mode=args.shift();
  assert(['verify','current','--gap','--pair'].includes(mode),'mode');
  const online=mode.startsWith('--'),newDir=online?args.shift():null;
  const old=mode==='--gap';
  const count=old?0:(args.length-2)/3+Number(online);
  assert(old?args.length===0:bounds(count,1,4),'one gap and one to four paired steps');
  const dirs=new Set(base.steps.map(s=>resolve(s.dir)));
  for(const i of [4,6,8,11,14,17,19])dirs.add(resolve(base.base[i]));
  const pins=new Set(base.previous);
  function step(fresh,gap=false){
    const dir=fresh?newDir:args.shift();
    assert(typeof dir==='string'&&dir.length&&dir.trim()===dir&&!dirs.has(resolve(dir)),
      'distinct observation folder');
    dirs.add(resolve(dir));
    const out={dir,fresh,gap};
    if(!fresh){
      out.fingerprint=args.shift();
      distinct(pins,out.fingerprint);
      if(!gap){out.proof=args.shift();distinct(pins,out.proof)}
    }
    return out;
  }
  const gap=step(old,true),pairs=[];
  for(let n=1;n<=count;n++)pairs.push(step(online&&n===count));
  assert(args.length===0);
  return {prefix,mode,previous:base.total,history:base.history,gap,pairs,pins};
}
function distinct(pins,p){
  assert(pin(p)&&!pins.has(p),'reused or invalid outside fingerprint');
  pins.add(p);
}
export function contiguous(old,item,at,gap){
  assert(item.verifiedAncestry===true&&item.signaturesAgree===true&&
    item.geth.start===old.geth.start&&item.geth.root===old.geth.root&&
    item.geth.periods>=old.geth.periods&&
    item.geth.periods===Math.floor(item.signatureSlot/8192)-Math.floor(item.geth.start/8192)&&
    item.signatureSlot>old.signatureSlot&&item.signedSlot>old.signedSlot&&
    item.checkpoint>old.signedSlot&&item.observedAt>old.observedAt&&
    item.observedAt<=at&&item.observedAt>=stamp(item.checkpoint)&&
    item.signatureSlot>item.signedSlot&&item.signedSlot>=item.checkpoint&&
    stamp(item.signatureSlot)<=at&&item.prior.root===old.signedRoot&&
    item.prior.slot===old.signedSlot,'non-contiguous signed history');
  // Check this on retained as well as live samples. Time since the previous
  // signed epoch matters even if a provider still serves its proof.
  if(gap)mayCollect(old.signedSlot,old.observedAt,item.observedAt);
  else assert(item.observedAt-stamp(old.signedSlot)<8191*12,'late paired sample');
}
export function finish(latest,at,current){
  assert(latest&&latest.proofs===4&&latest.readersAgree===true&&
    Number.isSafeInteger(at)&&Number.isSafeInteger(latest.observedAt)&&
    latest.observedAt<=at&&latest.observedAt>=stamp(latest.slot)&&
    latest.scope===(current?'RECENT_RELATIVE_TO_CALLER_ROOT':'HISTORICAL_ONLY')&&
    (!current||bounds(at-stamp(latest.slot),0,1800)),'stale or unpaired endpoint');
}
function summary(row){
  return {pin:row.fingerprint,slot:row.checkpoint,observedAt:row.observedAt,
    signedSlot:row.signedSlot,root:row.signedRoot,participants:row.participants,
    signatureSlot:row.signatureSlot,execution:row.execution,route:row.priorRoute,
    rotations:row.rotations.length,fromGeth:row.geth.periods};
}

export async function recover(argv,uncertainty){
  const {prefix,mode,previous,history,gap,pairs,pins}=options(argv);
  if(uncertainty!==undefined)assert(Number.isSafeInteger(uncertainty)&&uncertainty>0&&uncertainty<=60&&
    !gap.fresh&&pairs.every(step=>!step.fresh),'bounded replay requires retained observations');
  const {report,original,...context}=await checkedPrefix(prefix);
  let {last,lastPath}=context;
  assert(report.checkpoints===previous&&report.latest.checkpoint===last.fingerprint&&
    report.latest.readersAgree&&original.execution==='https://rpc.sepolia.ethpandaops.io',
    'archived prefix');
  const start=last.fingerprint;
  const scratch=mkdtempDisposableSync(join(tmpdir(),'caw-suffix-'));
  try{
    let intermediate,latest;
    const checked=[];
    for(const [i,s] of [gap,...pairs].entries()){
      const final=i===pairs.length&&!s.gap;
      const intent=s.fresh?'--online':final&&mode==='current'?'current':'verify';
      const seed=derive(original,last,lastPath);
      const choice=s.gap?seed:executionChoice(seed,2,2);
      const bytes=Buffer.from(JSON.stringify(choice)+'\n');
      const file=join(s.dir,'choice.json'),folder=join(s.dir,'checkpoint');
      const generated=join(scratch.path,i+'.json');
      put(generated,bytes);
      if(s.fresh){
        const at=clock();
        if(s.gap)mayCollect(last.signedSlot,last.observedAt,at);
        else assert(at>=last.observedAt&&at-stamp(last.signedSlot)<8191*12,'outside paired window');
        mkdirSync(s.dir,{mode:0o700});
      }else assert(snapshot(file,4096).equals(bytes),'different source or signed start');
      const item=s.fresh?await observe(['--online',generated,history,folder]):
        await verify(folder,generated,history,s.fingerprint,intent==='current',uncertainty);
      if(s.fresh)distinct(pins,item.fingerprint);
      else assert.equal(item.fingerprint,s.fingerprint);
      contiguous(last,item,clock(),s.gap);
      if(s.gap){
        gapCheck(last,choice,item);
        intermediate=summary(item);
      }else{
        latest=await provePair(intent,s.dir,[last,item],route(2,2),s.proof);
        edge(last,choice,item,latest,intent,clock());
        if(s.fresh)distinct(pins,latest.proofSha256);
        else assert.equal(latest.proofSha256,s.proof);
        checked.push({...summary(item),storage:latest.proofSha256});
      }
      if(s.fresh)put(file,bytes);
      last=item;lastPath=folder;
    }
    const schema='caw/sepolia/reopened-after-gap/1';
    if(!pairs.length)return {schema,network:11155111,scope:'AWAITING_PAIRED_FOLLOWUP',
      previous,start,intermediate,...disabled};
    finish(latest,clock(),mode!=='verify');
    return {schema,network:11155111,scope:latest.scope,previous,start,intermediate,checked,
      checkpoints:previous+1+checked.length,latest,...disabled};
  }finally{scratch.remove()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  recover(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    const detail=e.code==='ERR_ASSERTION'?e.message.split('\n')[0].slice(0,110):
      'Inspect the sources, outside pins, times and retained history.';
    console.error('INCOMPLETE. '+detail);
    process.exitCode=1;
  });
