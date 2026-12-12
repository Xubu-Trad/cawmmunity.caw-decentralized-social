// Replay successful, directly signed ledger calls from the selected local branch.
// The local node still supplies the checkpoint and storage reads. Receipt and
// transaction roots are checked by completeFeedLogs before any action is used.
import {AbiCoder,Interface,Transaction,ZeroHash,formatEther,id,keccak256,parseEther} from 'ethers';
import {completeFeedLogs} from '../complete-feed-logs.mjs';
import {fundedAbi,verifyFundedRuntime} from './runtime.mjs';

const names=new Interface(fundedAbi);
const tokenABI=new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 amount)',
  'function balanceOf(address) view returns(uint256)'
]);
const [deposit,withdraw,stake,unstake,publish,like,recaw,follow]=[0n,1n,2n,3n,4n,5n,6n,7n];
const fees=new Map([[publish,5000n],[like,2000n],[recaw,4000n],[follow,30000n]]);
const direct=new Map([[publish,0n],[like,1600n],[recaw,2000n],[follow,24000n]]);
const unit=parseEther('1');
const coder=AbiCoder.defaultAbiCoder();

function check(ok,message){
  if(!ok)throw Error('Funded account: '+message);
}

function signedCall(log,ledger,token,authorityAt,accounts){
  const tx=Transaction.from(log.txBytes);
  const parsed=names.parseTransaction({data:tx.data});
  check(parsed?.name==='execute' || parsed?.name==='executeWithNames','unexpected ledger method.');
  const [action,owned]=parsed.args;
  const {account,epoch,op,amount,target,targetEpoch,body}=action;
  const {owner,epoch:atEpoch}=authorityAt(account,log);
  check(tx.hash===log.transactionHash && tx.chainId===1337n && tx.value===0n && tx.to===ledger &&
    tx.from===owner && epoch===atEpoch,'signed transaction disagrees with NFT authority.');
  if(owned){
    const expected=[...accounts.keys()].filter(key=>authorityAt(key,log,true)?.owner===owner)
      .sort((a,b)=>a<b?-1:a>b?1:0);
    check(op>=publish && owned.length===expected.length && owned.every((x,i)=>x===expected[i]),
      'incomplete payer ownership witness.');
  }
  check(amount>0n && (op===publish ? body.length>0 && [...body].length<=420 : body==='') &&
    (op>publish || target===ZeroHash && targetEpoch===0n),'invalid action fields.');

  // Check the exact token movement for each vault crossing, allowing the
  // captured token to also emit an Approval. Internal accounting moves no tokens.
  const events=[],transfers=[];
  for(const [address,topics,data] of log.receiptLogs){
    if(address===ledger.toLowerCase())events.push({topics,data});
    if(address===token.toLowerCase() && topics[0]===tokenABI.getEvent('Transfer').topicHash)
      transfers.push(tokenABI.parseLog({topics,data}).args);
  }
  if(op===deposit || op===withdraw){
    const [from,to]=op===deposit?[owner,ledger]:[ledger,owner];
    check(transfers.length===1 && transfers[0].from===from && transfers[0].to===to &&
      transfers[0].amount===amount,'vault transfer mismatch.');
  }else check(!transfers.length,'unexpected token movement.');

  function expect(name,...args){
    const actual=events.shift(),expected=names.encodeEventLog(names.getEvent(name),args);
    check(actual?.data===expected.data && JSON.stringify(actual.topics)===JSON.stringify(expected.topics),
      name+' receipt differs from the signed action or fee distribution.');
  }
  function finish(){
    expect('Applied',account,epoch,op,amount,target,targetEpoch);
    check(!events.length,'unaccounted ledger events.');
  }
  return {owner,action,expect,finish};
}

function movePrincipal(account,op,amount,members,pool){
  if(op===deposit){account.credit+=amount;return;}
  if(op===unstake){
    check(account.stake>=amount,'unstake exceeds principal.');
    const index=members.indexOf(account);
    pool.reset(index);
    account.stake-=amount;
    account.credit+=amount;
    if(!account.stake){
      // Preserve the exact pool order for integer rounding on later actions.
      pool.reset(members.length-1);
      members[index]=members.at(-1);
      members.pop();
    }
    return;
  }
  check(account.credit>=amount,'spend exceeds liquid credit.');
  account.credit-=amount;
  if(op===stake){
    if(!account.stake)members.push(account);
    pool.reset(members.indexOf(account));
    account.stake+=amount;
  }
}

// Independent eager replay. Split every receipt down to individual names,
// even though the contract can leave rewards pending at a subtree root.
function rewardPool(members){
  const carry=new Map();
  let width=1;
  function reset(index){
    while(width<members.length)width*=2;
    for(let span=2;span<=width;span*=2)carry.delete(span+':'+Math.floor(index/span));
  }
  function pay(amount,excluded,expect){
    const prefix=[0n],credits=[];
    for(const [i,m] of members.entries()){
      if(excluded.has(i))reset(i);
      prefix.push(prefix[i]+(excluded.has(i)?0n:m.stake));
    }
    const eligible=prefix.at(-1);
    check(eligible>0n,'missing eligible stake.');
    expect('PoolReward',amount,eligible);
    const weight=(i,n)=>prefix[Math.min(i+n,members.length)]-prefix[Math.min(i,members.length)];
    function split(i,span,value){
      const total=weight(i,span);
      if(!total){check(value===0n,'payment to empty branch.');return;}
      if(span===1){
        const member=members[i];
        member.stakingEarned+=value;
        member.credit+=value;
        credits.push({staker:'@'+member.profile.name,weight:formatEther(member.stake),amount:formatEther(value)});
        return;
      }
      const key=span+':'+i/span,half=span/2;
      const scaled=value*weight(i,half)+(carry.get(key)??0n);
      const left=scaled/total;
      carry.set(key,scaled%total);
      split(i,half,left);
      split(i+half,half,value-left);
    }
    split(0,width,amount);
    for(const i of excluded)reset(i);
    return credits;
  }
  return {reset,pay};
}

