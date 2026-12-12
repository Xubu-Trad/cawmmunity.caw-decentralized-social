// Local, bounded public timeline. Rebuild from current canonical receipts. The
// selected node is still trusted for the checkpoint, storage reads and finality.
import {readFileSync} from 'node:fs';
import {Interface,Transaction,ZeroAddress,formatEther,getAddress,id,toQuantity} from 'ethers';
import {readFeedHead} from './discover-following.mjs';
import {completeFeedLogs} from './complete-feed-logs.mjs';
import {verifyRuntime} from './verify-runtime.mjs';
import {capturePostCapsule} from './post-capsule.mjs';
import {verifyPostCapsule} from './verify-post-capsule.mjs';
import {verifiedRecaw,recawTopic} from './verified-recaw.mjs';
import {verifyCredits} from './verify-action-credits.mjs';

const {contracts}=JSON.parse(readFileSync(new URL('./disposable-runtime.json',import.meta.url)));
const address=role=>contracts[role].address;
const registry=new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)',
  'function usernameOf(uint256) view returns(string)',
  'function ownerOf(uint256) view returns(address)',
  'function authority(uint256) view returns(address,uint256)'
]);
const vault=new Interface(['function credits(uint256) view returns(uint256)']);
const published=new Interface(['event Published(uint256 indexed tokenId,address indexed author,string name,string body,uint256 fee)']);
const credit='event Credit(address indexed staker,uint256 weight,uint256 amount)';
const follows=new Interface([credit,
  'event Followed(string name,string target,address indexed payer,address indexed recipient,uint256 eligible)',
  'function follow(string,string,address,address[])',
  'function following(bytes32,bytes32) view returns(bool)'
]);
const likes=new Interface([credit,
  'event Liked(bytes32 indexed post,address indexed payer,address indexed author,string name,uint256 eligible)',
  'function like(string,bytes32,address[],(uint256,bytes,bytes,bytes))',
  'function liked(bytes32,bytes32) view returns(bool)'
]);
const recaws=new Interface(['function reposted(bytes32,bytes32) view returns(bool)']);

function requireMatch(ok,message){
  if(!ok)throw Error(message);
}

// All five event streams walk the same branch. Share immutable block reads only
// within one snapshot. Never memoize a height lookup or the final head check.
function sharedBlocks(rpc){
  const blocks=new Map();
  return (method,args)=>{
    if(method!=='eth_getBlockByHash'||args[1]!==false)return rpc(method,args);
    if(!blocks.has(args[0]))blocks.set(args[0],rpc(method,args));
    return blocks.get(args[0]);
  };
}

async function* stream(rpc,head,role,topic,label,limit,withReceipt=false){
  let count=0;
  for await(const log of completeFeedLogs(rpc,head,address(role),topic,label,withReceipt)){
    requireMatch(++count<=limit,label+' history exceeds this local reader’s limit of '+limit+'.');
    yield log;
  }
}

function compare(a,b){
  return Number(a.blockNumber)-Number(b.blockNumber) || Number(a.logIndex)-Number(b.logIndex);
}

async function identities(rpc,head,call){
  const history=new Map(),profiles=new Map();
  for await(const log of stream(rpc,head,'registry',registry.getEvent('Transfer').topicHash,'Username transfer',256)){
    const {tokenId,from,to}=registry.parseLog(log).args;
    if(!history.has(tokenId))history.set(tokenId,[]);
    history.get(tokenId).push({blockNumber:log.blockNumber,logIndex:log.logIndex,from,to});
  }
  requireMatch(history.size<=64,'More than 64 profiles in this local deployment.');
  for(const [tokenId,changes] of history){
    let current=ZeroAddress,epoch=0n;
    for(const change of changes.sort(compare)){
      requireMatch(change.from===current && change.to!==ZeroAddress,'Broken username ownership history.');
      if(current!==change.to)epoch++;
      change.epoch=epoch;
      current=change.to;
    }
    const [[name],[owner,version],[nftOwner],[balance]]=await Promise.all([
      call('registry',registry,'usernameOf',[tokenId]),call('registry',registry,'authority',[tokenId]),
      call('registry',registry,'ownerOf',[tokenId]),call('vault',vault,'credits',[tokenId])
    ]);
    requireMatch(/^[a-z0-9]+$/.test(name) && BigInt(id(name))===tokenId &&
      owner===current && nftOwner===owner && version===epoch,'Username or owner disagrees with transfer history.');
    profiles.set(name,{name,owner,tokenId:String(tokenId),epoch:String(epoch),credit:formatEther(balance),following:[]});
  }
  // A sale changes the current profile owner, not the author of an earlier post.
  function authorityAt(tokenId,log,allowUnminted=false){
    const previous=history.get(tokenId)?.findLast(change=>compare(change,log)<0);
    if(!previous && allowUnminted)return null;
    requireMatch(previous,'Social action precedes the username registration.');
    return {owner:previous.to,epoch:previous.epoch};
  }
  function checkOwner(name,account,log){
    requireMatch(authorityAt(BigInt(id(name)),log).owner===account,'Social action disagrees with NFT ownership at that block.');
  }
  return {profiles,checkOwner,authorityAt};
}

