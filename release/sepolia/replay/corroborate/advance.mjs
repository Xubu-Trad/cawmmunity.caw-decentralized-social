// Reconstruct the new starting point from a previously verified signed tip.
// Only the operator's original choice supplies the network configuration.
// The next directory is always private and new, and never replaces the old one.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {executionChoice,route} from './route.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {verify,run as witness} from './witness.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=x=>Buffer.from(JSON.stringify(x)+'\n');
const pin=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
const save=(name,body)=>writeFileSync(name,body,{flag:'wx',mode:0o600,flush:true});
const genesis=1655733600;
const verifiedLeaf=(dir,digest)=>{
  const data=snapshot(join(dir,'witness.json'),3<<20);
  assert.equal(sha(data),digest,'reopened observation changed');
  return decode(data);
};

export function derive(original,previous,dir){
  const signed=verifiedLeaf(dir,previous.fingerprint);
  const slot=previous.signedSlot,root=previous.signedRoot;
  const n=Number(signed.execution.number);
  assert(previous.verifiedAncestry===true && previous.signaturesAgree===true &&
    Number.isSafeInteger(n) && n>0 && n<2**40-2 && slot>=previous.checkpoint &&
    signed.execution.hash===signed.tip.data.finalized_header.execution_block_hash &&
    Number(signed.execution.timestamp)===genesis+12*(slot-1),'signed base');
  // The newer parent must prove the immediate execution child that names
  // the earlier signed beacon. A skipped adjacent slot stops this profile.
  return {...original,slot,root,child:n+2};
}

export function next(old,expected,tip){
  assert.equal(tip.prior.root,expected.root,'wrong earlier root');
  assert.equal(tip.prior.slot,expected.slot,'wrong earlier slot');
  assert(tip.observedAt>old.observedAt && tip.checkpoint>old.signedSlot &&
    tip.signedSlot>=tip.checkpoint && tip.signatureSlot>old.signatureSlot &&
    tip.priorRoute.at(-1)===expected.child && tip.execution>expected.child+1 &&
    tip.signaturesAgree===true && tip.verifiedAncestry===true,'no signed advance');
}

function row(r){
  const {fingerprint,checkpoint,beacon,execution,parentHash,signedSlot,signedRoot,
    signatureSlot,participants,observedAt,priorRoute,carry,prior}=r;
  return {fingerprint,checkpoint,beacon,execution,parentHash,signedSlot,signedRoot,
    signatureSlot,participants,observedAt,priorRoute,carry,prior,periods:r.geth.periods};
}

// Usage: --online CHOICE HISTORY FRESH BASE SHA [DIR SHA ...]
//        verify|current CHOICE HISTORY BASE SHA DIR SHA [DIR SHA ...]
// BASE is an existing witness directory. DIR is an advance directory.
// Keep each SHA outside the directories. Reports never serve as pins.
export async function advance(argv,alternateFrom){
  return (await checkedAdvance(argv,alternateFrom)).report;
}

// Keep the verified values in process when another reader needs to
// continue. Never deserialize this context from a progress report.
export async function checkedAdvance(argv,alternateFrom){
  const [mode,source,history,...args]=argv;
  assert(['verify','current','--online'].includes(mode) && source && history,'mode and inputs');
  const online=mode==='--online',fresh=online?args.shift():null;
  assert((!online||fresh) && args.length%2===0 && args.length>=(online?2:4) &&
    args.length<=(online?8:10),'one through four advances');
  const total=args.length/2+Number(online);
  if(alternateFrom!==undefined)assert(route(total,alternateFrom).byHash,'unused replacement');
  const pins=new Set();
  for(let i=0;i<args.length;i+=2){
    assert(args[i]&&pin(args[i+1])&&!pins.has(args[i+1]),'each witness needs a distinct outside pin');
    pins.add(args[i+1]);
  }
  const original=decode(snapshot(source,4096));
  const privateDir=mkdtempSync(join(tmpdir(),'caw-reopen-'));
  const created=[],chain=[];
  const temporary=(n,p)=>{
    const file=join(privateDir,String(n)+'.json');
    save(file,bytes(p));created.push(file);
    return file;
  };
  try{
    let previous=null,path=args[0],selection=original;
    for(let i=0;i<args.length;i+=2){
      if(i){
        selection=executionChoice(derive(original,previous,path),chain.length+1,alternateFrom);
        assert(snapshot(join(args[i],'choice.json'),4096).equals(bytes(selection)),'wrong derived choice');
        path=join(args[i],'checkpoint');
      }
      const item=await verify(path,temporary(i,selection),history,args[i+1],mode==='current'&&i+2===args.length);
      if(i)next(previous,selection,item);
      previous=item;
      chain.push(row(item));
    }
    if(online){
      selection=executionChoice(derive(original,previous,path),chain.length+1,alternateFrom);
      const now=Math.floor(Date.now()/1000);
      assert(now>=previous.observedAt && now-(genesis+12*selection.slot)<4*8192*12,
        'outside bounded recovery window');
      mkdirSync(fresh,{mode:0o700});
      const choice=temporary('head',selection);
      const dir=join(fresh,'checkpoint');
      const item=await witness(['--online',choice,history,dir]);
      next(previous,selection,item);
      verifiedLeaf(dir,item.fingerprint);
      previous=item;
      path=dir;
      chain.push(row(item));
      // The file is written last. Reopening always regenerates it from the
      // previous signed tip and checks the caller's separate fingerprints.
      save(join(fresh,'choice.json'),bytes(selection));
    }
    const last=chain.at(-1);
    if(mode!=='verify'){
      const age=Math.floor(Date.now()/1000)-(genesis+12*last.checkpoint);
      assert(age>=0&&age<=3600,'new observation required');
    }
    const report={schema:'caw/sepolia/signed-advance/1',
      scope:mode==='verify'?'HISTORICAL_ONLY':'RECENT_RELATIVE_TO_CALLER_ROOT',
      network:11155111,chain,latestFingerprint:last.fingerprint,
      signaturesAndExecutionAgree:true,initialTrustEstablished:false,
      offlineProofOfTLS:false,distinctOperatorsProved:false,
      fundedDeployment:false,signingEnabled:false,publicTransactions:false};
    return {report,original,last:previous,lastPath:path};
  }finally{
    for(const name of created)unlinkSync(name);
    rmdirSync(privateDir);
  }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  advance(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2))).catch(e=>{
    console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,145));
    process.exitCode=1;
  });
}
