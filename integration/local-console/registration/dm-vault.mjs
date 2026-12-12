// Browser-only. IndexedDB structured-clones non-extractable CryptoKeys without
// exporting them to the app, the relay, wallets or other devices.
import {hexlify,toUtf8Bytes,keccak256} from '/ethers.mjs';
import {makeReader,readKey,openMessage,wrapKey} from './dm-crypto.mjs';
import {chatIdentity} from './direct-protocol.mjs';
import {sameOwner,authenticate,authenticateGrant,digest,signGrant,unlockText} from './dm-protocol.mjs';

import {verifyParcel} from './succession-protocol.mjs';
import {verifyTransfer,readTransferState} from './succession-proof.mjs';
import {recoveryScope} from './dm-recovery-format.mjs';

// Only values checked here can be used by withRecord. Never accept an
// item-level key or trust the relay to associate a key with a message.
const inheritance=new WeakMap();
function requireValid(condition){
  if(!condition)throw Error('Could not verify message history.');
}

function deviceDB(){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('caw.participants',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('vaults');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>resolve(open.result);
  });
}

// Serialize the final check and insert across tabs. Generating a key inside
// a transaction would let IndexedDB close it before WebCrypto finished.
function lookup(db,id,candidate){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('vaults',candidate?'readwrite':'readonly');
    const store=tx.objectStore('vaults'),query=store.get(id);
    query.onsuccess=()=>{
      if(!query.result && candidate)store.add(candidate,id);
    };
    tx.oncomplete=()=>resolve(query.result??candidate);
    tx.onabort=()=>reject(tx.error);
  });
}

export async function vaultFor(config,who){
  requireValid(config.history?.mode==='participants-v3');
  const id=digest([config.genesis,config.registry,who.name,who.owner,who.epoch]);
  const db=await deviceDB();
  try{
    const device=await lookup(db,id)??await lookup(db,id,await makeReader());
    requireValid(device.privateKey.type==='private' && !device.privateKey.extractable &&
      device.privateKey.algorithm.name==='RSA-OAEP');
    const restored=await lookup(db,restoredId(config,who,device.key));
    return {...device,restored:restored??new Map()};
  }finally{db.close();}
}

function restoredId(config,who,key){
  return digest(['CAW / restored envelopes / v1',recoveryScope(config,who),keccak256(key)]);
}

// Commit the whole set only after all records authenticate. Merge in one
// transaction so another tab cannot drop earlier successfully restored keys.
export async function commitEnvelopes({config,who,reader},entries,ensureActive){
  const id=restoredId(config,who,reader.key),db=await deviceDB();
  try{
    reader.restored=await new Promise((resolve,reject)=>{
      const tx=db.transaction('vaults','readwrite'),store=tx.objectStore('vaults');
      const query=store.get(id);
      let saved;
      query.onsuccess=()=>{
        try{
          ensureActive();
          saved=new Map(query.result);
          for(const [key,wrap] of entries)saved.set(key,wrap);
          store.put(saved,id);
        }catch{tx.abort();}
      };
      tx.oncomplete=()=>resolve(saved);
      tx.onabort=()=>reject(tx.error??Error('Restore interrupted.'));
    });
  }finally{db.close();}
}

export async function readPage({request,config,who,reader,before,relay,check,shareWith}){
  await check();
  const query={name:who.name,before,reader:reader.key,shareWith};
  const {challenge,expires,who:claim}=await relay('challenge',query);
  requireValid(sameOwner(claim,who));
  const text=unlockText(config,who,{...query,challenge,expires});
  await check();
  const signature=await request('personal_sign',[hexlify(toUtf8Bytes(text)),who.owner]);
  await check();
  const page=await relay('history',{challenge,signature});
  await check();
  requireValid(sameOwner(page.who,who) && Array.isArray(page.messages) && page.messages.length<=50);
  let cursor=before??Number.MAX_SAFE_INTEGER;
  for(const item of page.messages){
    requireValid(Number.isSafeInteger(item.cursor) && item.cursor>0 && item.cursor<cursor);
    cursor=item.cursor;
  }
  requireValid(page.next===null || (page.messages.length===50 && page.next===cursor));
  if(page.inheritance)await bindInheritance({request,config,who,reader,check},page.inheritance,page.messages);
  return page;
}

