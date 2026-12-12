// One payment path for the wallet, Journal, profiles and replies. All amounts are raw
// units until display. Historical authorship and the current payee are distinct.
const {Interface,ZeroHash,getAddress,formatEther,id,parseEther,toBeHex}=await import(
  import.meta.url.startsWith('file:')?'ethers':'/ethers.mjs');
const operations=['deposit','withdraw','stake','unstake','post','like','recaw','follow'];
const prices={post:[5000,0],like:[2000,1600],recaw:[4000,2000],follow:[30000,24000]};
const scalar=key=>'function '+key+'(uint256) view returns(uint256)';
const abi=new Interface([
  ...['credit','stake','directEarned','stakingEarned'].map(scalar),
  'function authority(uint256) view returns(address,uint256)',
  'function usernameOf(uint256) view returns(string)',
  'function balanceOf(address) view returns(uint256)',
  'function allowance(address,address) view returns(uint256)',
  'function approve(address,uint256)',
  'function authors(bytes32) view returns(uint256,address,uint256)',
  'function execute((uint8,uint256,uint256,uint256,bytes32,uint256,string))',
  'event Applied(uint256 indexed account,uint256 epoch,uint8 op,uint256 amount,bytes32 target,uint256 targetEpoch)',
  'event Publish(bytes32 indexed post,uint256 indexed account,address indexed writer,uint256 epoch,string body)',
  'event Paid(uint256 indexed recipient,uint256 amount,bool staking)',
  'event Transfer(address indexed from,address indexed to,uint256 amount)',
  'event Approval(address indexed owner,address indexed spender,uint256 amount)'
]);
function check(ok,message='Funded receipt differs from the reviewed action.'){
  if(!ok)throw Error(message);
}
const display=value=>{
  const [whole,fraction]=formatEther(value).split('.');
  return BigInt(whole).toLocaleString('en-US')+(fraction==='0'?'':'.'+fraction);
};
const tokenId=name=>{
  check(/^[a-z0-9]+$/.test(name),'Choose a registered username.');
  return BigInt(id(name));
};
export function actionInfo(kind){
  check(operations.includes(kind));
  return {fee:prices[kind]?.[0]||0,terms:{
    deposit:'move test CAW from this wallet to the username',
    withdraw:'pay the current owner from available NFT credit',
    stake:'lock available credit as stake for this username',
    unstake:'return staked CAW to available NFT credit',
    post:'eligible stakers share 5,000',
    like:'the author name receives 1,600 and stakers share 400',
    recaw:'the author name receives 2,000 and stakers share 2,000',
    follow:'the followed name receives 24,000 and stakers share 6,000'
  }[kind]};
}

async function snapshot(config,provider,name){
  const ledger=getAddress(config.actions.funded), account=tokenId(name);
  const block=await provider.send('eth_getBlockByNumber',['latest',false]);
  const at={blockHash:block.hash,requireCanonical:true};
  async function read(to,method,...args){
    const data=abi.encodeFunctionData(method,args);
    const raw=await provider.send('eth_call',[{to,data},at]);
    const decoded=abi.decodeFunctionResult(method,raw);
    check(abi.encodeFunctionResult(method,decoded)===raw.toLowerCase(),'Invalid account data.');
    return decoded;
  }
  const [[owner,epoch],[credit],[stake],[direct],[rewards]]=await Promise.all([
    read(config.registry,'authority',account),
    ...['credit','stake','directEarned','stakingEarned'].map(key=>read(ledger,key,account))
  ]);
  return {ledger,account,owner,epoch,credit,stake,direct,rewards,read,at};
}
export async function readFunds(config,provider,name){
  const {owner,epoch,credit,stake,direct,rewards}=await snapshot(config,provider,name);
  return {owner,epoch,credit,stake,direct,rewards};
}
export async function prepareAction(config,provider,sender,kind,name,input){
  const {terms,fee}=actionInfo(kind);
  const {ledger,account,owner,epoch,credit,stake,read,at}=await snapshot(config,provider,name);
  check(owner===sender,'Selected account does not own this username.');
  const amount=parseEther(fee?String(fee):input.trim());
  check(amount>0n,'Enter a positive CAW amount.');
  let target=ZeroHash,targetEpoch=0n,body='',recipient='',payee='',original=null,needsApproval=false;
  if(kind==='deposit'){
    const [[wallet],[allowance]]=await Promise.all([
      read(config.token,'balanceOf',owner),read(config.token,'allowance',owner,ledger)]);
    check(wallet>=amount,'Not enough test CAW in this wallet.');
    needsApproval=allowance!==amount;
  }else if(kind==='unstake'){
    check(stake>=amount,'This amount exceeds the username’s stake.');
  }else{
    check(credit>=amount,'Not enough NFT credit. Open Wallet to deposit CAW or unstake.');
  }
  if(kind==='post'){
    check(input.trim() && Array.from(input).length<=420,'Enter 1–420 characters.');
    body=input;
  }else if(fee){
    let destination;
    if(kind==='follow'){
      destination=tokenId(input);
      target=toBeHex(destination,32);
      payee=input;
    }else{
      check(/^0x[0-9a-fA-F]{64}$/.test(input),'Enter an original post transaction hash.');
      const rc=await provider.getTransactionReceipt(input);
      check(rc?.status===1 && rc.to===ledger && rc.hash.toLowerCase()===input.toLowerCase(),
        'Choose a publication from this funded deployment.');
      const events=rc.logs.filter(l=>l.address===ledger && !l.removed)
        .map(l=>abi.parseLog(l)).filter(e=>e?.name==='Publish');
      check(events.length===1,'The original funded post is missing.');
      const pub=events[0].args;
      target=pub.post;
      const [author,writer,version]=await read(ledger,'authors',target);
      check(author===pub.account && writer===pub.writer && version===pub.epoch && writer===rc.from,
        'Publication disagrees with its original author.');
      destination=author;
      [payee]=await read(config.registry,'usernameOf',author);
      check(tokenId(payee)===author);
      original={name:payee,body:pub.body,writer,epoch:String(version)};
    }
    [recipient,targetEpoch]=await read(config.registry,'authority',destination);
    check(targetEpoch>0n && recipient!==owner,'Choose a username owned by another wallet.');
  }
  const action=[operations.indexOf(kind),account,epoch,amount,target,targetEpoch,body];
  const data=abi.encodeFunctionData('execute',[action]);
  const tx=needsApproval?{to:config.token,data:abi.encodeFunctionData('approve',[ledger,amount])}:{to:ledger,data};
  await provider.send('eth_call',[{...tx,from:sender},at]);
  const summary=['@'+name+' · ownership epoch '+epoch,'Available NFT credit '+display(credit)+' CAW · stake '+display(stake)+' CAW',
    kind+' · '+display(amount)+' CAW · '+terms+(fee?' CAW':''),
    payee && 'Recipient @'+payee+' · epoch '+targetEpoch+' · '+recipient,
    original && 'Published by '+original.writer+' at epoch '+original.epoch,
    'Wallet '+sender,'Funded ledger '+ledger,needsApproval && 'Exact deposit approval to token '+config.token];
  return {tx,data,epoch:String(epoch),needsApproval,original,available:display(credit),summary:summary.filter(Boolean).join('\n'),
    payment:{funded:true,kind,name,sender,target:ledger,amount:String(amount),approval:needsApproval,
      epoch:String(epoch),reference:target,targetEpoch:String(targetEpoch),recipient,payee,credit:String(credit),stake:String(stake)}};
}

