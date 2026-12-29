// Observer-only intake. Offline inspection accepts no endpoint. Do not
// put the archive server or its files on the witness workstation.
import {networkInterfaces} from 'node:os';
import {lstatSync,mkdirSync,readdirSync} from 'node:fs';
import {join,dirname,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {reader} from './acquire.mjs';
import {compare,observe} from './watch-core.mjs';
import {settings,pin,one,put,privateDir,digest} from './range-reader.mjs';

const outside=(path,dir)=>path!==dir&&!path.startsWith(dir+sep);
function point(parent,roles,[n,tip,round]){
  return {settings:settings(n,parent,roles),tip:pin(tip),round:pin(round)};
}
export function saved(parent,roles,args){
  const [,,,dir,reference,seal]=args;
  privateDir(dir);
  need(readdirSync(dir).sort().join('|')==='headers.ndjson|programs.ndjson|watch.pin','observer files only');
  const value=pin(seal);
  need(pin(join(dir,'watch.pin'))===value,'local and outside copies disagree');
  return {...point(parent,roles,args),headers:one(join(dir,'headers.ndjson'),8<<20),
    programs:one(join(dir,'programs.ndjson'),8<<20),reference:pin(reference),seal:value};
}

export async function watch(args) {
  const [command,parent,roles,...list]=args;
  const online=command==='collect';
  need(online||command==='check','command');
  const port=online?list.shift():null;
  const size=online?4:6;
  need(list.length===size||list.length===size+6,'observer inputs');
  const dir=list[3],old=list.slice(size),folders=old.length?[dir,old[3]]:[dir];
  const inputs=[parent,roles,list[1],list[2],...list.slice(4,size),...old.slice(1,3),...old.slice(4)];
  for(const p of [...inputs,...folders])need(p.length<1600&&resolve(p)===p&&!/[\x00-\x1f\x7f]/.test(p),'absolute paths');
  need(folders.every(root=>inputs.every(p=>outside(p,root)))&&
    (!old.length||outside(dir,old[3])&&outside(old[3],dir)),'keep comparison values separate');
  const previous=()=>old.length?saved(parent,roles,old):null;
  if(!online){
    need(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated comparison');
    return compare(saved(parent,roles,list),previous());
  }
  need(/^[1-9]\d{3,4}$/.test(port)&&+port>=1024&&+port<=65535&&
    !process.env.NODE_USE_ENV_PROXY&&!process.execArgv.includes('--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'direct loopback only');
  privateDir(dirname(dir));
  need(!lstatSync(dir,{throwIfNoEntry:false}),'new work area');
  const start=point(parent,roles,list),prior=previous();
  const result=await observe(start,prior,reader('http://127.0.0.1:'+port));
  const finish=previous();
  if(finish)compare(result,finish);
  need(digest(start)===digest(point(parent,roles,list))&&
    (!finish||prior.seal===finish.seal&&prior.reference===finish.reference),'inputs changed during collection');
  mkdirSync(dir,{mode:0o700});
  put(join(dir,'headers.ndjson'),result.headers);
  put(join(dir,'programs.ndjson'),result.programs);
  // Write the local marker last. An interrupted tree must never be reused.
  put(join(dir,'watch.pin'),Buffer.from(result.seal+'\n'));
  return {scope:'LOCAL_OBSERVER_CAPTURE_ONLY',blocks:start.settings.end,
    requestedFrom:(prior?.settings.end??0)+1,programs:4,storageKeysRequested:false,
    selectedNameRequested:false,independentCustody:false,authenticatedOrigin:false,
    referenceCompared:false,publicFinality:false,signingEnabled:false,release:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  watch(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the outside tips, retained points, local source and private paths.');
    process.exitCode=2;
  });
}
