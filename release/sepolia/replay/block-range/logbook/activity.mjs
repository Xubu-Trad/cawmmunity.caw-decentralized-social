// Disposable public-action views over verified receipts only. No API,
// website login, wallet, supplier index, storage of names or remote search.
import {readSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {input,privateResult} from '../state/state.mjs';
import {hash,need} from '../state/trie.mjs';
import {recover,flags} from './recover.mjs';

const normal=s=>s.normalize('NFKC').toLowerCase();
const id=s=>typeof s==='string'&&/^0x[0-9a-f]{64}$/.test(s);
const nameKey=s=>{
  need(typeof s==='string'&&/^[a-z0-9]{1,64}$/.test(s),'exact name');
  return hash(Buffer.from(s));
};
const latestFirst=items=>items.slice().reverse();
const tags=s=>Array.from(normal(s).matchAll(/(?:^|[^\p{L}\p{N}\p{M}_])#([\p{L}\p{N}\p{M}_]+)/gu),m=>m[1]);

export function containsTag(body,query){
  const term=normal(query);
  need(/^#[\p{L}\p{N}\p{M}_]+$/u.test(term),'exact tag');
  return tags(body).includes(term.slice(1));
}

export function timeline(files,{end,tip,binding},height=end){
  const h=recover(files,{end,tip,binding,points:[height],includeActivity:true});
  return fromHistory(h,height);
}

// The archive reader provides an independently rechecked receipt history.
export function fromHistory(h,height=h.end){
  const {end,binding}=h;
  const v=h.views.get(height);
  const events=h.events.filter(x=>x.height<=height);
  const posts=new Map(),income=new Map(),seen=new Set();
  const counts={publish:0,like:0,recaw:0,follow:0};
  let differentRecipient=0;
  for(const a of v.records.values())for(const p of a.posts??[]){
    need(!posts.has(p.ID)&&p.Block<=height,'post height or identity');
    posts.set(p.ID,{...p,token:a.tokenId,holderAtView:a.owner,epochAtView:a.Epoch,
      likes:0,reCAWs:0});
  }
  for(const e of events){
    const key=e.blockHash+'/'+e.receiptIndex;
    need(!seen.has(key)&&Object.hasOwn(counts,e.kind)&&v.records.has(e.actor),'event identity');
    seen.add(key);counts[e.kind]++;
    need(BigInt(e.charge)===BigInt(e.direct)+BigInt(e.pool),'allocation');
    if(e.kind==='publish'){
      const post=posts.get(e.post);
      need(post&&post.token===e.actor&&post.Writer===e.actorHolder&&e.actorEpoch===post.Epoch&&
        !post.blockHash&&post.Block===e.height&&e.recipient===null,'authorship');
      post.blockHash=e.blockHash;
      continue;
    }
    need(v.records.has(e.recipient)&&e.actor!==e.recipient,'recipient');
    income.set(e.recipient,(income.get(e.recipient)??0n)+BigInt(e.direct));
    if(e.kind==='follow'){need(e.post===null,'follow target');continue}
    const post=posts.get(e.post);
    need(post?.blockHash&&post.token===e.recipient,'earlier publication');
    post[e.kind==='like'?'likes':'reCAWs']++;
    if(post.Writer!==e.recipientHolder)differentRecipient++;
  }
  need(counts.publish===v.posts&&posts.size===v.posts,'complete posts');
  // Compare cumulative direct earnings only. They may have already been
  // spent, staked or withdrawn. Never add them to current credit.
  for(const a of v.records.values())need(BigInt(a.Direct)===(income.get(a.tokenId)??0n),'earned totals');
  const ordered=Array.from(posts.values()).sort((a,b)=>b.Sequence-a.Sequence);
  const summary={scope:'LOCAL_RECEIPT_ACTIVITY',height,end,names:v.records.size,counts,
    failedThroughPoint:v.reverted,actionsCreditingDifferentHolderThanWriter:differentRecipient,
    directMatched:true,submissionEnabled:false,privateMessaging:false,...flags};
  function byToken(token){
    const a=v.records.get(token);
    need(a,'unknown name at height');
    const received=events.filter(e=>e.recipient===token),sent=events.filter(e=>e.actor===token);
    const refs=new Set([...sent,...received].map(e=>e.post).filter(Boolean));
    return {token,holderAtView:a.owner,epochAtView:a.Epoch,
      credit:a.Credit,stake:a.Stake,earnedDirect:a.Direct,rewards:a.Rewards,pending:a.Pending,
      incoming:latestFirst(received),outgoing:latestFirst(sent),
      followers:received.filter(e=>e.kind==='follow').map(e=>e.actor),
      following:sent.filter(e=>e.kind==='follow').map(e=>e.recipient),
      posts:ordered.filter(p=>refs.has(p.ID)).map(p=>({...p}))};
  }
  function find(query){
    need(typeof query==='string'&&Buffer.byteLength(query)<=2048&&query.trim(),'search');
    const s=normal(query.trim());
    if(s.startsWith('@')){
      const token=nameKey(s.slice(1));
      return ordered.filter(p=>p.token===token);
    }
    if(s.startsWith('#')){
      need(/^#[\p{L}\p{N}\p{M}_]+$/u.test(s),'exact tag');
      return ordered.filter(p=>containsTag(p.Body,s));
    }
    return ordered.filter(p=>normal(p.Body).includes(s));
  }
  // A reference contains only a version, program binding, publication
  // block and original post ID. Changing forks cannot retarget it.
  function bookmark(postID){
    const p=posts.get(postID);
    need(id(postID)&&p?.blockHash,'no post in this history');
    return ['caw1',binding,p.blockHash,postID].join('/');
  }
  function resolveBookmark(s){
    need(typeof s==='string'&&s.length<=220,'reference');
    const [version,program,block,postID,...rest]=s.split('/');
    need(version==='caw1'&&/^[a-f0-9]{64}$/.test(program)&&id(block)&&id(postID)&&!rest.length,'reference');
    const p=posts.get(postID);
    if(program!==binding||p?.blockHash!==block)return {available:false};
    return {available:true,post:{...p}};
  }
  return {summary,byName:name=>structuredClone(byToken(nameKey(name))),
    byToken:token=>structuredClone(byToken(token)),
    find:q=>structuredClone(find(q)),bookmark,resolveBookmark};
}

function query(){
  const b=Buffer.alloc(2051);
  let n=0;
  while(n<b.length){
    const k=readSync(0,b,n,b.length-n,null);if(!k)break;n+=k;
  }
  need(n<b.length,'input size');
  const s=new TextDecoder('utf8',{fatal:true}).decode(b.subarray(0,n)).replace(/\r?\n$/,'');
  need(s.length&&!/[\x00-\x1f\x7f]/.test(s),'one line');
  return s;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,n,last,tip,binding,...paths]=process.argv.slice(2);
    need(['summary','activity','find','save','open'].includes(mode)&&paths.length===3&&
      [n,last].every(x=>/^[1-9][0-9]{0,3}$/.test(x)),'arguments');
    const result=timeline(paths.map(p=>input(p)),{end:Number(last),tip,binding},Number(n));
    if(mode==='summary')privateResult(result.summary);
    else{
      const run={activity:result.byName,find:result.find,save:result.bookmark,open:result.resolveBookmark};
      privateResult({...result.summary,localResult:run[mode](query())});
    }
  }catch{
    console.error('INCOMPLETE. Check the pinned history, program identity, point and local input.');
    process.exitCode=2;
  }
}
