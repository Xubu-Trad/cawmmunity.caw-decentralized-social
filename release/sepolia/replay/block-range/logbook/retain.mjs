// Retain verified records during collection. The directory is a candidate
// source, never a checkpoint. Only the caller provides the original pins.
import {constants,openSync,closeSync,fsyncSync,writeFileSync,lstatSync,mkdirSync,
  linkSync,unlinkSync,readdirSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {reader,checkRequest,collect,save,Missing} from './acquire.mjs';

function syncDir(path){
  const fd=openSync(path,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
  try{fsyncSync(fd)}finally{closeSync(fd)}
}
function file(path){
  const s=lstatSync(path);
  need(s.isFile()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'private file');
  return input(path);
}
const parse=buf=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(buf));

// Data is flushed before installing a directory entry. Linking cannot
// replace a prior entry. An interrupted install can leave an ignored
// staging file but can never expose a half-written canonical record.
function install(dir,key,bytes){
  need(bytes.length<=8388608,'record size');
  const dest=join(dir,key);
  if(lstatSync(dest,{throwIfNoEntry:false})){
    need(file(dest).equals(bytes),'existing item differs, repair into a new directory');
    return;
  }
  const tmp=join(dir,'.writing-'+randomUUID());
  const fd=openSync(tmp,'wx',0o600);
  try{
    try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
    linkSync(tmp,dest);
    syncDir(dir);
  }finally{unlinkSync(tmp)}
}

function location(path,options,create=false){
  checkRequest(options);
  const {end,tip,binding}=options;
  const scope=Buffer.from(createHash('sha256')
    .update(JSON.stringify(['local-receipts-v1',end,tip,binding])).digest('hex')+'\n');
  const dir=resolve(path);
  need(typeof process.getuid==='function'&&constants.O_NOFOLLOW&&constants.O_DIRECTORY,'local POSIX disk');
  if(create&&!lstatSync(dir,{throwIfNoEntry:false})){
    mkdirSync(dir,{mode:0o700});syncDir(dirname(dir));
  }
  const stat=lstatSync(dir);
  need(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0,'private directory');
  const marker=join(dir,'.scope');
  if(create&&!lstatSync(marker,{throwIfNoEntry:false})){
    // An interruption before the first link can leave only our temp files.
    need(readdirSync(dir).every(k=>/^\.writing-[a-f0-9-]{36}$/.test(k)),'unknown directory');
    install(dir,'.scope',scope);
  }
  need(file(marker).equals(scope),'different pins');
  return dir;
}

function cacheReader(dir,{end,roles}){
  let bytes=0;
  function item(k,i){
    need(Number.isSafeInteger(i)&&(k==='account'?i>=0&&i<4:i>0&&i<=end),'cache position');
    need(bytes<32*1024*1024,'cache budget');
    const raw=file(join(dir,k+'-'+i+'.json'));
    bytes+=raw.length;
    need(bytes<=32*1024*1024,'cache budget');
    return parse(raw);
  }
  return async(method,p)=>{
    // Only used by the local trial's bounded inventory routine. This
    // constant selects its reader profile and is not a chain identity proof.
    if(method==='eth_chainId'&&!p.length)return '0xaa36a7';
    if(method==='eth_getBlockByNumber'&&p[1]===false)return item('header',Number(p[0]));
    if(method==='eth_getBlockReceipts')return item('receipts',Number(p[0]));
    if(method==='eth_getProof'&&!p[1].length&&Number(p[2])===end)
      return item('account',roles.findIndex(r=>r[0]===p[0]));
    throw Error('outside archive');
  };
}

export function retained(path,options){
  return cacheReader(location(path,options),options);
}
export async function retain(path,options,sources){
  need(sources.length>=1&&sources.length<=3&&new Set(sources).size===sources.length&&
    sources.every(f=>typeof f==='function'),'sources');
  const dir=location(path,options,true);
  const local=cacheReader(dir,options);
  const record=(kind,n,row)=>install(dir,kind+'-'+n+'.json',
    Buffer.from(JSON.stringify(row)+'\n'));
  const {report}=await collect([local,...sources],options,record);
  // Reopen from the retained bytes alone before returning success.
  const {report:check}=await collect([retained(dir,options)],options);
  const {metrics,...summary}=report;
  const {metrics:localOnly,...reopened}=check;
  need(JSON.stringify(summary)===JSON.stringify(reopened),'different offline result');
  return {...summary,scope:'LOCAL_RETENTION',reopenedFromDisk:true,metrics};
}
export async function offline(output,options,caches){
  need(caches.length>=1&&caches.length<=4&&new Set(caches.map(p=>resolve(p))).size===caches.length,'cache count');
  return save(output,caches.map(p=>retained(p,options)),options);
}

export async function main(argv){
  const [mode,out,n,tip,binding,rolesFile,...sources]=argv;
  need(/^[1-9][0-9]{0,3}$/.test(n)&&sources.length>=1&&sources.length<=4&&
    new Set(sources).size===sources.length,'inputs');
  const options={end:Number(n),tip,binding,roles:parse(input(rolesFile))};
  checkRequest(options);
  if(mode==='--offline')return offline(out,options,sources);
  if(mode==='--salvage'){
    need(sources.length>=2&&sources.length<=3&&!lstatSync(resolve(out),{throwIfNoEntry:false}),'fresh output');
    return retain(out,options,[retained(sources[0],options),...sources.slice(1).map(reader)]);
  }
  need(mode==='--retain'&&sources.length<=3,'mode');
  return retain(out,options,sources.map(reader));
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(await main(process.argv.slice(2)),null,2))}
  catch(e){
    console.error('INCOMPLETE. '+(e instanceof Missing?e.message:
      'Check the local pins, private directories, archive coverage and disk. Salvage damaged data into a new directory.'));
    process.exitCode=2;
  }
}