// Both relay and file opens use the same canonical NFT proof and receiving device.
export async function bindInheritance({request,config,who,reader,check},parcel,items){
  verifyParcel(config,parcel);
  const {invite:{before:state,to,vault},hash}=parcel;
  requireValid(vault===reader.key && to===who.owner && state.name===who.name &&
    BigInt(state.epoch)+1n===BigInt(who.epoch));
  const proof=await verifyTransfer(request,config,state,to,hash);
  const current=await readTransferState(request,config,who.name);
  requireValid(proof?.epoch===who.epoch && sameOwner(who,current));
  await check();
  const keys=new Map(parcel.entries.map(({id,wrapped})=>[id,wrapped]));
  for(const item of items)inheritance.set(item,keys);
}

// Treat relay metadata as a hint. Use the wallet's chain for both historical
// identities. The original sender's signature covers both device envelopes.
async function identity(view,from,to,anchor){
  const key=JSON.stringify([from,to,anchor]);
  if(!view.anchors.has(key))
    view.anchors.set(key,await chatIdentity(view.request,view.config,from,to,anchor));
  return view.anchors.get(key);
}

export async function verifiedRecord(view,item){
  const {who}=view;
  const {context:{self,peer},offer,other,seq,archive}=item;
  const mine=self.name===who.name;
  requireValid(mine || peer.name===who.name);
  const original=await identity(view,self.name,peer.name,archive.anchor);
  const aad=await authenticate(original,offer,other,seq,archive);
  const id=digest(aad),partner=mine?peer.name:self.name;
  return {id,partner,original,mine,aad};
}
export async function withRecord(view,item,visit){
  const {reader,who}=view;
  const {offer,other,archive,grant}=item;
  const {id,partner,original,mine,aad}=await verifiedRecord(view,item);
  let wrapped;
  if(sameOwner(who,mine?original.self:original.peer) && (mine?offer:other).vault===reader.key){
    wrapped=mine?archive.sealed.wrapped:archive.sealed.peerWrapped;
  }else if(inheritance.get(item)?.has(id)){
    wrapped=inheritance.get(item).get(id);
  }else if(reader.restored?.has(id)){
    wrapped=reader.restored.get(id);
  }else if(grant){
    const source=await identity(view,partner,who.name,grant.anchor);
    requireValid(sameOwner(source.peer,who) && grant.other.vault===reader.key);
    await authenticateGrant(source,grant.offer,grant.other,id,grant);
    wrapped=grant.wrapped;
  }else return null;
  const raw=await readKey(reader.privateKey,aad,wrapped);
  try{
    const message=await openMessage(raw,aad,archive.sealed);
    return await visit({id,aad,raw,message,mine,partner,original});
  }finally{raw.fill(0);}
}

// Explicit, thread-specific approval. Rewrap only verified packets to the
// device that signed this live invitation, never a key from a directory.
export async function sharePage(session,config,relay,check,before,progress){
  const {identity:context,offer,remote,reader,wallet,signer}=session;
  const request=(method,params=[])=>wallet.request({method,params});
  const view={request,config,who:context.self,reader,anchors:new Map()};
  const shareWith={...context.peer,device:keccak256(remote.vault)};
  const page=await readPage({...view,before,relay,check,shareWith});
  const {hash:anchor}=await request('eth_getBlockByNumber',['latest',false]);
  let shared=0,missing=0;
  for(const item of page.messages){
    const {self,peer}=item.context;
    const partner=self.name===context.self.name?peer.name:self.name;
    if(partner!==context.peer.name)continue;
    const result=await withRecord(view,item,async({id,aad,raw,mine,original})=>{
      if(sameOwner(context.peer,mine?original.peer:original.self) &&
         (mine?item.other:item.offer).vault===remote.vault)return false;
      const grant={anchor,wrapped:await wrapKey(remote.vault,aad,raw)};
      grant.sig=await signGrant(signer.privateKey,context,offer,remote,id,grant);
      await check();
      await relay('grant',{ticket:session.ticket,id,grant});
      return true;
    });
    if(result===null)missing++;
    if(result)progress(++shared);
  }
  await check();
  return {shared,missing,next:page.next};
}
