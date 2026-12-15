// Only the caller can authenticate a block and run Geth. Never pass a saved
// summary as execution. Supply the deployment record and digest separately.
import {createRequire} from 'node:module';
import {descriptor,signedCandidate,reconstruct} from '../../browser/continuity/match.mjs';
import {isHash} from '../../browser/adapter/wallet.mjs';
import {accountChange} from '../account-change.mjs';

const {Interface,ZeroAddress,ZeroHash,getAddress,id,toQuantity,keccak256}=
  createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');
const tokenEvents=new Interface([
  'event Transfer(address indexed from,address indexed to,uint256 value)',
  'event Approval(address indexed owner,address indexed spender,uint256 value)'
]);
const ledgerEvents=new Interface([
  'event Publish(bytes32 indexed post,uint256 indexed account,address indexed writer,uint256 epoch,string body)',
  'event Applied(uint256 indexed account,uint256 epoch,uint8 op,uint256 amount,bytes32 target,uint256 targetEpoch)'
]);
const sink='0xdEAD000000000000000042069420694206942069';
function check(ok,what){
  if(!ok)throw Error('Funded receipt mismatch: '+what);
}
function exact(log,address,abi,event,args){
  const {data,topics}=abi.encodeEventLog(abi.getEvent(event),args);
  check(log && getAddress(log.address)===address && data===log.data &&
    JSON.stringify(topics)===JSON.stringify(log.topics),event);
}

function checkEvents(logs,c,candidate){
  const wallet=c.FundedWallet.address,ledger=c.FundedNames.address;
  const registry=c.CawUsernameRegistration.address,token=c.TestCaw.address;
  const {method,args}=candidate;
  const applied=method==='execute'?args[0]:null;
  let i=0;
  if(method==='register' || applied?.[0]===0n){
    const fee=applied?applied[3]:args[1];
    exact(logs[i++],token,tokenEvents,'Approval',[wallet,applied?ledger:registry,fee]);
    exact(logs[i++],token,tokenEvents,'Transfer',[wallet,applied?ledger:sink,fee]);
  }else if(applied?.[0]===1n){
    exact(logs[i++],token,tokenEvents,'Transfer',[ledger,wallet,applied[3]]);
  }
  // accountChange verifies Transfer, Paid and PoolReward and both balances.
  // Exclude additional logs, including unrelated receiver callbacks.
  if(!applied){
    check(logs.length===i+1 && getAddress(logs[i].address)===registry,'NFT event');
    return;
  }
  const [op,account,epoch,amount,target,targetEpoch,body]=applied;
  let post;
  if(op===4n){
    post=logs[i]?.topics?.[1];
    check(isHash(post) && post!==ZeroHash,'post identifier');
    exact(logs[i++],ledger,ledgerEvents,'Publish',[post,account,wallet,epoch,body]);
  }else if(op>4n){
    check(logs[i++]?.topics?.[0]===id('Paid(uint256,uint256,bool)'),'direct payout');
  }
  if(op>=4n)check(logs[i++]?.topics?.[0]===id('PoolReward(uint256,uint256)'),'stake payout');
  check(logs.length===i+1,'unexpected events');
  exact(logs[i],ledger,ledgerEvents,'Applied',[account,epoch,op,amount,target,targetEpoch]);
  return post;
}

export async function bindFunded({execution,raw,digest,record,rpc,timestamp}){
  const {Selected:rc,Sender,Block,Hash,ParentHash,ParentState,StateRoot,Transactions}=execution;
  check(Number.isSafeInteger(timestamp) && timestamp>0 && Number.isSafeInteger(Block) && Block>0 &&
    [Hash,ParentHash,ParentState,StateRoot].every(h=>isHash(h) && h!==ZeroHash) && Hash!==ParentHash &&
    Number.isSafeInteger(Transactions) && Transactions>0,'block');
  check(rc?.status==='0x1' && rc.blockHash===Hash && rc.blockNumber===toQuantity(Block) &&
    typeof rc.transactionIndex==='string' && /^0x(0|[1-9a-f][0-9a-f]{0,7})$/.test(rc.transactionIndex) &&
    Number(rc.transactionIndex)<Transactions && Array.isArray(rc.logs),'successful replay receipt');
  check(typeof raw==='string' && raw.length<=262146 && /^0x(?:[0-9a-f]{2})+$/.test(raw) &&
    keccak256(raw)===rc.transactionHash,'signed transaction bytes');
  record=descriptor(record);
  const c=record.contracts,wallet=c.FundedWallet.address;
  check(Object.values(c).every(v=>v.address!==ZeroAddress) && Array.isArray(execution.OtherEmitters) &&
    !execution.OtherEmitters.some(addr=>[wallet,c.FundedNames.address,c.CawUsernameRegistration.address]
      .includes(getAddress(addr))),'ambiguous activity');
  const candidate=signedCandidate(raw,record,digest);
  check(candidate,'authorization');
  const {tx}=candidate;
  check([0,1,2].includes(tx.type) && tx.serialized===raw && rc.type===toQuantity(tx.type) &&
    getAddress(Sender.Address)===tx.from && Sender.NonceBefore===tx.nonce &&
    Number.isSafeInteger(Sender.NonceAfter) && Sender.NonceAfter===tx.nonce+1,'gas payer or type');
  const post=checkEvents(rc.logs,c,candidate);
  const before={executionHash:ParentHash,executionBlock:Block-1,stateRoot:ParentState,localAnvil:false};
  const after={executionHash:Hash,executionBlock:Block,stateRoot:StateRoot,localAnvil:false};
  const {request,names,summary}=await reconstruct({candidate,record,digest,rpc,before,after,timestamp:BigInt(timestamp)});
  const reports=[];
  for(const name of names)reports.push(await accountChange({
    execution,txHash:tx.hash,record,name,rpc,localAnvil:false
  }));
  const [payer,recipient]=reports;
  const operation=request.op==='move'?'transfer':request.op==='recaw'?'reCAW':request.op;
  check(payer.operation===operation && (request.op==='register'?payer.after.owner===wallet:
    payer.before.owner===wallet && payer.before.epoch===BigInt(request.epoch)) &&
    (request.op!=='move' || payer.after.owner===getAddress(request.recipient)),'owner or action');
  if(recipient)check(payer.role==='payer' && recipient.role==='recipient' &&
    recipient.before.owner!==wallet && recipient.before.epoch===BigInt(request.targetEpoch),'recipient');
  return {op:request.op,txHash:tx.hash,digest,gasPayer:tx.from,wallet,summary,reports,
    ...(post?{post}:{}),signingEnabled:false};
}
