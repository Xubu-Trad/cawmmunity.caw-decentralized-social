// Supplemental, opt-in Linux commands around the original holder and witness.
// Holders never give the witness their book or an individual account.
import {lstatSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {file} from './private-files.mjs';
import {directory,save} from './custody-intake.mjs';
import {pin,distinct} from './custody-visit.mjs';
import {main as holder} from './custody-holder.mjs';
import {witness,issuedForPair} from './custody-witness.mjs';
import {prepare,freeze,included,opening,compare} from './custody-first-check.mjs';

const encode=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
const hash=o=>createHash('sha256').update(encode(o)).digest('hex');
const present=p=>!!lstatSync(p,{throwIfNoEntry:false});
function read(root,key,expected){
  const path=join(root,key+'.json');
  const s=lstatSync(path);
  need(s.isFile()&&s.nlink===1&&s.size>0&&s.size<=16384,'private file');
  const bytes=file(path);
  const v=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes),16384);
  need(encode(v).equals(bytes)&&(expected===undefined||(pin(expected)&&hash(v)===expected)),'private bytes');
  return v;
}
function install(dir,key,v){
  const path=join(dir,key+'.json');
  need(!present(path),'already saved');
  save(path,encode(v));
  return read(dir,key,hash(v));
}
function mask(dir){
  if(!present(join(dir,'blind.json'))){
    need(!present(join(dir,'local.json')),'lost mask');
    install(dir,'blind',{mask:randomBytes(32).toString('hex')});
  }
  const v=read(dir,'blind');
  need(Object.keys(v).length===1&&pin(v.mask),'mask');
  return v.mask;
}

async function reconstruct(params,issued,secret){
  need(params.length===14,'holder inputs');
  const [challenge,revision,prior,side,kind,mode,round,fp,root,...rest]=params;
  need(['example-paths','trial-legacy-zero','trial-paths'].includes(kind),'ordinary book');
  distinct([prior,issued,challenge,secret]);
  const args=[side,kind,mode,round,fp,root,...rest];
  const card=await holder(['attend',...args,revision]);
  const book=await holder(['restore-alone','solo',kind,mode,round,fp,root,prior]);
  const answer=await holder(['answer',...args,challenge]);
  const local=prepare(issued,challenge,card,answer,book,secret);
  return {local,response:answer.response};
}

export async function first(args){
  const [op,dir,issued,...params]=args;
  need(process.platform==='linux'&&pin(issued)&&typeof dir==='string'&&dir.length<=2048,'inputs');
  directory(dir);
  if(op==='hold'){
    need(params.length===14&&!present(join(dir,'frozen.json'))&&
      !present(join(dir,'outcome.json')),'hold before exchange');
    const {local}=await reconstruct(params,issued,mask(dir));
    // A retry must reproduce the same commitment from the same files.
    if(present(join(dir,'local.json')))return read(dir,'local',hash(local.first));
    return install(dir,'local',local.first);
  }
  if(op==='freeze'){
    need(params.length===1&&/^[1-9][0-9]{0,7}$/.test(params[0])&&
      !present(join(dir,'review.json')),'freeze before review');
    const issue=issuedForPair(dir,issued);
    const pair=['a','b'].map(k=>read(dir,k+'-first'));
    const v=freeze(issued,issue,pair,Date.now(),Number(params[0]));
    const frozen=install(dir,'frozen',v);
    return {privateOutput:true,pairPin:hash(frozen)};
  }
  const saved=params.shift();
  distinct([issued,saved]);
  const p=read(dir,'frozen',saved);
  if(op==='audit'){
    need(params.length===1&&pin(params[0]),'review pin');
    const result=witness(['audit',dir,params[0]]);
    const issue=read(dir,'issue',issued),review=read(dir,'review',params[0]);
    const opened=['a','b'].map(k=>read(dir,k+'-opening'));
    const extra=compare(p,issued,issue,review,opened);
    return {...result,...extra,scope:'PRIVATE_COMPARISON_ONLY',externalReviewRequired:true};
  }
  need((op==='release'||op==='open')&&params.length===14&&present(join(dir,'blind.json')),'step');
  const secret=mask(dir);
  const {local,response}=await reconstruct(params,issued,secret);
  read(dir,'local',hash(local.first));
  included(p,issued,local);
  if(op==='release')return {privateOutput:true,response};
  return opening(p,issued,local,secret,read(dir,'outcome'));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  first(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the earlier pins, holder files, assignment, clock separation and later reports.');
    process.exitCode=2;
  });
}
