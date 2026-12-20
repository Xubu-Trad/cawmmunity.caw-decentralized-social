// Reopen complementary private holdings caches after the last source
// disappears. No provider, network, full state dump or cache writes.
import {lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {file,storeLocation} from '../logbook/private-files.mjs';
import {scopeFor,proofName} from './refill-scope.mjs';
import {chain,need} from './trie.mjs';
import {privateResult,selection,input} from './state.mjs';
import {fromProofs,checkedProofRows,checkpoint} from './account.mjs';
import {start,repair} from './plan.mjs';
import {combine} from './combine.mjs';

const encode=value=>Buffer.from(JSON.stringify(value)+'\n');
const parse=(bytes,limit)=>parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(bytes),limit);
const pathKey=(addr,key)=>addr+'/'+'0x'+key.slice(2).padStart(64,'0');

function local(path,limit){
  const stat=lstatSync(path,{throwIfNoEntry:false});
  if(!stat)return;
  need(stat.size>0&&stat.size<=limit,'record size');
  const bytes=file(path);
  const value=parse(bytes,limit);
  need(encode(value).equals(bytes),'noncanonical cache');
  return value;
}

function loadHeaders(dirs,pins){
  const parts=[];
  let wanted=pins.tip,bytes=0;
  for(let h=pins.end;h>=pins.point;h--){
    let record;
    for(const directory of dirs){
      const row=local(join(directory,'header-'+h+'.json'),8192);
      if(row===undefined)continue;
      chain([row],h,h,wanted);
      if(record)need(isDeepStrictEqual(row,record),'headers differ');
      record=row;
    }
    need(record,'missing header');
    wanted=record[0];
    const part=encode(['header',record]);
    need((bytes+=part.length)<=8388608,'header budget');
    parts.push(part);
  }
  return [Buffer.concat(parts)];
}

function extra(raw,queries,headers,roles,pins){
  // A hand-carried response may satisfy part of the outstanding request.
  // Never let an operator append a different account's valid storage paths.
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8*1024*1024&&queries.length,'unexpected reply');
  const allowed=new Set(queries.flatMap(({params:[addr,keys]})=>keys.map(k=>pathKey(addr,k))));
  const {verified}=checkedProofRows(headers,roles,[raw],pins);
  need(verified.length>0,'empty reply');
  for(const row of verified){
    need(row.storageProof.length>0,'empty paths');
    for(const entry of row.storageProof)need(allowed.delete(pathKey(row.address,entry.key)),'unrequested or repeated key');
  }
  return Buffer.concat(verified.map(encode));
}

export function reopen(paths,pins,{restoreStart=false,replies=[]}={}){
  need(Array.isArray(paths)&&paths.length>=1&&paths.length<=4&&
    typeof restoreStart==='boolean'&&Array.isArray(replies)&&replies.length<=12,'input limits');
  const scope=scopeFor({...pins,compact:false});
  const dirs=paths.map(p=>storeLocation(p,scope));
  need(new Set(dirs).size===dirs.length,'duplicate directory');
  const headers=loadHeaders(dirs,pins);
  const {roles}=pins,programs=new Map(roles);
  const {root:stateRoot}=checkpoint(headers,pins);
  const opening=start(headers,roles,pins);
  const gathered=[],seen=new Set();
  let savedBytes=0,nextReply=0;
  function save(raw){
    need((savedBytes+=raw.length)<=16*1024*1024&&gathered.length<60,'reply budget');
    gathered.push(raw);
  }
  function lookup(queries){
    const n=gathered.length;
    for(const request of queries){
      const name=proofName(request);
      if(seen.has(name))continue;
      seen.add(name);
      need(seen.size<=64,'request budget');
      const [address,storageKeys]=request.params;
      let record;
      for(const dir of dirs){
        const row=local(join(dir,name),192*1024);
        if(row===undefined)continue;
        // Verify every matching duplicate against the exact requested role
        // and keys. A valid copy cannot conceal a damaged sibling.
        const claim=inspectEthereumStateProof(row,{address,storageKeys,stateRoot});
        need(claim.proofVerified&&claim.accountExists&&claim.codeHash===programs.get(address),'wrong retained record');
        record??=row;
      }
      if(record)save(encode(record));
    }
    return gathered.length>n;
  }

  // Read only names regenerated for this request. Do not scan other
  // selections or open unrelated files in anyone's private directory.
  lookup([...opening,...start(headers,roles,pins,{compact:true})]);
  for(let round=0;round<32;round++){
    const missing=repair(headers,roles,gathered,pins,{restoreStart});
    if(!missing.length){
      need(nextReply===replies.length,'unused replies');
      const view=fromProofs(headers,roles,gathered,pins);
      const {bytes}=combine(headers,roles,gathered,pins);
      need(isDeepStrictEqual(view,fromProofs(headers,roles,[bytes],pins))&&
        view.status==='INCOMPLETE_HISTORY'&&view.checkedPublications===0,'holdings mismatch');
      return {missing,view,proofs:bytes};
    }
    if(lookup(missing))continue;
    if(nextReply===replies.length)return {missing};
    save(extra(replies[nextReply++],missing,headers,roles,pins));
  }
  throw Error('plan limit');
}

export function main(args){
  const [mode,strategy,p,n,tip,binding,roleFile,...parts]=args;
  need(!process.stdout.isTTY&&['--plan','--read','--pack'].includes(mode)&&
    ['repair','repair-start'].includes(strategy)&&[p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v))&&roleFile,'arguments');
  const split=parts.indexOf('--');
  const dirs=split<0?parts:parts.slice(0,split);
  const names=split<0?[]:parts.slice(split+1);
  need(dirs.length>=1&&dirs.length<=4&&names.length<=12&&(split===-1||
    names.length>0&&parts.lastIndexOf('--')===split),'files');
  const roles=parse(input(roleFile),2048);
  const pins={roles,point:Number(p),end:Number(n),tip,binding,name:selection()};
  let bytes=0;
  const replies=names.map(path=>{
    const b=file(path);
    need((bytes+=b.length)<=16*1024*1024,'reply budget');
    return b;
  });
  const result=reopen(dirs,pins,{restoreStart:strategy==='repair-start',replies});
  if(mode==='--plan'){
    if(result.missing.length)process.stdout.write(Buffer.concat(result.missing.map(encode)));
    else console.error('Holdings checked. History remains incomplete.');
    return;
  }
  need(!result.missing.length,'missing proofs');
  if(mode==='--pack')process.stdout.write(result.proofs);
  else privateResult(result.view);
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{main(process.argv.slice(2))}
  catch{
    console.error('INCOMPLETE. Check private files, pins, header coverage and the selected repair plan. Use --plan for missing proof requests.');
    process.exitCode=2;
  }
}
