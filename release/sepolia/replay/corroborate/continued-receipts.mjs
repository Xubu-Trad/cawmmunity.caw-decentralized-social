// Read receipts only against the result of a complete in-process reopening.
// No transaction creation or submission. No URL or executable in the bundle.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {resume,reading,parse} from './continue.mjs';
import {checkCopies,retain,withEngine} from './settled.mjs';

const now=()=>Math.floor(Date.now()/1000);

export function request(argv){
  const [action,digest,...args]=argv;
  assert(['--join','--fetch','--both'].includes(action)&&
    typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest),'operation and verifier');
  const a=args.shift(),b=action==='--join'?args.shift():a;
  assert(a&&b&&(action!=='--join'||resolve(a)!==resolve(b)),'distinct split sources');
  assert(args[0]==='current'||args[0]==='verify','retained checkpoints required');
  parse(args);
  return {action,digest,dirs:[a,b],args};
}

export async function check(argv){
  return (await withLineage(argv)).report;
}

export async function withLineage(argv){
  const {action,digest,dirs,args}=request(argv);
  const lineage=await resume(args);
  const pin=reading(lineage,now());
  if(action==='--fetch')await retain(dirs[0],pin);
  reading(lineage,now());
  const receipt=withEngine(digest,engine=>checkCopies(pin,dirs,action!=='--join',engine));
  reading(lineage,now());
  const report={schema:'caw/sepolia/continued-receipts/1',network:11155111,
    scope:lineage.scope,checkpoints:lineage.checkpoints,prior:lineage.additional.at(-1).prior,
    checkpointSlot:lineage.latest.slot,checkpointFingerprint:lineage.latest.checkpoint,
    windowFingerprint:lineage.latest.proofSha256,operatorVerifier:digest,receipt,
    receiptsCheckedByTwoImplementations:true,transactionAssociationCheckedByGeth:true,
    executionReplayed:false,fundedAccountVerified:false,independentCustody:false,
    initialTrustEstablished:false,distinctOperatorsProved:false,signingEnabled:false,
    publicTransactions:false};
  return {report,lineage};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  check(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check history, age, verifier fingerprint and receipt coverage.');
    process.exitCode=1;
  });
}
