// A second, disposable view over the recovered bytes. Re-run the pinned
// replay every time. Never consume a supplied index or a claimed balance.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {basis} from './evidence.mjs';
import {executable} from '../tip.mjs';
import {readBytes,pathOf,hash,height} from './capture.mjs';

function canonical(v){
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(v===null||typeof v!=='object'){
    assert(typeof v!=='number'||Number.isSafeInteger(v));
    return JSON.stringify(v).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  }
  return '{'+Object.keys(v).sort().map(k=>canonical(k)+':'+canonical(v[k])).join(',')+'}';
}
// Same field normalization and ASCII JSON as ../eels/compare.py.
export function identity(view){
  const {contractsMatched,gethStorageRoots,...state}=view;
  assert([0,4].includes(contractsMatched)&&gethStorageRoots&&!('canonicalRoots' in state));
  return createHash('sha256').update(canonical({...state,canonicalRoots:gethStorageRoots})).digest('hex');
}
export function open(reader,lock,folder,end,tip,at){
  assert(height(end)&&height(at)&&at>=4&&at<=end&&hash(tip));
  const dir=pathOf(folder);
  const input=readBytes(join(dir,'blocks.rlp'),16<<20);
  const nodes=readBytes(join(dir,'end.nodes'),2<<20);
  const scratch=mkdtempSync(join(tmpdir(),'archive-read-'));
  const previous=at!==end;
  let answer;
  try{
    const path=join(scratch,'terminal');
    writeFileSync(path,nodes,{flag:'wx',mode:0o600});
    answer=executable(reader,lock,previous?'--rewind':'--rlp',end,tip,at,path,input);
  }finally{rmSync(scratch,{recursive:true,force:true})}
  const v=answer.Verified;
  assert(v.head===tip&&v.height===end&&v.contractsMatched===4);
  assert(answer.AuthorityRecovered===false&&answer.PublicFinality===false);
  const view=previous?answer.Earlier.Derived:v;
  assert.equal(view.height,at);
  assert.equal(view.contractsMatched,previous?0:4);
  if(previous)assert.equal(answer.Earlier.EarlierAccountProof,false);
  const list=[],accounts=new Map();
  for(const [name,item] of Object.entries(view.names)){
    assert(/^[a-z0-9]{1,64}$/.test(name)&&hash(item.tokenId));
    accounts.set(name,item);
    for(const post of item.posts??[]){
      assert(hash(post.ID)&&post.Block<=at&&typeof post.Body==='string');
      list.push({name,token:item.tokenId,id:post.ID,height:post.Block,sequence:post.Sequence,
        author:post.Writer,epochAtPublication:post.Epoch,body:post.Body});
    }
  }
  list.sort((a,b)=>a.height-b.height||a.sequence-b.sequence);
  const byID=new Map(list.map(post=>[post.id,post]));
  assert.equal(byID.size,list.length);
  const normalize=s=>s.normalize('NFKC').toLowerCase();
  const info={
    scope:'LOCAL_CONTRACT_REPLAY',end,tip,height:at,comparison:identity(view),terminal:identity(v),
    directContractProofsAtSelection:view.contractsMatched,terminalProofs:4,
    usernames:accounts.size,posts:list.length,applicationCalls:0,signingAuthority:false,
    externalCustodyProved:false,publicFinality:false
  };
  return {
    info,evidence:basis(answer,at,end,tip),
    account(name){
      const selected=accounts.get(name);
      assert(selected,'no such name in recovered state');
      const {posts,...data}=selected;
      return {name,...data,posts:(posts??[]).map(x=>x.ID)};
    },
    find(q){
      assert(typeof q==='string'&&q.trim()&&q.length<=420,'local search');
      const term=normalize(q.trim());
      return list.filter(p=>term.startsWith('@')?'@'+p.name===term:normalize(p.body).includes(term));
    },
    post(id){
      assert(hash(id)&&byID.has(id),'no such post at this height');
      return byID.get(id);
    }
  };
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [reader,lock,dir,end,tip,at,mode='report',...data]=process.argv.slice(2);
    assert(/^\d{1,4}$/.test(end)&&/^\d{1,4}$/.test(at));
    const results=open(reader,lock,dir,+end,tip,+at);
    const response={...results.info,evidence:results.evidence};
    if(mode==='report')assert.equal(data.length,0);
    else{
      assert(['account','find','post'].includes(mode)&&data.length===1);
      response.privateLocalResult=results[mode](data[0]);
    }
    console.log(JSON.stringify(response,null,2).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
      c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')));
  }catch{
    console.error('INCOMPLETE. browse.mjs CHECK LOCK DIR END TIP AT [report|account NAME|find QUERY|post ID]');
    process.exitCode=1;
  }
}
