// Live transport and ciphertext storage. The relay never receives a
// participant's private reader key or an unwrapped message key.
import {readJsonBody} from '../local-rpc.mjs';
import {interrupted,retryRead} from './dm-reads.mjs';
import {randomBytes} from 'node:crypto';
import {chatIdentity,verifyOffer,maxMessages} from './direct-protocol.mjs';

const clients=new Map(), used=new Map();
function close(client) {
  clients.delete(client.ticket);
  if(client.peer) clients.delete(client.peer.ticket);
}
function prune() {
  for(const client of clients.values()) if(client.offer.expires<=Date.now()) close(client);
  for(const [key,expires] of used) if(expires<=Date.now()) used.delete(key);
}
setInterval(prune,30000).unref();

async function exchange(op,input,config,provider,history) {
  const request=(method,params=[])=>provider.send(method,params);
  if(['challenge','history','invite','invitation','deliver','confirm','confirmation','backup'].includes(op))
    return history.access(op,input);
  if(op==='hello'){
    const {from,to,key,signature,expires}=input;
    const offer={key,signature,expires};
    if(config.history){
      offer.signer=input.signer;
      offer.vault=input.vault;
    }
    const context=await chatIdentity(request,config,from,to);
    verifyOffer(context,offer);
    prune();
    if(used.has(key))throw Error('Invitation already used.');
    if(clients.size>=64 || used.size>=512)throw Error('Local chat capacity reached.');
    const ticket=randomBytes(32).toString('hex');
    const client={offer,ticket,context,messages:[]};
    let match;
    for(const other of clients.values()){
      const {self,peer}=other.context;
      if(self.name===from && peer.name===to)close(other);
      if(self.name===to && peer.name===from && !other.peer &&
          self.epoch===context.peer.epoch && peer.epoch===context.self.epoch)match=other;
    }
    if(match){
      client.peer=match;
      match.peer=client;
    }
    used.set(key,expires);
    clients.set(ticket,client);
    return {ticket};
  }

  prune();
  const client=clients.get(input.ticket);
  // A normal close removes both peers immediately. The remote browser will
  // observe that close on its next poll. Never return an offer or any packets.
  if(!client && /^(?:[a-f0-9]{64})$/.test(input.ticket) && (op==='poll'||op==='end'))return {ended:true};
  if(!client)throw Error('Chat ended. Both people can start a new chat.');
  if(op==='end'){
    close(client);
    return {};
  }
  if(op==='poll'){
    const {cursor}=input;
    if(!Number.isSafeInteger(cursor) || cursor<0 || cursor>maxMessages+1)throw Error('Invalid message cursor.');
    if(!client.peer)return {};
    const {self,peer}=client.context;
    const current=await chatIdentity(request,config,self.name,peer.name);
    prune();
    if(!clients.has(client.ticket)||JSON.stringify(current)!==JSON.stringify(client.context)){
      close(client);
      return {ended:true};
    }
    return {offer:client.peer.offer,messages:client.peer.messages.slice(cursor,cursor+12)};
  }
  if(op==='grant' && config.history && client.peer){
    // Both encrypted key confirmations must be on file for this chat.
    if(!client.messages.length || !client.peer.messages.length)throw Error('Confirm both keys first.');
    await history.grant(client,input.id,input.grant,
      ()=>clients.get(client.ticket)===client && clients.get(client.peer.ticket)===client.peer);
    return {};
  }
  if(op==='send' && client.peer){
    const {seq,body}=input;
    const {context}=client;
    const current=await chatIdentity(request,config,context.self.name,context.peer.name);
    prune();
    if(!clients.has(client.ticket) || JSON.stringify(current)!==JSON.stringify(context)){
      close(client);
      throw Error('Chat expired or ownership changed.');
    }
    if(seq!==client.messages.length || seq>maxMessages || typeof body!=='string' ||
       !/^0x(?:[a-f0-9]{2}){17,1696}$/.test(body))throw Error('Invalid or repeated chat packet.');
    const packet={seq,body};
    if(config.history && seq>0){
      if(!client.peer.messages.length || body.length!==98)throw Error('Confirm both keys first.');
      packet.archive=await history.save(client,seq,input.archive,
        ()=>clients.has(client.ticket) && client.messages.length===seq);
    }else if(input.archive!==undefined)throw Error('Unexpected history.');
    client.messages.push(packet);
    return {};
  }
  throw Error('Chat unavailable.');
}

