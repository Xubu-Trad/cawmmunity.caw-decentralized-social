// A separate operator records the agreed local trial before any outage.
// There is no holder, account selector, witness fingerprint or exchange here.
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,mkdirSync,readdirSync,renameSync,openSync,closeSync,fsyncSync,constants} from 'node:fs';
import {dirname,join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {read} from '../../../observer/transport.mjs';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {file,storeLocation} from './private-files.mjs';
import {reader,collect} from './acquire.mjs';
import {retained,retain} from './retain.mjs';
import {allTrialViews} from './recover.mjs';
import {nextPaths} from './custody-paths.mjs';
import {sample} from './custody-reference.mjs';
import {directory,rolesFrom,save} from './custody-intake.mjs';
import {buildWithPaths} from './custody.mjs';

const line=v=>Buffer.from(JSON.stringify(v)+'\n');
const digest=v=>createHash('sha256').update(v).digest('hex');
const present=p=>!!lstatSync(p,{throwIfNoEntry:false});
const sync=p=>{
  const fd=openSync(p,constants.O_DIRECTORY|constants.O_NOFOLLOW|constants.O_RDONLY);
  try{fsyncSync(fd)}finally{closeSync(fd)}
};
const max=1<<20;
const decode=bytes=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes),max);

async function fullProofs(url,folder,history,height,policy){
  // Recreate both rounds locally. A saved file cannot choose an endpoint,
  // storage key or RPC method. A rejection never changes evidence policy.
  const out=[],replies=[];
  let bytes=0,fetched=0;
  for(let stage=1;stage<=3;stage++){
    const ask=nextPaths(history,height,policy,replies);
    if(ask.complete)return {packet:ask.packet,rows:Buffer.concat(out),fetched};
    need(stage===ask.stage&&stage<=2&&ask.missing.length>0,'proof plan');
    for(const req of ask.missing){
      const [address,keys,point]=req.params;
      need(req.method==='eth_getProof'&&keys.length>0&&keys.length<=16&&
        history.pairs.some(([a])=>a===address)&&point.requireCanonical===true,'only history paths');
      const label=join(folder,'proof-'+height+'-'+digest(line(req.params)));
      let value;
      if(present(label)){
        const stat=lstatSync(label);
        need(stat.size<=max&&stat.nlink===1,'one saved reply');
        value=decode(file(label));
      }else{
        const response=await read(url,req);
        need(response?.jsonrpc==='2.0'&&response.id===req.id&&Object.keys(response).length===3&&
          response.result?.address===address,'source response');
        value=response.result;
        fetched++;
      }
      const data=line(value);
      bytes+=data.length;
      need(bytes<=max&&replies.length<32,'storage budget');
      out.push(data);replies.push(value);
    }
    // Keep a verified stage across interruption, never an unchecked partial.
    const verified=nextPaths(history,height,policy,replies);
    need(verified.complete||verified.stage===stage+1,'unfinished or invalid stage');
    const offset=out.length-ask.missing.length;
    for(const [i,req] of ask.missing.entries()){
      save(join(folder,'proof-'+height+'-'+digest(line(req.params))),out[offset+i]);
    }
  }
  throw Error('unavailable proof');
}

function finish(folder,parts){
  const final=join(folder,'ordinary');
  need(!present(final),'destination exists');
  const tmp=join(folder,'.pending-'+randomUUID());
  mkdirSync(tmp,{mode:0o700});
  for(const [k,bytes] of parts)save(join(tmp,k),bytes);
  need(readdirSync(tmp).length===6&&parts.every(([name,b])=>{
    const path=join(tmp,name);
    return lstatSync(path).nlink===1&&file(path).equals(b);
  }),'copy verification');
  sync(tmp);
  need(!present(final),'already finished');
  renameSync(tmp,final);
  sync(folder);
}

// No discretionary file names. Never call this with production or public RPC.
export async function record(args){
  const [action,kind,style,programs,work,port]=args;
  const example=kind==='example-paths',fresh=action==='start';
  need(args.length===6&&process.platform==='linux'&&(fresh||action==='resume')&&
    (example||kind==='trial-paths'||kind==='trial-legacy-zero')&&
    (style==='block'||style==='single')&&/^[1-9][0-9]{3,4}$/.test(port)&&
    Number(port)>=1024&&Number(port)<=65535,'profile');
  need(typeof programs==='string'&&typeof work==='string'&&resolve(programs)===programs&&
    resolve(work)===work&&work.length<1600&&!/[\x00-\x1f\x7f]/.test(work)&&
    !programs.startsWith(work+sep)&&programs!==work,'source files');
  directory(dirname(work));
  if(fresh)need(!present(work),'new private destination');
  else directory(work);
  need(!present(join(work,'ordinary')),'completed copy cannot be replaced');
  need(!process.env.NODE_USE_ENV_PROXY&&!process.execArgv.some(s=>s==='--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'direct local route');
  const roles=rolesFrom(programs),end=example?12:170,points=example?[11,12]:[97,170];
  const policy=kind==='trial-legacy-zero'?'legacy-zero':'paths';
  const url='http://127.0.0.1:'+port;
  const rpc=reader((style==='single'?'tx+':'')+url);
  const ref=await sample(rpc,end,roles);
  const options={...ref,roles};
  const key=Buffer.from(digest(line(['local-provider/1',kind,ref,roles]))+'\n');
  storeLocation(work,key,fresh);
  const store=join(work,'received');
  await retain(store,options,[rpc]);
  const {files,report}=await collect([retained(store,options)],options);
  const history=allTrialViews(files,options);
  const packets=[],counts=[],parts=[['chain-id.json',line('0xaa36a7')],
    ...['blocks','receipts','proofs'].map((k,i)=>[k+'.ndjson',files[i]])];
  for(const n of points){
    const {packet,rows,fetched}=await fullProofs(url,work,history,n,policy);
    packets.push(packet);
    counts.push(fetched);
    parts.push(['slots-'+n+'.ndjson',rows]);
  }
  const book=buildWithPaths(files,options,packets,policy);
  const after=await sample(rpc,end,roles);
  need(after.tip===ref.tip&&after.binding===ref.binding&&file(join(work,'.scope')).equals(key)&&
    line(rolesFrom(programs)).equals(line(roles)),'moving source');
  finish(work,parts);
  return {scope:book.receipt.scope==='DERIVED_PRACTICE_ONLY'?'DERIVED_PRACTICE_ONLY':'LOCAL_SOURCE_EXPORT_ONLY',kind,blocks:end,receipts:report.receipts,
    reverted:report.failed,names:report.names,posts:report.posts,views:book.receipt.views,
    points,fetched:counts,ordinaryFiles:parts.length,selectedNameRequested:false,
    witnessCredentialsRequired:false,referenceAuthenticated:false,
    independentCustody:false,builderOutageProved:false,publicFinality:false,signingEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  record(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the local source, agreed programs, pinned history and private folder.');
    process.exitCode=2;
  });
}
