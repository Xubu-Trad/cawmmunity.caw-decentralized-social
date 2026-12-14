// Node 24. The sponsor supplies a reviewed deployment, its own RPC and its
// own gas-payer callback. The submitter supplies none of these capabilities.
import {createPublicKey,verify} from 'node:crypto';
import {getAddress,getBytes,id as selector,keccak256,toQuantity,ZeroAddress} from 'ethers';
import {buildIntent,packIntent} from './intent.mjs';

const chainId='0xaa36a7';
const nonceQuery=selector('nonce()').slice(0,10);
const word=value=>typeof value==='string' && /^0x[\da-f]{64}$/.test(value);
const quantity=value=>typeof value==='string' && /^0x(?:0|[1-9a-f][\da-f]*)$/.test(value);
const requireMatch=(ok,message)=>{if(!ok)throw Error(message);};
// DER SubjectPublicKeyInfo prefix for a raw 1952-byte ML-DSA-65 public key.
const prefix=Buffer.from('308207b2300b0609608648016503040312038207a100','hex');
function decode(record,input){
  try{
    const packet=structuredClone(input);
    requireMatch(Object.keys(packet).sort().join(',')==='publicKey,request,signature');
    const {request,publicKey,signature}=packet;
    const {digest}=buildIntent(record,request);
    const call=packIntent(record,request,publicKey,signature);
    requireMatch(word(digest) && keccak256(publicKey)===record.keyHash &&
      getAddress(call.to)===getAddress(record.contracts.FundedWallet.address) && call.value==='0x0');
    const key=createPublicKey({key:Buffer.concat([prefix,getBytes(publicKey)]),format:'der',type:'spki'});
    requireMatch(verify(null,getBytes(digest),key,getBytes(signature)));
    return {id:digest,request,call};
  }catch{throw Error('Invalid signed authorization');}
}

export function createRelay({record,rpc,checkDeployment,send,from,maxGas=15000000n,journal=new Map()}){
  const pins=structuredClone(record);
  const wallet=getAddress(pins.contracts.FundedWallet.address);
  from=getAddress(from);
  const limit=BigInt(maxGas);
  requireMatch(pins.chainId===11155111 && from!==ZeroAddress && from!==wallet &&
    limit>=21000n && limit<=16777216n &&
    [rpc,checkDeployment,send].every(f=>typeof f==='function'),'Invalid relay policy');
  const durable=!(journal instanceof Map);
  if(durable)journal.assertScope({record:pins,from});
  const pending=new Map();
  const network=async()=>requireMatch(await rpc('eth_chainId',[])===chainId,'Wrong chain');
  const view=(id,state,hash=null)=>({id,state,hash});
  const duplicate=(id,row)=>{
    requireMatch(word(row.hash),'Delivery unresolved. Check status before retrying.');
    return {id,hash:row.hash};
  };
  async function dispatch({id,request,call}){
    const {nonce,start,end}=request;
    const tx=Object.freeze({...call,gas:toQuantity(limit),from,chainId});
    // Pin nonce and actual EVM simulation to one canonical block. Do not
    // propagate RPC diagnostics, which can echo the signed calldata.
    try{
      await network();
      requireMatch((await checkDeployment())!==false);
      const head=await rpc('eth_getBlockByNumber',['latest',false]);
      requireMatch(word(head.hash) && quantity(head.timestamp) && quantity(head.number));
      const when=BigInt(head.timestamp);
      requireMatch(BigInt(start)<=when && when<=BigInt(end));
      const pin={blockHash:head.hash,requireCanonical:true};
      const actual=await rpc('eth_call',[{to:wallet,data:nonceQuery},pin]);
      requireMatch(word(actual) && BigInt(actual)===BigInt(nonce));
      requireMatch(await rpc('eth_call',[{...tx},pin])==='0x');
      await network();
      requireMatch((await rpc('eth_getBlockByNumber',[head.number,false]))?.hash===head.hash);
    }catch{throw Error('Relay check failed. Check network, deployment, time, nonce and simulation.');}

    if(journal.has(id))return duplicate(id,journal.get(id));
    // Record the boundary before invoking a callback that may have sent even
    // when it times out. Keep only public identifiers, never the signed packet.
    const entry={nonce,callHash:keccak256(call.data),state:'submitting',hash:null};
    if(durable)journal.reserve(id,entry);
    else{
      for(const row of journal.values()){
        requireMatch(row.nonce!==nonce || row.state==='reverted','Nonce already reserved');
      }
      journal.set(id,entry);
    }
    try{
      const hash=await send(tx);
      requireMatch(word(hash));
      journal.set(id,{...entry,state:'submitted',hash});
      return {id,hash};
    }catch{
      journal.set(id,{...entry,state:'ambiguous'});
      throw Error('Delivery unresolved. Reconcile the transaction without resending.');
    }
  }
  async function submit(packet){
    const decoded=decode(pins,packet);
    const {id}=decoded;
    if(pending.has(id))return pending.get(id);
    if(journal.has(id))return duplicate(id,journal.get(id));
    const action=dispatch(decoded).finally(()=>pending.delete(id));
    pending.set(id,action);
    return action;
  }
  // RPC observations only. The browser must independently check inclusion,
  // the signed call, account proofs and any claim of public finality.
  async function reconcile(id,hash){
    const row=journal.get(id);
    requireMatch(row && word(hash) && (row.hash===hash || row.state==='ambiguous'),'Unknown delivery');
    try{
      await network();
      // Read the receipt first. If mining occurs between these calls the
      // conservative observation is still pending. Check again on next poll.
      const rc=await rpc('eth_getTransactionReceipt',[hash]);
      const tx=await rpc('eth_getTransactionByHash',[hash]);
      if(!rc && !tx && row.hash===hash)return view(id,'submitted',hash);
      requireMatch(tx.hash===hash && tx.chainId===chainId && tx.value==='0x0' &&
        getAddress(tx.from)===from && getAddress(tx.to)===wallet && keccak256(tx.input)===row.callHash);
      let state='submitted';
      if(rc){
        requireMatch(rc.transactionHash===hash && word(rc.blockHash) && rc.blockHash===tx.blockHash &&
          quantity(rc.blockNumber) && rc.blockNumber===tx.blockNumber &&
          quantity(rc.transactionIndex) && rc.transactionIndex===tx.transactionIndex &&
          ['0x0','0x1'].includes(rc.status));
        const block=await rpc('eth_getBlockByNumber',[rc.blockNumber,false]);
        requireMatch(block.hash===rc.blockHash && block.transactions[Number(rc.transactionIndex)]===hash);
        state=rc.status==='0x1'?'mined':'reverted';
      }
      const current=journal.get(id);
      requireMatch(current?.callHash===row.callHash && current.nonce===row.nonce &&
        (current.hash===hash || current.state==='ambiguous'));
      journal.set(id,{...row,hash,state});
      return view(id,state,hash);
    }catch{throw Error('Transaction status unverified');}
  }
  async function status(id){
    const row=journal.get(id);
    if(!row)return view(id,'unknown');
    if(row.hash)return reconcile(id,row.hash);
    return view(id,pending.has(id)?'submitting':'ambiguous');
  }
  return Object.freeze({submit,status,reconcile});
}
