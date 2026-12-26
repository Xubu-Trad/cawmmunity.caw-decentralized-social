// Optional recorder for a local archive operator. No witness reference,
// secret, username, account selector, wallet or custom URL is accepted.
import {lstatSync,mkdirSync,readdirSync,renameSync,openSync,closeSync,constants,fsyncSync} from 'node:fs';
import {join,dirname,resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {read} from '../../../observer/transport.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {reader,collectRange} from './acquire.mjs';
import {retainedRange,retainRange} from './retain.mjs';
import {storeLocation} from './private-files.mjs';
import {save} from './custody-intake.mjs';
import {recoverRange} from './recover.mjs';
import {anchor,walk,one,settings,encode,digest,names,privateDir} from './range-reader.mjs';

const present=p=>!!lstatSync(p,{throwIfNoEntry:false});
const hex=n=>'0x'+n.toString(16);
function sync(path){
  const fd=openSync(path,constants.O_NOFOLLOW|constants.O_DIRECTORY|constants.O_RDONLY);
  try{fsyncSync(fd)}finally{closeSync(fd)}
}
function finish(work,parts){
  const dir=join(work,'ordinary'),pending=join(work,'.pending-'+randomUUID());
  need(parts.length===names.length&&!present(dir),'completed directory');
  mkdirSync(pending,{mode:0o700});
  for(const [i,value] of parts.entries()){
    const path=join(pending,names[i]);
    save(path,value);
    need(one(path,8<<20).equals(value),'changed private output');
  }
  need(readdirSync(pending).length===names.length&&!present(dir),'unexpected item');
  sync(pending);
  renameSync(pending,dir);
  sync(work);
}

export async function paths(history,work,url){
  const answers=[];
  let budget=0,reads=0,reused=0;
  for(let i=1;i<=3;i++){
    const part=walk(history,answers);
    if(part.complete)return {raw:Buffer.concat(answers.map(encode)),check:part.check,reads,reused};
    need(i<=2&&part.stage===i&&part.ask.length>0,'proof stages');
    const writes=[];
    for(const req of part.ask){
      const [address,keys,block]=req.params;
      need(req.method==='eth_getProof'&&history.roles.includes(address)&&
        keys.length>0&&keys.length<=16&&block.requireCanonical&&block.blockHash===history.tip,'request');
      const path=join(work,'group-'+digest(req.params));
      let proof;
      if(present(path)){
        proof=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(one(path,192<<10)),192<<10);
        reused++;
      }else{
        const result=await read(url,req);
        need(result?.jsonrpc==='2.0'&&result.id===req.id&&Object.keys(result).length===3,'RPC reply');
        proof=result.result;reads++;
      }
      const raw=encode(proof);
      need(raw.length<=192<<10&&(budget+=raw.length)<=8<<20&&answers.length<96,'proof bounds');
      const missing=new Set(keys);
      need(proof?.address===address&&Array.isArray(proof.storageProof)&&proof.storageProof.length===keys.length&&
        proof.storageProof.every(s=>/^0x[0-9a-f]{1,64}$/.test(s.key)&&
          missing.delete('0x'+s.key.slice(2).padStart(64,'0')))&&!missing.size,'unrequested storage');
      answers.push(proof);writes.push([path,raw]);
    }
    const next=walk(history,answers);
    need(next.complete||next.stage===i+1,'partial proof set');
    for(const [path,raw] of writes)save(path,raw);
  }
  throw Error('incomplete storage');
}

export async function capture(args,prior=null){
  const [mode,style,n,parent,programs,work,port]=args;
  need(args.length===7&&['start','resume'].includes(mode)&&['block','single'].includes(style)&&
    /^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<=65535,'explicit local source');
  need(!process.env.NODE_USE_ENV_PROXY&&!process.execArgv.includes('--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'direct loopback');
  need(resolve(work)===work&&work.length<1600&&!/[\x00-\x1f\x7f]/.test(work)&&
    [parent,programs].every(f=>f!==work&&!f.startsWith(work+sep)),'private work area');
  privateDir(dirname(work));
  if(mode==='start')need(!present(work),'new work area');
  else privateDir(work);
  need(!present(join(work,'ordinary')),'already complete');
  const opts=settings(n,parent,programs);
  const url='http://127.0.0.1:'+port;
  const upstream=reader((style==='block'?'':'tx+')+url);
  const rpc=prior?prior.route(upstream):upstream;
  async function head(){
    need(await rpc('eth_chainId',[])==='0xaa36a7','local network');
    const block=await rpc('eth_getBlockByNumber',[hex(opts.end),false]);
    ordinary(block);
    need(block.number===hex(opts.end),'height');
    return block.hash;
  }
  const tip=await head(),options={...opts,tip};
  if(prior)prior.confirm(options);
  const scope=Buffer.from(digest(prior?
    ['caw/range-extension/1',options,prior.id]:['caw/range-source/1',options])+'\n');
  storeLocation(work,scope,mode==='start');
  const cache=join(work,'received');
  await retainRange(cache,options,[rpc]);
  const {files}=await collectRange([retainedRange(cache,options)],options);
  const pins=anchor(opts,files[0],files[2]);
  need(pins.tip===tip,'different pinned history');
  const h=recoverRange(files,pins);
  const {raw,reads,reused,check}=await paths(h,work,url);
  need(await head()===tip&&digest(settings(n,parent,programs))===digest(opts)&&
    one(join(work,'.scope'),65).equals(scope),'changed source');
  const parts=[encode('0xaa36a7'),...files,raw];
  const joined=prior?prior.compare(parts,opts):null;
  finish(work,parts);
  if(joined)return joined;
  return {scope:'LOCAL_RANGE_CAPTURE_ONLY',blocks:opts.end,receipts:h.receipts,
    accounts:check.names,posts:check.posts,transfers:h.changes.length,storagePoint:opts.end,
    slots:check.checkedSlots,proofRequests:reads,reused,files:names.length,selectedNameRequested:false,
    outsideReferenceChecked:false,independentCustody:false,signingEnabled:false,eligibleForWitness:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  capture(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the agreed range, private inputs, local archive and unchanged terminal block.');
    process.exitCode=2;
  });
}
