// Keep following independent signed observations after a seven-point recovery.
// External pins, never a stored report, determine which history to continue.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {inputs,pairedContext,pairCheck} from './bridge.mjs';
import {derive,next} from './advance.mjs';
import {provePair} from './window.mjs';
import {route,executionChoice} from './route.mjs';
import {run as observe,verify} from './witness.mjs';
import {snapshot} from '../independent/acquire.mjs';

const now=()=>Math.floor(Date.now()/1000);
const stamp=s=>1655733600+12*s;
const save=(p,b)=>writeFileSync(p,b,{flag:'wx',flush:true,mode:0o600});
const max=16;
const digest=d=>typeof d==='string'&&/^[0-9a-f]{64}$/.test(d);

export function parse(argv){
  const [mode,total,policy,...args]=argv;
  assert(['--online','verify','current'].includes(mode)&&policy==='tenderly','mode and route');
  const online=mode==='--online',fresh=online?args.shift():null;
  assert(typeof total==='string'&&/^[1-9][0-9]?$/.test(total)&&+total>7&&+total<=max,'outside count');
  const base=['verify',policy,...args.splice(0,20)];
  const boot=inputs(base);
  assert(args.length===3*(+total-7-Number(online)),'exact retained suffix');
  const previous=new Set(boot.digests);
  const seen=new Set([...([2,4,6,9,12].map(i=>boot.old[i])),boot.gap,boot.folder].map(p=>resolve(p)));
  const steps=[];
  for(let i=8;i<=+total;i++){
    const obtain=online&&i===+total;
    const [dir,pin,storage]=obtain?[fresh]:args.splice(0,3);
    assert(typeof dir==='string'&&dir&&!seen.has(resolve(dir)),'unique directory');
    seen.add(resolve(dir));
    if(!obtain)for(const d of [pin,storage]){
      assert(digest(d)&&!previous.has(d),'different fingerprints');
      previous.add(d);
    }
    steps.push({i,dir,pin,storage,obtain});
  }
  return {base,steps,history:boot.history,mode,total:+total,previous};
}

// Even a fresh capture must join the precise signed head. The checkpoint
// endorsed by the services may be earlier, so compare both identities.
export function edge(prior,choice,head,window,mode,at){
  next(prior,choice,head);
  pairCheck(prior,window,mode,at);
  assert(Number.isSafeInteger(head.signatureSlot)&&Number.isSafeInteger(head.signedSlot)&&
    Number.isSafeInteger(head.checkpoint)&&head.signatureSlot>head.signedSlot&&
    head.signedSlot>=head.checkpoint&&head.signedSlot%32===0&&head.checkpoint%32===0&&
    head.verifiedAncestry===true&&head.signaturesAgree===true&&
    head.priorRoute.length===2&&head.priorRoute[0]===head.execution&&
    window.checkpoint===head.fingerprint&&window.slot===head.checkpoint&&
    window.header===head.parentHash&&window.height===head.execution&&
    window.child===choice.child&&window.observedAt>=head.observedAt&&
    window.observedAt-stamp(head.checkpoint)<=3600&&
    window.providers.length===2&&
    window.providers.every((v,j)=>v===route(2,2).providers[j]),'state and signed observation differ');
  const from=Math.floor(prior.signedSlot/8192),to=Math.floor(head.signatureSlot/8192);
  assert(to>=from&&to-from<=4&&head.rotations.length===to-from&&
    head.rotations.every((v,i)=>v.from===from+i&&v.to===from+i+1),'rotation interval');
}

export function reading(result,at){
  const last=result.latest;
  assert(result.schema==='caw/sepolia/continued/1'&&result.network===11155111&&
    result.checkpoints===result.additional.length+7&&result.additional.length>0&&
    result.additional.at(-1).proof===last.proofSha256&&last.proofs===4&&
    last.readersAgree===true&&last.scope===result.scope,'paired result');
  const age=at-stamp(last.slot);
  assert(Number.isSafeInteger(at)&&age>=0&&at>=last.observedAt&&
    (result.scope==='HISTORICAL_ONLY'||(result.scope==='RECENT_RELATIVE_TO_CALLER_ROOT'&&age<=3600)),
    'out of date');
  return {height:last.height,hash:last.header,timestamp:stamp(last.slot)-12,stateRoot:last.stateRoot};
}