function verifyReaction(log,isFollow){
  const iface=isFollow?follows:likes,role=isFollow?'follow':'likes';
  const tx=Transaction.from(log.txBytes);
  const args=iface.parseLog(log).args;
  const action=iface.parseTransaction({data:tx.data});
  requireMatch(tx.hash===log.transactionHash && tx.chainId===1337n && tx.value===0n &&
    tx.to===address(role) && tx.from===args.payer && action?.name===(isFollow?'follow':'like') &&
    action.args[0]===args.name && (isFollow?
      action.args[1]===args.target && action.args[2]===args.recipient : action.args[1]===args.post),
    'Signed social action disagrees with its receipt.');
  const requested=action.args[isFollow?3:2];
  const logs=log.receiptLogs.map(([emitter,topics,data])=>({address:getAddress(emitter),topics,data}));
  const events=logs.filter(l=>l.address===tx.to).map(l=>iface.parseLog(l));
  requireMatch(events.pop()?.name===(isFollow?'Followed':'Liked') && events.length===requested.length,
    'Incomplete social action credits.');
  verifyCredits({rc:{logs},tokenAddress:address('token'),payer:tx.from,recipient:args.recipient??args.author,
    requested,events,eligible:args.eligible,direct:isFollow?'24000':'1600',poolShare:isFollow?'6000':'400'});
  return args;
}

export async function readSocial(source,pin=null,ledgerAddress=null){
  const rpc=sharedBlocks(source),head=await readFeedHead(rpc,pin);
  const runtime=await verifyRuntime(rpc,head.hash);
  requireMatch(runtime.block===head.number,'Selected height disagrees with the checked block.');
  const at={blockHash:head.hash,requireCanonical:true};
  async function call(role,iface,method,args){
    const data=iface.encodeFunctionData(method,args);
    const result=await rpc('eth_call',[{to:role==='funded'?getAddress(ledgerAddress):address(role),data},at]);
    const decoded=iface.decodeFunctionResult(method,result);
    requireMatch(iface.encodeFunctionResult(method,decoded)===result.toLowerCase(),'Invalid social state response.');
    return decoded;
  }
  const {profiles,checkOwner,authorityAt}=await identities(rpc,head,call);
  const items=[],liked=[],seen=new Set();
  async function add(post,log){
    requireMatch(!seen.has(post.hash) && items.length<64,'Duplicate activity or more than 64 local posts.');
    seen.add(post.hash);
    const block=await rpc('eth_getBlockByHash',[log.blockHash,false]);
    items.push({post:{...post,timestamp:Number(block.timestamp)},height:Number(log.blockNumber),index:Number(log.transactionIndex)});
  }
  let funded;
  if(ledgerAddress!==null){
    const {readFunded}=await import('./lifecycle/reader.mjs');
    funded=await readFunded({rpc,head,call,profiles,authorityAt,add,liked,compare,
      registry:address('registry'),token:address('token'),ledger:getAddress(ledgerAddress)});
  }else{
    await readLegacy({rpc,head,call,profiles,checkOwner,add,liked});
  }
  const last=await readFeedHead(rpc,pin);
  if(last?.hash!==head.hash || last.number!==head.number)
    throw Object.assign(Error('Head changed during social refresh. Retry.'),{code:'SOCIAL_HEAD_CHANGED'});
  items.sort((a,b)=>b.height-a.height || b.index-a.index);
  const list=[...profiles.values()].sort((a,b)=>a.name.localeCompare(b.name,'en'));
  for(const profile of list)profile.following.sort();
  return {head:head.hash,height:head.number,items,profiles:list,likes:liked,...(funded?{funded}:{})};
}

async function readLegacy({rpc,head,call,profiles,checkOwner,add,liked}){
  const originals=new Map();
  for await(const log of stream(rpc,head,'posts',published.getEvent('Published').topicHash,'Publication',64)){
    const archive=await capturePostCapsule(rpc,log.blockHash,log.transactionHash);
    const post=verifyPostCapsule(archive,log.blockHash,log.transactionHash);
    const args=published.parseLog(log).args;
    requireMatch(post.name===args.name && post.author===args.author && post.body===args.body &&
      toQuantity(post.transactionIndex??0)===log.transactionIndex,'Publication disagrees with checked receipt.');
    checkOwner(post.name,post.author,log);
    originals.set(post.hash,{author:post.author,log});
    await add({kind:'post',...post},log);
  }
  function checkOriginal(log,hash,author){
    const original=originals.get(hash);
    requireMatch(original?.author===author && compare(original.log,log)<0,
      'Reaction disagrees with the original publication.');
  }
  const names=new Set(profiles.keys());
  for await(const log of stream(rpc,head,'recaw',recawTopic,'reCAW',64,true)){
    const post=await verifiedRecaw(rpc,log,contracts,names);
    requireMatch(post,'Unknown reCAW identity.');
    checkOriginal(log,post.originalHash,post.author);
    checkOwner(post.name,Transaction.from(log.txBytes).from,log);
    const [reposted]=await call('recaw',recaws,'reposted',[post.originalHash,id(post.name)]);
    requireMatch(reposted,'ReCAW disagrees with checkpoint state.');
    await add(post,log);
  }
  for await(const log of stream(rpc,head,'follow',follows.getEvent('Followed').topicHash,'Follow',256,true)){
    const {name,target,payer,recipient}=verifyReaction(log,true);
    checkOwner(name,payer,log);
    checkOwner(target,recipient,log);
    const [following]=await call('follow',follows,'following',[id(name),id(target)]);
    const targets=profiles.get(name).following;
    requireMatch(following && !targets.includes(target),'Follow disagrees with checkpoint state.');
    targets.push(target);
  }
  for await(const log of stream(rpc,head,'likes',likes.getEvent('Liked').topicHash,'Like',256,true)){
    const {name,post:hash,payer,author}=verifyReaction(log,false);
    checkOwner(name,payer,log);
    checkOriginal(log,hash,author);
    const [active]=await call('likes',likes,'liked',[hash,id(name)]);
    requireMatch(active && !liked.some(item=>item.name===name && item.hash===hash),'Like disagrees with checkpoint state.');
    liked.push({name,hash});
  }
}
