// Acquire numbered full blocks only. The subsequent isolated comparison,
// with separate parent, program and tip pins, decides whether they belong.
import {randomUUID} from 'node:crypto';
import {lstatSync,realpathSync,constants,openSync,closeSync,fsyncSync,linkSync,unlinkSync} from 'node:fs';
import {join,resolve,dirname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {localArchive} from '../collect.mjs';
import {ordinaryBlocks} from '../ordinary.mjs';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {storeLocation} from './private-files.mjs';
import {digest,privateDir,one,put,bytes} from './range-reader.mjs';

const exists=p=>lstatSync(p,{throwIfNoEntry:false});
const id=x=>typeof x==='string'&&/^0x[0-9a-f]{64}$/.test(x);
const qty=n=>'0x'+n.toString(16);
function install(work,path,raw){
  const temp=join(work,'.writing-'+randomUUID());
  put(temp,raw);
  try{linkSync(temp,path)}finally{unlinkSync(temp)}
  const fd=openSync(work,constants.O_DIRECTORY|constants.O_NOFOLLOW|constants.O_RDONLY);
  try{fsyncSync(fd)}finally{closeSync(fd)}
  need(one(path,8<<20).equals(raw),'saved block bytes');
}

export async function captureBodies(mode,n,work,convert,rpc){
  need(['start','resume'].includes(mode)&&typeof n==='string'&&/^[1-9][0-9]{0,3}$/.test(n)&&
    +n>=5&&+n<=4096,'height');
  need(resolve(work)===work&&work.length<=1600&&!/[\x00-\x1f\x7f]/.test(work)&&
    realpathSync(convert)===convert&&!convert.startsWith(work+sep),'private paths');
  const tool=lstatSync(convert);
  need(tool.isFile()&&tool.uid===process.getuid()&&tool.nlink===1&&
    [0o500,0o700].includes(tool.mode&0o7777),'local executable');
  privateDir(dirname(work));
  if(mode==='start')need(!exists(work),'fresh work directory');
  else privateDir(work);
  const end=+n,final=join(work,'blocks.rlp');
  need(!exists(final),'already complete');
  const height=async i=>{
    const b=await rpc('eth_getBlockByNumber',[qty(i),true]);
    need(b?.number===qty(i)&&id(b.hash)&&id(b.parentHash),'numbered block');
    return b;
  };
  const tip=(await height(end)).hash;
  const tag=digest(['caw/linked-source/1',11155111,end,tip,8]);
  const scope=Buffer.from(tag+'\n');
  storeLocation(work,scope,mode==='start');
  const groups=[];
  let total=0,reads=0,reused=0,prior=null;
  for(let first=1;first<=end;first+=8){
    const last=Math.min(end,first+7);
    const path=join(work,'group-'+first);
    let chunk,meta;
    if(exists(path)){
      const parts=one(path,8<<20);
      need(parts.length>196,'short group');
      meta=parts.subarray(0,196).toString('utf8');
      chunk=parts.subarray(196);
      reused+=last-first+1;
    }else{
      // The two heights at either side of a cut must be adjacent even
      // when a new source takes over. No provider gets the observed tip.
      const top=await height(last);
      let below,next=last;
      const query=async(method,args)=>{
        if(method==='eth_chainId'){need(args.length===0,'chain query');return rpc(method,args)}
        need(method==='eth_getBlockByNumber'&&args.length===2&&args[1]===true&&
          args[0]===qty(next--),'numbered blocks only');
        const i=Number(args[0]);
        const row=i===last?top:await height(i);
        if(i===first)below=row.parentHash;
        reads++;
        return row;
      };
      const result=await ordinaryBlocks(convert,query,first,last,top.hash);
      chunk=result.blocks;
      need(next===first-1&&id(below)&&chunk.length>0&&chunk.length+196<=8<<20,'bounded group');
      meta=below+top.hash+bytes(chunk);
    }
    const below=meta.slice(0,66),top=meta.slice(66,132);
    need(id(below)&&id(top)&&(!prior||below===prior)&&
      meta.slice(132)===bytes(chunk)&&(total+=chunk.length)<=8<<20,'broken or changed group');
    if(!exists(path))install(work,path,Buffer.concat([Buffer.from(meta),chunk]));
    else need(one(path,8<<20).equals(Buffer.concat([Buffer.from(meta),chunk])),'group race');
    prior=top;groups.push(chunk);
  }
  need(prior===tip&&(await height(end)).hash===tip&&await rpc('eth_chainId',[])==='0xaa36a7'&&
    reads+reused===end&&one(join(work,'.scope'),65).equals(scope),'changed source');
  install(work,final,Buffer.concat(groups));
  return {scope:'LOCAL_BODY_CAPTURE_ONLY',height:end,blocksRead:reads,blocksReused:reused,
    selectedNameRequested:false,receiptAssociationChecked:false,initialTrustEstablished:false,
    independentCustody:false,signingEnabled:false};
}
export async function record([mode,n,work,convert,port,...extra]){
  need(extra.length===0&&/^[1-9][0-9]{3,4}$/.test(port)&&+port>=1024&&+port<=65535&&
    !process.env.NODE_USE_ENV_PROXY&&!process.execArgv.includes('--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'private loopback');
  return captureBodies(mode,n,work,convert,localArchive('http://127.0.0.1:'+port));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  record(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check source, terminal height and retained numbered block groups.');
    process.exitCode=2;
  });
