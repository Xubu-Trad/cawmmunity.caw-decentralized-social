// Strict recovery profile. Compare all receipt bytes before releasing any
// account result. The older payload-only verifier remains separately reproducible.
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {materialize} from '../onboard/stateless.mjs';
import {restore} from '../onboard/recover.mjs';
import {authenticate} from './checkpoint.mjs';
import {sha} from '../diverse/engines.mjs';
import {verifyReceipts} from './compare.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete execution comparison');};
const save=(path,bytes)=>writeFileSync(path,bytes,{mode:0o600,flag:'wx'});

async function replay(auth,engine,target,account){
  const {file,receipt,fingerprint,report}=auth;
  const {block,finality,input,inputSha256,supplement}=target;
  check(Number.isSafeInteger(block) && Object.hasOwn(report.blocks,block));
  const dir=mkdtempSync(join(tmpdir(),'caw-sepolia-'));
  try{
    const raw=join(dir,'input.ssz'),proof=join(dir,'finality.json'),archive=join(dir,'restored');
    const bytes=snapshot(input,16*1048576);
    check(sha(bytes)===inputSha256);
    save(raw,bytes);
    save(proof,snapshot(finality));
    // Geth validates the fork schedule, rebuilds the body from this same
    // snapshot and checks the transaction, state and receipt roots.
    const result=await materialize(file,receipt,fingerprint,proof,raw,inputSha256,archive);
    check(result.executionReplayed && result.block===block && result.hash===report.blocks[block] &&
      result.successful+result.reverted===result.transactions && result.inputSha256===inputSha256);
    const header=decode(snapshot(proof)).execution;
    const guest=verifyReceipts({input:bytes,header,dir:archive,work:dir,engine});
    check(guest.receipts.matched===result.transactions && guest.receipts.reverted===result.reverted &&
      guest.receipts.successful===result.successful);
    if(supplement)save(join(archive,'supplement.json'),snapshot(supplement,16*1048576));
    const reads=await restore({file,receipt,fingerprint,block,archives:[archive],
      lookup:account?.lookup??null,deployment:account?.deployment??null,supplement:Boolean(supplement)});
    check(reads.executionReplayed && reads.block===block && reads.hash===result.hash &&
      reads.kind===(account?'funded':'beacon'));
    return {block,hash:result.hash,stateRoot:result.stateRoot,transactionsRoot:result.transactionsRoot,
      receiptsRoot:result.receiptsRoot,transactions:result.transactions,successful:result.successful,
      reverted:result.reverted,inputSha256,...guest,
      reads:reads.kind,transcriptSha256:reads.transcriptSha256,summary:reads.summary};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export async function verify({policyFile,dir,pin,periods,engine,targets,account}){
  check(Array.isArray(targets) && targets.length>=1 && targets.length<=4 &&
    new Set(targets.map(t=>t.block)).size===targets.length);
  if(account!==undefined)check(targets.length===1 && account?.lookup?.kind==='funded' &&
    typeof account.deployment==='string' && account.deployment.length>0);
  check(engine?.eels?.python && engine.eels.source && engine.binary && engine.binarySha256);
  const auth=await authenticate({policyFile,dir,pin,periods});
  const blocks=[];
  for(const target of targets)blocks.push(await replay(auth,engine,target,account));
  return {scope:'HISTORICAL_SEPOLIA',chainId:11155111,checkpoint:auth.report,blocks,
    result:'PASS_WITHIN_SCOPE',publicCawDeploymentVerified:false,signingEnabled:false,deploymentEnabled:false};
}

async function args(argv){
  const [policyFile,dir,pin,periods,binary,binarySha256,python,source,...rest]=argv;
  const engine={binary,binarySha256,eels:{python,source}};
  let account,supplement;
  if(rest[0]==='--funded'){
    rest.shift();
    const deployment=rest.shift();
    if(rest[0]==='--supplement'){
      rest.shift();
      supplement=rest.shift();
      check(supplement);
    }
    let data=Buffer.alloc(0);
    for await(const chunk of process.stdin){
      check(data.length+chunk.length<=1024);
      data=Buffer.concat([data,chunk]);
    }
    account={deployment,lookup:decode(data)};
  }
  const targets=[];
  check(rest.length%4===0);
  while(rest.length){
    const [n,finality,input,inputSha256]=rest.splice(0,4);
    check(/^[1-9][0-9]{0,14}$/.test(n) && /^[a-f0-9]{64}$/.test(inputSha256));
    targets.push({block:Number(n),finality,input,inputSha256,supplement});
  }
  return {policyFile,dir,pin,periods,engine,account,targets};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    console.log(JSON.stringify(await verify(await args(process.argv.slice(2))),null,2));
  }catch{
    console.error('INCOMPLETE. Check the trust record, ancestry, block inputs, local engines and requested proofs. Do not resend.');
    process.exitCode=1;
  }
}