export async function readFunded({rpc,head,call,profiles,authorityAt,add,liked,compare,registry,token,ledger}){
  await verifyFundedRuntime(rpc,head.hash,registry,token,ledger);
  const read=(method,...args)=>call('funded',names,method,args);
  const accounts=new Map(),members=[],posts=new Map(),logs=[],reactions=new Set();
  const pool=rewardPool(members);
  for(const profile of profiles.values()){
    const tokenId=BigInt(profile.tokenId);
    accounts.set(tokenId,{id:tokenId,profile,credit:0n,stake:0n,directEarned:0n,stakingEarned:0n});
  }
  for await(const event of completeFeedLogs(rpc,head,ledger,names.getEvent('Applied').topicHash,'Funded action',true)){
    check(logs.length<512,'more than 512 actions on this local chain.');
    logs.push(event);
  }
  for(const log of logs.sort(compare)){
    const {owner,action,expect,finish}=signedCall(log,ledger,token,authorityAt,accounts);
    const {op,amount,account,epoch,body,target,targetEpoch}=action;
    const payer=accounts.get(account);
    check(payer,'unknown payer.');
    movePrincipal(payer,op,amount,members,pool);
    if(op<=unstake){finish();continue;}
    check(fees.has(op) && amount===fees.get(op)*unit,'fee mismatch.');
    const share=direct.get(op)*unit;
    const base={name:payer.profile.name,hash:log.transactionHash,blockHash:log.blockHash,epoch:String(epoch)};
    let post;
    if(op===publish){
      const postId=keccak256(coder.encode(['uint256','address','uint256','uint256','uint256','bytes32'],
        [1337n,ledger,posts.size+1,account,epoch,id(body)]));
      expect('Publish',postId,account,owner,epoch,body);
      const [author,writer,version]=await read('authors',postId);
      check(author===account && writer===owner && version===epoch,'post attribution mismatch.');
      post={...base,kind:'post',author:owner,body,postId};
      posts.set(postId,{account,post});
    }else{
      const original=posts.get(target);
      const recipient=accounts.get(op===follow?BigInt(target):original?.account);
      check(recipient,'missing original post or recipient.');
      const at=authorityAt(recipient.id,log);
      check(at.owner!==owner && at.epoch===targetEpoch,'recipient epoch mismatch.');
      const operation=op===like?'liked':op===recaw?'reposted':'following';
      const key=[operation,account,target].join(':');
      const [active]=await read(operation,account,op===follow?recipient.id:target);
      check(active && !reactions.has(key),'duplicate or missing '+operation+' record.');
      reactions.add(key);
      expect('Paid',recipient.id,share,false);
      recipient.credit+=share;
      recipient.directEarned+=share;
      if(op===follow)payer.profile.following.push(recipient.profile.name);
      if(op===like)liked.push({name:payer.profile.name,hash:original.post.hash});
      if(op===recaw)post={...base,kind:'recaw',body:original.post.body,postId:target,
        author:original.post.author,originalHash:original.post.hash,originalName:original.post.name,
        recipientName:recipient.profile.name,authorCredit:formatEther(share)};
    }
    const excluded=new Set();
    for(const [i,m] of members.entries())if(authorityAt(m.id,log).owner===owner)excluded.add(i);
    const credits=pool.pay(amount-share,excluded,expect);
    finish();
    if(post)await add({...post,credits},log);
  }

  let totalCredit=0n,totalStake=0n;
  const fields=['credit','stake','directEarned','stakingEarned'];
  for(const account of accounts.values()){
    const profile=account.profile;
    profile.legacyCredit=profile.credit;
    await Promise.all(fields.map(async field=>{
      const [value]=await read(field,account.id);
      check(value===account[field],field+' disagrees with replay for @'+profile.name+'.');
      profile[field]=formatEther(value);
    }));
    totalCredit+=account.credit;
    totalStake+=account.stake;
  }
  const [[liquid],[principal],[sequence],[count],[balance]]=await Promise.all([
    read('totalCredit'),read('totalStake'),read('sequence'),read('memberCount'),
    call('token',tokenABI,'balanceOf',[ledger])
  ]);
  check(sequence===BigInt(posts.size) && count===BigInt(members.length),'post or stake count mismatch.');
  check(liquid===totalCredit && principal===totalStake && balance>=liquid+principal,'vault reconciliation failed.');
  for(const [i,member] of members.entries()){
    const [tokenId]=await read('memberAt',i);
    check(member.id===tokenId,'stake pool order mismatch.');
  }
  return {address:ledger,totalCredit:formatEther(totalCredit),totalStake:formatEther(totalStake),
    vaultBalance:formatEther(balance),members:members.map(m=>m.profile.name)};
}