// Verify the prefix once. Capture the penultimate state only inside
// this traversal, before the last segment, never from a saved report.
export function resume(argv){return replay(argv,false)}
export function successive(argv){return replay(argv,true)}
// A later catch-up can only extend a freshly verified full prefix. Its
// private context never comes from a summary of an earlier run.
export function checkedPrefix(argv){
  assert(argv[0]==='verify','historical prefix required');
  return replay(argv,false,true);
}
async function replay(argv,pair,contextOnly=false){
  const {base,steps,history,mode,total,previous}=parse(argv);
  if(pair)assert(total>=9&&mode!=='--online','two retained steps');
  const context=await pairedContext(base);
  const {original,report}=context;
  let {last,lastPath}=context;
  assert(report.checkpoints===7&&report.paired&&report.latest.checkpoint===last.fingerprint&&
    report.latest.slot===last.checkpoint&&last.signaturesAgree&&last.verifiedAncestry);
  const first=last.fingerprint;
  const additional=[];
  let latest,prefix;
  const work=mkdtempDisposableSync(join(tmpdir(),'caw-continued-'));
  try{
    function result(){
      const value={schema:'caw/sepolia/continued/1',network:11155111,scope:latest.scope,
        checkpoints:7+additional.length,seventh:first,seventhProof:report.latest.proofSha256,
        seventhHeader:{slot:report.latest.slot,height:report.latest.height,
          hash:report.latest.header,stateRoot:report.latest.stateRoot},additional:[...additional],latest,
        initialTrustEstablished:false,independentCustody:false,offlineProofOfTLS:false,
        distinctOperatorsProved:false,fundedDeployment:false,signingEnabled:false,publicTransactions:false};
      reading(value,now());
      return value;
    }
    for(const {i,dir,pin,storage,obtain} of steps){
      const intent=i===total?mode:'verify';
      // Regenerate network settings from a local operator choice. A source
      // named in a response has no authority to change our endpoints.
      const choice=executionChoice(derive(original,last,lastPath),2,2);
      const bytes=Buffer.from(JSON.stringify(choice)+'\n');
      const p=join(work.path,String(i)+'.json');
      save(p,bytes);
      const file=join(dir,'choice.json'),folder=join(dir,'checkpoint');
      if(obtain){
        const at=now();
        assert(at>=last.observedAt&&at-stamp(last.signedSlot)<8191*12,'outside single window');
        mkdirSync(dir,{mode:0o700});
      }else assert(snapshot(file,4096).equals(bytes),'different derived policy');
      const current=obtain?await observe(['--online',p,history,folder]):
        await verify(folder,p,history,pin,intent==='current');
      next(last,choice,current);
      latest=await provePair(intent,dir,[last,current],route(2,2),storage);
      edge(last,choice,current,latest,intent,now());
      if(obtain){
        for(const d of [current.fingerprint,latest.proofSha256]){
          assert(digest(d)&&!previous.has(d),'repeated fingerprint');
          previous.add(d);
        }
        save(file,bytes);
      }else assert(current.fingerprint===pin&&latest.proofSha256===storage);
      additional.push({index:i,prior:last.fingerprint,priorSignedSlot:last.signedSlot,
        checkpoint:current.fingerprint,slot:current.checkpoint,root:current.beacon,
        signedSlot:current.signedSlot,signedRoot:current.signedRoot,participants:current.participants,
        signatureSlot:current.signatureSlot,rotations:current.rotations.length,
        gethPeriods:current.geth.periods,proof:latest.proofSha256,observedAt:latest.observedAt});
      if(pair&&i===total-1)prefix=result();
      last=current;
      lastPath=folder;
    }
    if(contextOnly)return {report:result(),last,lastPath,original};
    return pair?[prefix,result()]:result();
  }finally{work.remove()}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  resume(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{
    const msg=e.code==='ERR_ASSERTION'?String(e.message).split('\n')[0].slice(0,90):
      'Inspect local pins, source coverage and time. Do not use a partial folder.';
    console.error('INCOMPLETE. '+msg);
    process.exitCode=1;
  });
}
