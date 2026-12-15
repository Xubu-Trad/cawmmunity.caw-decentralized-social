// Reconstruct a funded authorization from a mined transaction. A transaction
// hash, an RPC getter and a sponsor's idea of the gas payer are not inputs.
import {Interface,Transaction,concat,getAddress,getBytes,id,keccak256,zeroPadValue} from 'ethers';
import {ml_dsa65} from '../../../../integration/local-console/registration/node_modules/@noble/post-quantum/ml-dsa.js';
import {buildIntent,packIntent} from '../adapter/intent.mjs';
import {readAt} from '../adapter/pins.mjs';
import {proveSlots,word} from '../../observer/state.mjs';
import {checkRuntime} from '../../observer/deployment.mjs';
import {requireOk,isHash} from '../adapter/wallet.mjs';

const abi=new Interface([
  'function register(string,uint256,uint256,uint256,bytes,bytes)',
  'function move(uint256,uint256,address,uint256,uint256,bytes,bytes)',
  'function execute((uint8,uint256,uint256,uint256,bytes32,uint256,string),uint256,uint256,bytes,bytes)'
]);
const ops=['deposit','withdraw','stake','unstake','publish','like','recaw','follow'];
const roles=['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'];
export function descriptor(record){
  requireOk(record?.chainId===11155111 && isHash(record.keyHash) && isHash(record.deploymentDomain),'Wrong deployment');
  const contracts={};
  for(const role of roles){
    const c=record.contracts[role];
    requireOk(isHash(c.runtimeKeccak256),'Missing runtime pin');
    contracts[role]={address:getAddress(c.address),runtimeKeccak256:c.runtimeKeccak256};
  }
  return {chainId:11155111,deploymentDomain:record.deploymentDomain,keyHash:record.keyHash,contracts};
}

// The original browser shows this digest before authorization. Only compare
// to the user's own copy. No unpublished signature crosses this boundary.
export function signedCandidate(bytes,record,digest){
  requireOk(isHash(digest),'Saved authorization digest required');
  const tx=Transaction.from(bytes);
  if(tx.to!==record.contracts.FundedWallet.address || tx.value!==0n ||
    tx.chainId!==11155111n || !tx.isSigned() || tx.hash!==keccak256(bytes))return null;
  const parsed=abi.parseTransaction({data:tx.data});
  if(!parsed)return null;
  const args=parsed.args;
  const [start,end,key,sig]=args.slice(-4);
  if(keccak256(key)!==record.keyHash || getBytes(key).length!==1952 ||
      getBytes(sig).length!==3309 || !ml_dsa65.verify(getBytes(sig),getBytes(digest),getBytes(key)))return null;
  return {tx,method:parsed.name,args,start,end,key,sig};
}

export async function reconstruct({candidate,record,before,after,rpc,digest,timestamp}){
  const {tx,method,args,start,end,key,sig}=candidate;
  requireOk(start<=timestamp && timestamp<=end,'Outside authorization window');
  const c=record.contracts,w=c.FundedWallet;
  const [token,registry,ledger]=roles.map(r=>zeroPadValue(c[r].address,32));
  const bindings={token,registry,ledger,keyHash:record.keyHash,deploymentDomain:record.deploymentDomain};
  const at=tip=>({blockHash:tip.executionHash,requireCanonical:true});
  // nonce is the first storage word. The key and domain are immutable code constants.
  async function nonce(tip){
    const code=await rpc('eth_getCode',[w.address,at(tip)]);
    checkRuntime('FundedWallet',code,w,bindings);
    const get=await proveSlots(tip,rpc,w.address.toLowerCase(),w.runtimeKeccak256,[word(0)]);
    return get(word(0));
  }
  const n=await nonce(before);
  requireOk(await nonce(after)===n+1n,'Ambiguous wallet activity');
  const request={nonce:String(n),start:String(start),end:String(end)};
  async function nameFor(account){
    const [name]=await readAt(rpc,at(after),c.CawUsernameRegistration.address,'usernameOf',account);
    requireOk(/^[a-z0-9]{1,64}$/.test(name) && BigInt(id(name))===BigInt(account),'Name preimage mismatch');
    return name;
  }
  let payee;
  if(method==='register'){
    Object.assign(request,{op:'register',name:args[0],fee:String(args[1])});
  }else if(method==='move'){
    Object.assign(request,{op:'move',name:await nameFor(args[0]),epoch:String(args[1]),recipient:args[2]});
  }else{
    const [index,account,epoch,amount,target,recipientEpoch,body]=args[0];
    const op=ops[Number(index)];
    Object.assign(request,{op,name:await nameFor(account),epoch:String(epoch),amount:String(amount)});
    if(op==='publish')request.body=body;
    if(index>4n){
      request.targetEpoch=String(recipientEpoch);
      if(op==='follow'){
        request.target=payee=await nameFor(target);
      }else{
        // FundedNames.authors[post].account (mapping at slot 12). Prove the
        // original author's name, then verify its contemporary owner below.
        const slot=keccak256(concat([target,word(12)]));
        const get=await proveSlots(before,rpc,c.FundedNames.address.toLowerCase(),
          c.FundedNames.runtimeKeccak256,[slot]);
        payee=await nameFor(get(slot));
        request.target=target;
      }
    }
  }
  const intent=buildIntent(record,request);
  requireOk(intent.digest===digest && packIntent(record,request,key,sig).data===tx.data,
    'Authorization does not match the signed call');
  return {request,payee,names:[request.name,...(payee?[payee]:[])],summary:intent.summary};
}
