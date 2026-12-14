import {formatEther,keccak256,getAddress} from 'ethers';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';
import {buildIntent,packIntent} from './intent.mjs';
import {requireOk,isHash,quoteGas,grantCall} from './wallet.mjs';
import {checkDeployment,currentTerms} from './pins.mjs';

function host(url){
  const u=new URL(url);
  requireOk(u.origin===url && (u.protocol==='https:' ||
    (u.hostname==='127.0.0.1' && u.protocol==='http:')),'Use an exact HTTPS relay origin.');
  return u.origin;
}
async function deliver(url,id,packet){
  const response=await fetch(host(url)+(packet?'/submit':'/status/'+id),{
    method:packet?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000),
    ...(packet?{headers:{'content-type':'application/json'},body:JSON.stringify(packet)}:{})});
  requireOk(response.ok && response.headers.get('content-type')?.startsWith('application/json'),
    'No relay confirmation. Check status before choosing another route.');
  const reader=response.body.getReader();
  let text='';
  try{
    const decoder=new TextDecoder('utf8',{fatal:true});
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      text+=decoder.decode(value,{stream:true});
      requireOk(text.length<=1024,'Relay response too large.');
    }
    text+=decoder.decode();
  }finally{await reader.cancel().catch(()=>{});}
  const reply=parseBoundedJson(text,1024);
  requireOk(reply.id===id && (isHash(reply.hash) || (!packet && reply.hash===null)),
    'Relay response did not match authorization.');
  return reply;
}

// Constructed only by a host with independently checked deployment pins.
// The public preview has no dispatch instance. All session capabilities
// are private to the caller. Wallet and sponsor keys never pass between them.
export function dispatch({record,wallet,ticket,sign,relays}){
  record=structuredClone(record);
  relays=relays.map(({origin,from})=>({origin:host(origin),from:getAddress(from)}));
  const {rpc}=wallet;
  let pending,lock=false,revision=0;
  const clear=()=>{revision++;pending=undefined;};
  const safe=async callback=>{
    requireOk(!lock,'Finish the previous action.');
    const version=revision;
    const check=async()=>{
      await wallet.check(ticket);
      requireOk(version===revision,'Review was cleared.');
    };
    lock=true;
    try{await check();return await callback(check);}
    finally{lock=false;}
  };
  const terms=async draft=>{
    if(['claim','fund'].includes(draft.op)){
      await checkDeployment(record,rpc);
      const call=grantCall(record,draft.op,draft.amount);
      const quote=await quoteGas(wallet,ticket,call);
      return {quote,summary:[call.label,'Token '+call.to,quote.label,'From '+ticket.account]};
    }
    const {request,payee,recipient}=await currentTerms(record,rpc,draft);
    const {summary,digest}=buildIntent(record,request);
    if(payee)summary.push('Payment to @'+payee+' · '+recipient);
    return {draft,request,payee,recipient,digest,summary};
  };
  function review(input){
    requireOk(!lock && !pending?.packet && !pending?.sent,'Check or discard the last authorization first.');
    clear();
    return safe(async check=>{
      const result=await terms(structuredClone(input));
      await check();
      pending=result;
      return {summary:[...result.summary],digest:result.digest};
    });
  }
  async function fresh(p){
    const updated=await currentTerms(record,rpc,p.draft,p.request);
    requireOk(buildIntent(record,updated.request).digest===p.digest &&
      updated.payee===p.payee && updated.recipient===p.recipient,
      'Nonce, owner or payment changed. Review again.');
  }
  const authorize=()=>safe(async check=>{
    const p=pending;
    requireOk(p?.request && !p.packet,'Review this request first.');
    await fresh(p);
    await check();
    const {publicKey,signature}=await sign(p.digest,record.keyHash);
    const call=packIntent(record,p.request,publicKey,signature);
    await check();
    p.packet={request:p.request,publicKey,signature};
    p.call=call;
    return p.digest;
  });
  function receipt(p,hash,sender){
    requireOk(isHash(hash),'Missing transaction hash.');
    p.hash=hash;
    const {to,data}=p.call??p.quote.tx;
    const names=p.request?[p.request.name,...(p.payee?[p.payee]:[])]:[];
    return {hash,sender,to,callHash:keccak256(data),names};
  }
  function sendToRelay(index){
    return safe(async check=>{
      const p=pending,relay=relays[index];
      requireOk(p?.packet && !p.hash && !p.sent && relay,'Choose a signed action and a relay.');
      await fresh(p);
      await check();
      // Probe availability before sending a bearer authorization. After POST
      // begins, loss of a response requires status recovery, never auto-failover.
      const state=await deliver(relay.origin,p.digest);
      await check();
      if(state.hash)return receipt(p,state.hash,relay.from);
      requireOk(state.state==='unknown','Relay delivery unresolved.');
      p.sent=relay;
      const result=await deliver(relay.origin,p.digest,p.packet);
      await check();
      return receipt(p,result.hash,relay.from);
    });
  }
  const recover=()=>safe(async check=>{
    const p=pending;
    requireOk(p?.sent?.origin,'No pending sponsor delivery.');
    const result=await deliver(p.sent.origin,p.digest);
    await check();
    requireOk(result.hash,'Delivery unresolved. Do not resubmit.');
    return receipt(p,result.hash,p.sent.from);
  });
  const selfQuote=()=>safe(async check=>{
    const p=pending;
    requireOk(p?.packet && !p.sent && !p.hash,'No available authorization.');
    await fresh(p);
    const quote=await quoteGas(wallet,ticket,p.call);
    await check();
    p.quote=quote;
    return quote.label;
  });
  const sendDirect=()=>safe(async check=>{
    const p=pending;
    requireOk(p?.quote && !p.sent && !p.hash,'Review gas first.');
    if(p.request)await fresh(p);
    else await checkDeployment(record,rpc);
    const tx=p.quote.tx;
    const cost=BigInt(tx.gas)*BigInt(tx.gasPrice);
    requireOk(BigInt(await rpc('eth_getBalance',[ticket.account,'latest']))>=cost,
      'Balance changed. Review the '+formatEther(cost)+' ETH limit again.');
    await rpc('eth_call',[{...tx},'latest']);
    await check();
    p.sent={from:ticket.account};
    let hash;
    try{hash=await rpc('eth_sendTransaction',[{...tx}]);}
    catch(error){if(error.code===4001)p.sent=null;throw error;}
    await check();
    return receipt(p,hash,ticket.account);
  });
  return Object.freeze({review,authorize,sendToRelay,selfQuote,sendDirect,recover,clear,
    state:()=>pending?.hash?'submitted':pending?.sent?.origin?'unknown':pending?.sent?'wallet-pending':
      pending?.packet?'signed':pending?.quote?'direct':pending?'reviewed':'idle'});
}