// Only validated DM operations cross the loopback bridge. Never proxy headers,
// cookies, redirects, scripts, or configuration from the storage process.
async function forward(port,path,input){
  const origin='http://127.0.0.1:'+port;
  const response=await fetch(origin+path,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),
    headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(input)
  });
  if(!response.ok || response.headers.get('content-type')!=='application/json'){
    await response.body?.cancel();
    if((path==='/direct/poll'||path==='/direct/history') && response.status===503)throw new Unavailable();
    throw Error('DM relay unavailable.');
  }
  return readJsonBody(response.body,1048576,'DM response too large.');
}

// A poll is a cursor read. An ownership read can time out while a chat is
// healthy. Retry the entire check once without reusing an earlier head or
// resending a grant, signature, ciphertext or transaction.
// Use module and line labels, never exception text or request data.
function locationOf(error){
  const frames=String(error?.stack??'').split('\n').slice(1);
  return frames.map(line=>line.match(/\/([a-z-]+\.mjs:\d+):\d+\)?$/)?.[1])
    .filter(Boolean).slice(0,5).join(' ');
}
class Unavailable extends Error {}
async function dispatch(op,input,config,provider,history,port,checkChain){
  for(let attempt=1;;attempt++){
    let phase='chain';
    try{
      if(checkChain){
        if(op==='history')await retryRead(checkChain);
        else await checkChain();
      }
      phase=port?'bridge':'local';
      return await (port?forward(port,'/direct/'+op,input):exchange(op,input,config,provider,history));
    }catch(error){
      if(op!=='poll')throw error;
      const transient=interrupted(error);
      const retry=transient && attempt===1;
      // Log categories only. Never include a ticket, address, signature or body.
      const category=error instanceof Unavailable?'upstream':transient?'transport':'rejected';
      if(process.env.CAW_DM_DIAGNOSTICS==='1')
        console.warn('DM poll',phase,category,'attempt',attempt,retry?'retry':'stop',locationOf(error));
      if(!retry){
        if(transient)throw new Unavailable();
        throw error;
      }
      await new Promise(resolve=>setTimeout(resolve,120));
    }
  }
}

export async function serveDirect(req,res,config,provider,history,relayPort,checkChain) {
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST' || req.headers.origin!=='http://'+req.headers.host ||
     req.headers['content-type']!=='application/json' || !config.actions ||
     !/^\/direct\/(hello|poll|send|end|challenge|history|grant|invite|invitation|deliver|confirm|confirmation|backup)$/.test(req.url)){
    res.writeHead(403).end('{}');
    return;
  }
  try{
    const limit=req.url==='/direct/deliver'?400*1024:req.url==='/direct/backup'?40*1024:16384;
    const input=await readJsonBody(req,limit,'Chat packet too large.');
    const result=await dispatch(req.url.slice(8),input,config,provider,history,relayPort,checkChain);
    if(req.url==='/direct/confirm' || req.url==='/direct/confirmation'){
      const {id,signature}=result;
      if(typeof id!=='string' || !/^0x[0-9a-f]{64}$/.test(id) ||
        !((signature===null && req.url==='/direct/confirmation') ||
          (typeof signature==='string' && /^0x[0-9a-fA-F]{130}$/.test(signature))))
        throw Error('Invalid confirmation response.');
      res.end(JSON.stringify({id,signature}));
      return;
    }
    res.end(JSON.stringify(result));
  }catch(error){
    const historyRead=req.url==='/direct/history';
    if(historyRead && process.env.CAW_DM_DIAGNOSTICS==='1')
      console.warn('DM history',relayPort?'bridge':'local',interrupted(error)?'transport':'rejected',locationOf(error));
    const status=error instanceof Unavailable || (historyRead && interrupted(error))?503:historyRead?403:400;
    res.writeHead(status).end('{}');
  }
}