// Check the receipt against the signed calldata, including the reviewed token ID,
// ownership epochs and direct payout. A social payment is internal to the ledger.
export function verifyFundedPayment(logs,config,record){
  const p=record.payment,{kind,sender,target:ledger}=p;
  const op=operations.indexOf(kind),value=BigInt(p.amount),account=tokenId(p.name);
  check(op>=0 && value>0n && ledger===getAddress(config.actions.funded) &&
    sender===record.sender && p.approval===record.approval && record.to===(p.approval?config.token:ledger));
  const token=[],events=[];
  for(const log of logs){
    const source=getAddress(log.address);
    check(!log.removed && (source===ledger||source===config.token));
    const item=abi.parseLog(log);
    check(item);
    (source===ledger?events:token).push(item);
  }
  const label=display(value)+' CAW';
  if(p.approval){
    check(kind==='deposit' && record.data===abi.encodeFunctionData('approve',[ledger,value]) &&
      !events.length && token.length===1 && token[0].name==='Approval');
    const x=token[0].args;
    check(x.owner===sender && x.spender===ledger && x.amount===value);
    return label+' deposit approval verified';
  }
  const call=abi.decodeFunctionData('execute',record.data)[0];
  check(record.data===abi.encodeFunctionData('execute',[[op,account,p.epoch,value,p.reference,p.targetEpoch,call[6]]]));
  const final=events.pop(),a=final?.args;
  check(final?.name==='Applied' && a.op===BigInt(op) && a.account===account && a.epoch===BigInt(p.epoch) &&
    a.amount===value && a.target===p.reference && a.targetEpoch===BigInt(p.targetEpoch));
  if(kind==='deposit'||kind==='withdraw'){
    const moved=token.filter(e=>e.name==='Transfer'),out=kind==='withdraw';
    check(!events.length && moved.length===1 && token.every(e=>e.name==='Transfer'||(!out && e.name==='Approval')));
    const t=moved[0].args;
    check(t.amount===value && t.from===(out?ledger:sender) && t.to===(out?sender:ledger));
  }else{
    check(!token.length);
    if(!prices[kind])check(!events.length);
    else{
      const [cost,direct]=prices[kind];
      check(value===parseEther(String(cost)));
      if(kind==='post'){
        const pub=events.shift();
        check(pub?.name==='Publish' && pub.args.account===account && pub.args.epoch===a.epoch &&
          pub.args.writer===sender && pub.args.body===call[6] && pub.args.post!==ZeroHash);
      }else{
        const pay=events.shift();
        check(pay?.name==='Paid' && !pay.args.staking && pay.args.recipient===tokenId(p.payee) &&
          pay.args.amount===parseEther(String(direct)));
      }
      const names=new Set();
      let total=0n;
      for(const event of events){
        const x=event.args;
        check(event.name==='Paid' && x.staking && x.recipient!==account && !names.has(x.recipient));
        names.add(x.recipient);
        total+=x.amount;
      }
      check(names.size>0 && names.size<=32 && total===value-parseEther(String(direct)));
    }
  }
  return label+(prices[kind]?' paid from NFT credit':'')+' · '+kind+' verified for @'+p.name+
    (p.payee?' · paid @'+p.payee:'');
}
