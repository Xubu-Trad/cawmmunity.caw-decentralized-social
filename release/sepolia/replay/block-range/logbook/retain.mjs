// Retain verified records during collection. The directory is a candidate
// source, never a checkpoint. Only the caller provides the original pins.
import {lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {storeLocation,file,install} from './private-files.mjs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {reader,checkRequest,collect,collectRange,save,Missing} from './acquire.mjs';

const parse=buf=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(buf));

function location(path,options,create=false,range=false){
  checkRequest(options);
  const {end,tip,binding}=options;
  const scope=Buffer.from(createHash('sha256')
    .update(JSON.stringify(range?['local-receipts-range/1',options.origin,end,tip,binding]:
      ['local-receipts-v1',end,tip,binding])).digest('hex')+'\n');
  return storeLocation(path,scope,create);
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
export function retainedRange(path,options){
  return cacheReader(location(path,options,false,true),options);
}
export async function retainRange(path,options,sources){
  return keep(path,options,sources,true);
}
export async function retain(path,options,sources){
  return keep(path,options,sources,false);
}
async function keep(path,options,sources,range){
  need(sources.length>=1&&sources.length<=3&&new Set(sources).size===sources.length&&
    sources.every(f=>typeof f==='function'),'sources');
  const dir=location(path,options,true,range);
  const local=cacheReader(dir,options);
  const record=(kind,n,row)=>install(dir,kind+'-'+n+'.json',
    Buffer.from(JSON.stringify(row)+'\n'));
  const run=range?collectRange:collect;
  const {report}=await run([local,...sources],options,record);
  // Reopen from the retained bytes alone before returning success.
  const {report:check}=await run([(range?retainedRange:retained)(dir,options)],options);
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
