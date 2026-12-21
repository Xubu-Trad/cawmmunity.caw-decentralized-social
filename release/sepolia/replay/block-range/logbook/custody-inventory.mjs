// Record a PRIVATE map of exactly one operator's local recovery inputs.
// Never resolve locations from the card. Trusted caller supplies all paths again.
// Linux, private paths on a trusted machine, no other writers during a check.
import {createHash} from 'node:crypto';
import {basename,dirname,join,resolve,relative,isAbsolute,sep} from 'node:path';
import {lstatSync,realpathSync,statfsSync,opendirSync,constants,openSync,
  closeSync,writeFileSync,fsyncSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {main as round} from './custody-round.mjs';
import {file} from './private-files.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const clean=p=>typeof p==='string'&&p.length>0&&p.length<=2048&&
  !/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(p);
const below=(a,b)=>b.startsWith(a+sep);
function trusted(path,dir){
  need(clean(path)&&isAbsolute(path)&&resolve(path)===path&&realpathSync(path)===path,'canonical path');
  const x=lstatSync(path);
  need(x.uid===process.getuid()&&!(x.mode&0o077)&&
    (dir?x.isDirectory():x.isFile()&&x.nlink===1),'private owned path');
  return x;
}
function temporary(p){
  // A common hazard, never a positive claim of durability.
  const type=statfsSync(p).type;
  return /^\/(tmp|var\/tmp|run|dev\/shm)(\/|$)/.test(p)||type===0x01021994||type===0x858458f6;
}
function saveCard(dest,bytes){
  const out=openSync(dest,'wx',0o600);
  try{writeFileSync(out,bytes);fsyncSync(out)}finally{closeSync(out)}
  const dir=openSync(dirname(dest),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{fsyncSync(dir)}finally{closeSync(dir)}
}
function inspect(root,args){
  trusted(root,true);
  const [side,id,kind,tip,binding,...extra]=args;
  need(['trial','example','trial-state','example-state','trial-paths','example-paths','trial-legacy-zero'].includes(kind),'known trial');
  const count=kind.startsWith('trial')?170:12;
  const state=kind!=='trial'&&kind!=='example';
  const extraPins=extra.splice(0,state?2:1);
  const [a,b,seal,dash,mode,...paths]=extra;
  need(dash==='--'&&paths.length>0&&paths.length<=64&&
    (mode==='records'||(mode==='held'&&paths.length>=2&&paths.length<=5)),'source');
  const entries=[],seen=new Set(),dirs=new Set();
  let total=0,maybeTemporary=temporary(root);
  function add(p,role){
    need(below(root,p)&&!seen.has(p),'different inputs under the selected root');
    const x=trusted(p,false);
    for(let dir=dirname(p);dir!==root;dir=dirname(dir)){
      need(below(root,dir),'private parents');
      if(dirs.has(dir))break;
      trusted(dir,true);dirs.add(dir);
    }
    total+=x.size;
    need(total<=160*1024*1024&&x.size<=8388608,'bounded files');
    maybeTemporary||=temporary(p);
    const bytes=file(p);
    need(bytes.length===x.size,'length changed');
    entries.push({role,file:relative(root,p),bytes:x.size,sha256:sha(bytes)});
    seen.add(p);
  }
  if(mode==='records')for(const p of paths)add(p,'records');
  else{
    add(paths.shift(),'program order');
    for(const folder of paths){
      need(below(root,folder),'retained folder inside root');
      trusted(folder,true);
      const dir=opendirSync(folder),names=[];
      try{
        for(let ent;(ent=dir.readSync());){
          const key=ent.name;
          const match=/^(header|receipts)-([1-9][0-9]{0,2})\.json$/.exec(key);
          need(names.length<2*count+5&&ent.isFile()&&
            (key==='.scope'||/^account-[0-3]\.json$/.test(key)||(match&&Number(match[2])<=count)),
            'retained file list');
          names.push(key);
        }
      }finally{dir.closeSync()}
      for(const key of names.sort())add(join(folder,key),'retained');
    }
  }
  if(state){
    add(extraPins[0],'earlier storage');
    add(extraPins[1],'terminal storage');
  }
  if(['trial-paths','example-paths','trial-legacy-zero'].includes(kind)){
    add(join(root,'.receipt-scope'),'collection scope');
    add(join(root,'.complete'),'verified collection');
    if(mode==='records')add(join(root,'roles'),'program order');
  }
  const enrollment=sha(JSON.stringify(['caw/local-setup/1',side,id,kind,tip,binding,
    state?null:extraPins[0],a,b,seal]));
  const card={schema:'caw/local-inventory/1',private:true,root,side,kind,mode,enrollment,total,entries};
  const bytes=Buffer.from(JSON.stringify(card,null,2)+'\n');
  need(bytes.length<=4*1024*1024,'bounded card');
  return {bytes,total,count:entries.length,maybeTemporary,mode,kind};
}

export async function inventory(argv){
  need(process.platform==='linux'&&argv.length<=80,'Linux and bounded input');
  const [op,dest,pin,root,...args]=argv;
  const recording=op==='record';
  need(recording?pin==='-':op==='reopen'&&/^[0-9a-f]{64}$/.test(pin),'independent card pin');
  need(clean(root)&&clean(dest)&&resolve(dest)===dest&&clean(basename(dest))&&
    !below(root,dest)&&dest!==root,'separate card path');
  trusted(dirname(dest),true);
  let old;
  if(recording)need(lstatSync(dest,{throwIfNoEntry:false})===undefined,'fresh card');
  else{
    need(trusted(dest,false).size<=4*1024*1024,'bounded card');
    old=file(dest);
    need(sha(old)===pin,'wrong card');
  }
  const x=inspect(root,args);
  if(old)need(old.equals(x.bytes),'recorded layout or evidence changed');
  const result=await round(['ready',...args]);
  need(result.retainedSealMatches===true&&!result.challengeIssued,'check before challenge');
  const after=inspect(root,args);
  need(after.bytes.equals(x.bytes),'changed while checking');
  if(recording)saveCard(dest,x.bytes);
  need(trusted(dest,false).size===x.bytes.length&&file(dest).equals(x.bytes),'card changed');
  return {scope:'PRIVATE_LOCAL_INVENTORY',kind:x.kind,mode:x.mode,files:x.count,bytes:x.total,
    ...(recording?{privateCardSHA256:sha(x.bytes)}:{}),matchesEarlierCard:!recording,
    temporaryLocationDetected:x.maybeTemporary||after.maybeTemporary||temporary(dest),
    checkedPriorAgreement:true,persistenceProved:false,restartProved:false,
    independentCustody:false,outageObserved:false,timeProved:false,challengeIssued:false,
    publicFinality:false,signingEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  inventory(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check private locations, file list, separate card digest, pins and pre-cutoff agreement.');
    process.exitCode=2;
  });
}
