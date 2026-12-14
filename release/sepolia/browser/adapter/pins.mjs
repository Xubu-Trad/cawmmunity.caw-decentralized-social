import {Interface,getAddress,id,zeroPadValue,ZeroAddress} from 'ethers';
import {checkRuntime} from '../../observer/deployment.mjs';
import {chain,isHash,requireOk} from './wallet.mjs';

const abi=new Interface([
  'function nonce() view returns(uint256)',
  'function authority(uint256) view returns(address,uint256)',
  'function lookup(string) view returns(uint256,address)',
  'function authors(bytes32) view returns(uint256,address,uint256)',
  'function usernameOf(uint256) view returns(string)',
  'function balanceOf(address) view returns(uint256)'
]);
export async function readAt(rpc,at,to,method,...args){
  const data=abi.encodeFunctionData(method,args);
  const result=await rpc('eth_call',[{to,data},at]);
  return abi.decodeFunctionResult(method,result);
}

// The reviewed record is supplied separately by the application/relay operator.
// An RPC response or an authorization packet can never select contract addresses.
export async function checkDeployment(record,rpc){
  const {contracts:c,chainId,checkpoint,keyHash,deploymentDomain}=record;
  requireOk(chainId===11155111 && isHash(keyHash) && isHash(deploymentDomain) && isHash(checkpoint.hash) &&
    Number.isSafeInteger(checkpoint.number) && checkpoint.number>0,'Incomplete deployment record.');
  const roles=['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'];
  const addresses=roles.map(k=>getAddress(c[k].address));
  requireOk(new Set(addresses).size===4 && !addresses.includes(ZeroAddress),'Invalid contract set.');
  const [token,registry,ledger,wallet]=addresses;
  const word=a=>zeroPadValue(a,32);
  const bindings={token:word(token),registry:word(registry),ledger:word(ledger),keyHash,deploymentDomain};
  requireOk(await rpc('eth_chainId',[])===chain,'Wrong network.');
  const [anchor,head]=await Promise.all(['0x'+checkpoint.number.toString(16),'latest'].map(n=>
    rpc('eth_getBlockByNumber',[n,false])));
  requireOk(anchor?.hash===checkpoint.hash && Number(anchor.number)===checkpoint.number &&
    isHash(head?.hash) && Number(head.number)>=checkpoint.number &&
    Number.isSafeInteger(Number(head.timestamp)),'Deployment checkpoint changed.');
  const at={blockHash:head.hash,requireCanonical:true};
  await Promise.all(roles.map(async role=>{
    const code=await rpc('eth_getCode',[c[role].address,at]);
    checkRuntime(role,code,c[role],bindings);
  }));
  requireOk(await rpc('eth_chainId',[])===chain &&
    (await rpc('eth_getBlockByNumber',[head.number,false]))?.hash===head.hash,'Chain changed while checking code.');
  return {at,time:BigInt(head.timestamp),token,registry,ledger,wallet};
}

export async function currentTerms(record,rpc,draft,prior){
  const {at,time,registry,ledger,wallet}=await checkDeployment(record,rpc);
  const {op,name}=draft;
  requireOk(/^[a-z0-9]{1,64}$/.test(name),'Choose a lowercase alphanumeric name.');
  const [nonce]=await readAt(rpc,at,wallet,'nonce');
  const start=prior?BigInt(prior.start):time;
  requireOk(time>=start && time<=start+600n,'Authorization expired. Review again.');
  const request={op,name,nonce:String(nonce),start:String(start),end:String(start+600n)};
  if(op==='register'){
    const [fee,owner]=await readAt(rpc,at,registry,'lookup',name);
    requireOk(owner===ZeroAddress,'Name already registered.');
    request.fee=String(fee);
  }else{
    const [owner,epoch]=await readAt(rpc,at,registry,'authority',id(name));
    requireOk(owner===wallet,'The funded wallet no longer owns this name.');
    request.epoch=String(epoch);
    if(op==='move')request.recipient=getAddress(draft.recipient);
    else request.amount=draft.amount;
    if(op==='publish')request.body=draft.body;
    if(['like','recaw','follow'].includes(op)){
      const target=op==='follow'?id(draft.target):(await readAt(rpc,at,ledger,'authors',draft.target))[0];
      const [recipient,targetEpoch]=await readAt(rpc,at,registry,'authority',target);
      requireOk(recipient!==owner,'Choose a name controlled by another owner.');
      request.target=draft.target;
      request.targetEpoch=String(targetEpoch);
      const [payee]=await readAt(rpc,at,registry,'usernameOf',target);
      requireOk(BigInt(id(payee))===BigInt(target),'Wrong recipient name.');
      return {request,payee,recipient};
    }
  }
  return {request};
}
