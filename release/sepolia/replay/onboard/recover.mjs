// No URL, private key, browser profile, precomputed response file or trusted
// metadata from a recovery service. Read one selected finalized block at a time.
import {isDeepStrictEqual} from 'node:util';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {recover} from '../independent/recover.mjs';
import {accountSummary} from '../portable/archive.mjs';
import {rebuild} from './account.mjs';
import {pinned} from './checkpoint.mjs';

const check=ok=>{if(!ok)throw Error('Recovery incomplete');};

async function attempt(archive,link,path,block,lookup,deployment,supplement){
  const dir=mkdtempSync(join(tmpdir(),'caw-rebuild-'));
  try{
    const files={block:12,receipts:20,witness:64,finality:1};
    if(supplement)files.supplement=16;
    for(const [name,limit] of Object.entries(files)){
      const file=name+'.json';
      const bytes=snapshot(join(archive,file),limit*1048576);
      if(name==='finality')check(decode(bytes).execution.hash===link.blocks[block]);
      writeFileSync(join(dir,file),bytes,{flag:'wx',mode:0o600});
    }
    const packet=await rebuild(dir,link,lookup,deployment,supplement);
    if(lookup){
      // An independent second pass uses only the freshly produced transcript
      // and the same immutable input. Avoid emitting raw calldata or intent.
      const replay=await recover('replay',link.beacon,link.execution,path,lookup,[dir],join(dir,'independent-record.json'));
      check(replay.funded && replay.block===block && replay.executionReplayed &&
        isDeepStrictEqual(accountSummary(replay.funded),packet.summary));
    }
    return packet;
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export async function restore({file,receipt,fingerprint,block,archives,lookup=null,deployment=null,supplement=false}){
  check(Number.isSafeInteger(block) && Array.isArray(archives) && archives.length>=1 && archives.length<=4 &&
    typeof supplement==='boolean' && (lookup===null && deployment===null ||
      lookup?.kind==='funded' && typeof deployment==='string' && deployment.length>0));
  return pinned(file,receipt,fingerprint,async(link,mode,path)=>{
    check(Object.hasOwn(link.blocks,block) && (!lookup || mode!=='observe'));
    const attempts=[];
    for(const [i,archive] of archives.entries()){
      try{
        const result=await attempt(archive,link,path,block,lookup,deployment,supplement);
        return {scope:'HISTORICAL_SEPOLIA',chainId:link.chainId,checkpoint:link.checkpoint,
          mode,publisherSignatureVerified:mode==='publisher',externalTrustRequired:true,
          operatorIndependenceEstablished:false,signingEnabled:false,deploymentEnabled:false,
          publicCawDeploymentVerified:false,block,hash:link.blocks[block],executionReplayed:true,
          kind:lookup?'funded':'beacon',supplement,attempts:[...attempts,'PASS_WITHIN_SCOPE'],...result};
      }catch{attempts.push('INCOMPLETE');}
    }
    throw Error('No complete archive');
  });
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [kind,file,receipt,fingerprint,target,...archives]=process.argv.slice(2);
    check(['funded','beacon'].includes(kind) && /^[1-9][0-9]{0,14}$/.test(target));
    const block=Number(target);
    let deployment=null,lookup=null;
    if(kind==='funded'){
      check(archives.shift()==='--deployment');
      deployment=archives.shift();
      let bytes=Buffer.alloc(0);
      for await(const chunk of process.stdin){
        check(bytes.length+chunk.length<=1024);
        bytes=Buffer.concat([bytes,chunk]);
      }
      lookup=decode(bytes);
      check(lookup?.kind==='funded');
    }
    const supplement=archives[0]==='--supplement';
    if(supplement)archives.shift();
    check(archives.every(x=>!x.startsWith('--')));
    const result=await restore({file,receipt,fingerprint,block,archives,lookup,deployment,supplement});
    console.log(JSON.stringify(result,(_,v)=>typeof v==='bigint'?String(v):v,2));
  }catch{
    console.error('INCOMPLETE. No verified recovery at the requested level. Do not resend.');
    process.exitCode=1;
  }
}
