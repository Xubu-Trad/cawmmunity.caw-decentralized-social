// One operator at a time. Source selection is always explicit. Neither
// an account selector nor a provider-controlled URL is accepted.
import {lstatSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {reader} from './acquire.mjs';
import {settings,pin,one,privateDir,openParts} from './range-reader.mjs';
import {install,storeLocation} from './private-files.mjs';
import {different} from './segment-files.mjs';
import {capture} from './range-capture.mjs';
import {columns} from './columns.mjs';

const item=(k,n)=>k+'-'+n+'.json';
function held(dir,rows,create){
  storeLocation(dir,Buffer.from(rows.binding+'\n'),create);
  privateDir(dir);
  const files=new Set(readdirSync(dir));
  need(files.size<=8200,'too many files');
  files.delete('.scope');
  for(const kind of ['header','receipts']){
    while(rows.next()[kind]>0){
      const n=rows.next()[kind],name=item(kind,n);
      if(!files.delete(name))break;
      const raw=one(join(dir,name),1<<20);
      const obj=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),1<<20);
      const packed=kind==='header'?rows.header(n,obj):rows.receipt(n,obj);
      need(raw.equals(packed),'saved input differs');
    }
  }
  need([...files].every(x=>/^\.writing-[a-f0-9-]{36}$/.test(x)),'missing height or extra record');
  return rows;
}
function checkPort(p){
  need(typeof p==='string'&&/^[1-9][0-9]{3,4}$/.test(p)&&+p>=1024&&+p<=65535,
    'local unprivileged port');
  need(!process.env.NODE_USE_ENV_PROXY&&!process.execArgv.includes('--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'no proxy');
}

export async function intakeColumns([task,n,parent,programs,round,outside,work,...args]){
  process.umask(0o077);
  need(process.platform==='linux','local Linux');
  different([parent,programs,round,outside,work]);
  privateDir(work);
  const dir=join(work,'parts'),final=join(work,'terminal');
  const state=(create=false)=>held(dir,columns(settings(n,parent,programs),pin(round),pin(outside)),create);
  if(task==='header'||task==='receipts'){
    const [style,through,port]=args;
    need(args.length===3&&(style==='block'||task==='receipts'&&style==='single')&&
      typeof through==='string'&&/^[1-9][0-9]{0,3}$/.test(through)&&+through<=+n&&
      !lstatSync(final,{throwIfNoEntry:false}),'capture band before terminal proofs');
    checkPort(port);
    const rpc=reader((style==='single'?'tx+':'')+'http://127.0.0.1:'+port);
    const rows=state(task==='header');
    const write=(k,h,b)=>install(dir,item(k,h),b);
    const staged=await rows.fetch(task,+through,rpc,write);
    const reread=state();
    need(reread.mark()===rows.mark(),'input changed while collecting');
    return reread.status(staged.stage==='ALREADY_HELD'?staged.stage:'HELD_BAND');
  }
  const offline=task==='verify';
  if(offline){
    need(!args.length&&Object.values(networkInterfaces()).flat().every(i=>i.internal),
      'offline verification only');
  }else{
    need(task==='proofs'&&args.length===2&&['start','resume'].includes(args[0]),'proof stage');
    checkPort(args[1]);
  }
  const rows=state(),prior=rows.prior();
  if(!offline)await capture([args[0],'block',n,parent,programs,final,args[1]],prior);
  privateDir(final);
  const parts=openParts(join(final,'ordinary'));
  const after=state();
  need(after.mark()===rows.mark(),'different history');
  const result=after.prior().compare(parts,settings(n,parent,programs));
  return {...result,offlineVerification:offline,retainSeparately:true};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  intakeColumns(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the stated role, held range, local archive and independent reference. Keep the failed evidence.');
    process.exitCode=2;
  });
