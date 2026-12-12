// Ciphertext relay only. Participants sign their device keys, and rewrap
// individual message keys for another current owner in their own browsers.
import {retryRead,challengeClock} from './dm-reads.mjs';
import {randomBytes} from 'node:crypto';
import {homedir} from 'node:os';
import {isAbsolute,join} from 'node:path';
import {verifyMessage} from 'ethers';
import {chatIdentity,verifyOffer,reversed} from './direct-protocol.mjs';
import {mailboxOwner,unlockText,authenticate,authenticateGrant,digest,sameOwner} from './dm-protocol.mjs';
import {openDmStore} from './dm-store.mjs';
import {verifyInvitation,verifyParcel} from './succession-protocol.mjs';
import {confirmationId,verifyConfirmation} from './succession-confirm.mjs';
import {readTransferState,verifyTransfer,sameFunds} from './succession-proof.mjs';
import {recoveryScope,verifyBackup} from './dm-recovery-format.mjs';

function assert(ok){
  if(!ok)throw Error('Unavailable history.');
}
const target=({name,owner,epoch},reader)=>digest(['community.caw / grant target v3',name,owner,epoch,reader]);

// Commit only signed fields in a stable order, so retries are idempotent
// even if a client serializes its object keys in a different order.
function invitationFields({before:{name,owner,epoch,credit,anchor,stake,directEarned,stakingEarned},to,vault,expires,signature}){
  return {before:{name,owner,epoch,credit,stake,directEarned,stakingEarned,anchor},to,vault,expires,signature};
}
function parcelFields({invite,entries,signature,hash}){
  return {invite:invitationFields(invite),entries:entries.map(({id,wrapped})=>({id,wrapped})),signature,hash};
}

export async function openHistory(base,request,home=process.env.CAW_DM_HOME||join(homedir(),'.community-caw','local-dm')){
  assert(isAbsolute(home));
  // Old operator-readable archives and recovery files are never opened.
  const directory=join(home,'participants-v3');
  const config={...base,history:{mode:'participants-v3'}};
  const namespace=digest(['community.caw / inbox v3',config.genesis,config.registry,config.actions.posts]);
  const store=openDmStore(directory,namespace,packet=>verifyParcel(config,JSON.parse(packet)));
  const challenges=new Map();
  async function current(name){return mailboxOwner(request,config,name);}

  async function at(anchors,from,to,anchor){
    const pair=JSON.stringify([from,to,anchor]);
    if(!anchors.has(pair))anchors.set(pair,await chatIdentity(request,config,from,to,anchor));
    return anchors.get(pair);
  }
  async function verified(record,anchors){
    const {anchor,from,to,packet,id}=record;
    const {offer,other,seq,archive}=JSON.parse(packet);
    assert(anchor===archive.anchor);
    const context=await at(anchors,from,to,anchor);
    const aad=await authenticate(context,offer,other,seq,archive);
    assert(digest(aad)===id);
    return {context,offer,other,seq,archive};
  }

  async function checkReview(before,anchor){
    const state=await readTransferState(request,config,before.name,anchor);
    assert(sameOwner(before,state) && sameFunds(before,state));
  }

  async function invitation(op,input){
    const create=op==='invite';
    const invite=create?input.invite:JSON.parse(store.findInvitation(input.code));
    const code=verifyInvitation(config,invite);
    assert(create || code===input.code);
    const {before}=invite;
    await checkReview(before,before.anchor);
    await checkReview(before);
    // Recheck freshness after the RPC work, before disclosing or storing it.
    assert(verifyInvitation(config,invite)===code);
    if(!create)return {invite};
    store.invite(code,Number(invite.expires),JSON.stringify(invitationFields(invite)));
    return {code};
  }

  // A mined handoff is historical evidence. Retrying its signed envelope
  // after the invitation expires must not require a second transaction.
  async function verifyDelivery(parcel){
    const code=verifyParcel(config,parcel);
    const {before,to}=parcel.invite;
    await checkReview(before,before.anchor);
    const proof=await verifyTransfer(request,config,before,to,parcel.hash);
    assert(proof && proof.to===to && proof.name===before.name && proof.oldEpoch===before.epoch);
    return {code,who:{name:proof.name,owner:proof.to,epoch:proof.epoch}};
  }

  async function deliver(parcel){
    const {code,who}=await verifyDelivery(parcel);
    const {invite,entries}=parcel,anchors=new Map();
    // No foreign conversations or messages from after this sale. The
    // signed packet must belong to the name even for a second transfer.
    for(const {id} of entries){
      const record=store.get(id);
      assert(record && (record.from===who.name || record.to===who.name));
      const {context}=await verified(record,anchors);
      const author=record.from===who.name?context.self:context.peer;
      assert(BigInt(author.epoch)<BigInt(who.epoch));
    }
    assert(sameOwner(who,await current(who.name)));
    store.deliver(target(who,invite.vault),JSON.stringify(parcelFields(parcel)));
    return {code,count:entries.length};
  }

  async function inheritance(who,reader){
    const packet=store.findInheritance(target(who,reader));
    if(!packet)return;
    const parcel=JSON.parse(packet);
    assert(parcel.invite.vault===reader && sameOwner(who,(await verifyDelivery(parcel)).who));
    return parcel;
  }

  // The invitation code is only a receipt locator. Neither the signed
  // parcel nor the browser key or account details leave this operation.
  async function confirmation(op,input){
    const write=op==='confirm';
    assert(input && typeof input==='object' && !Array.isArray(input) &&
      Object.keys(input).length===(write?2:1) && Object.hasOwn(input,'code') &&
      (!write || Object.hasOwn(input,'signature')));
    const {code}=input;
    const row=store.receipt(code);
    assert(row);
    const parcel=JSON.parse(row.packet);
    const delivery=await verifyDelivery(parcel);
    assert(delivery.code===code && target(delivery.who,parcel.invite.vault)===row.target);
    const id=confirmationId(config,parcel);
    assert(row.id===null || row.id===id);
    let signature=row.signature;
    if(write){
      verifyConfirmation(config,parcel,input.signature);
      // Confirmations can be read after another transfer, but cannot be
      // submitted by anyone except the original, still-current recipient.
      assert(sameOwner(delivery.who,await current(delivery.who.name)));
      signature=store.confirm(code,id,input.signature);
    }
    if(signature!==null)verifyConfirmation(config,parcel,signature);
    return {id,signature};
  }

  // Reconstruct the grantor from the original record's other username.
  // A later transfer of that other name need not invalidate a prior grant.
  async function findGrant(record,who,reader,anchors){
    const {id,from,to}=record;
    const packet=store.findGrant(id,target(who,reader));
    if(!packet)return;
    const {anchor,offer,other,wrapped,sig}=JSON.parse(packet);
    assert(other.vault===reader && (who.name===from || who.name===to));
    const context=await at(anchors,who.name===from?to:from,who.name,anchor);
    assert(sameOwner(context.peer,who));
    await authenticateGrant(context,offer,other,id,{anchor,wrapped,sig});
    return {context,offer,other,anchor,wrapped,sig};
  }

  async function grant(client,id,input,stillActive){
    const {context,offer,peer}=client,other=peer.offer;
    const {self,peer:recipient}=context;
    const record=store.get(id);
    assert(record && ((record.from===self.name && record.to===recipient.name) ||
                      (record.to===self.name && record.from===recipient.name)));
    const {anchor,wrapped,sig}=input;
    assert([anchor,wrapped,sig].every(value=>typeof value==='string'));
    await authenticateGrant(context,offer,other,id,{anchor,wrapped,sig});
    const anchors=new Map();
    const original=await verified(record,anchors);
    const sent=record.from===self.name;
    const originalOwner=sent?original.context.self:original.context.peer;
    const originalReader=sent?original.offer.vault:original.other.vault;
    // A participant may pass on only records addressed to its signed vault,
    // including those that device recovered in an earlier handoff.
    if(!sameOwner(self,originalOwner) || originalReader!==offer.vault){
      const granted=await findGrant(record,self,offer.vault,anchors);
      if(!granted)assert((await inheritance(self,offer.vault))?.entries.some(entry=>entry.id===id));
    }
    // Repeating a page after an interruption must not block later packets.
    // Validate the first, immutable share without replacing its ciphertext.
    const existing=await findGrant(record,recipient,other.vault,anchors);
    const then=await at(anchors,self.name,recipient.name,anchor);
    assert(JSON.stringify(context)===JSON.stringify(then));
    const [left,right]=await Promise.all([current(self.name),current(recipient.name)]);
    assert(sameOwner(self,left) && sameOwner(recipient,right));
    verifyOffer(context,offer);
    verifyOffer(reversed(context),other);
    assert(stillActive());
    if(!existing)store.grant(id,target(recipient,other.vault),JSON.stringify({offer,other,anchor,wrapped,sig}));
  }

  async function save(client,seq,input,stillActive){
    const {context,offer,peer}=client,other=peer.offer;
    const {name:from}=context.self,{name:to}=context.peer;
    assert(typeof input?.sig==='string' && typeof input?.anchor==='string' &&
      ['iv','body','wrapped','peerWrapped'].every(k=>typeof input.sealed?.[k]==='string'));
    const {anchor,sig,sealed:{iv,body,wrapped,peerWrapped}}=input;
    const archive={anchor,sig,sealed:{iv,body,wrapped,peerWrapped}};
    const aad=await authenticate(context,offer,other,seq,archive);
    const original=await chatIdentity(request,config,from,to,anchor);
    const latest=await chatIdentity(request,config,from,to);
    assert(JSON.stringify(context)===JSON.stringify(original) && JSON.stringify(context)===JSON.stringify(latest));
    verifyOffer(context,offer);
    verifyOffer(reversed(context),other);
    assert(stillActive());
    // A synchronous commit precedes live acknowledgement. There is no fallback
    // to a transient message when both people signed for a saved conversation.
    store.append({id:digest(aad),from,to,anchor,packet:JSON.stringify({offer,other,seq,archive})});
    return archive;
  }

  async function access(op,input){
    if(op==='backup'){
      const {name,box}=input;
      const who=await current(name);
      const id=verifyBackup(config,who,box);
      assert(sameOwner(who,await current(name)));
      const now=Date.now();
      assert(box.expires>now && box.expires<=now+65000);
      store.backup(recoveryScope(config,who),box.previous,id,JSON.stringify(box));
      return {id};
    }
    if(op==='invite' || op==='invitation')return invitation(op,input);
    if(op==='deliver')return deliver(input.parcel);
    if(op==='confirm' || op==='confirmation')return confirmation(op,input);
    for(const [id,item] of challenges)if(item.expires<=item.clock.now())challenges.delete(id);
    if(op==='challenge'){
      const {name,before,reader,shareWith}=input;
      assert(typeof reader==='string' && /^0x[0-9a-f]{844}$/.test(reader));
      const who=await current(name);
      const challenge='0x'+randomBytes(32).toString('hex'),clock=challengeClock(),expires=clock.expires;
      const query={challenge,expires,before,reader,shareWith};
      unlockText(config,who,query,clock.now());
      assert(challenges.size<128);
      challenges.set(challenge,{...query,who,clock});
      return {challenge,expires,who};
    }
    assert(op==='history');
    const {challenge,signature}=input;
    const query=challenges.get(challenge);
    challenges.delete(challenge);
    assert(query && typeof signature==='string');
    return retryRead(()=>readHistory(query,signature));
  }

  async function readHistory(query,signature){
    const {who,reader,before}=query;
    const text=unlockText(config,who,query,query.clock.now());
    assert(verifyMessage(text,signature)===who.owner);
    // Both ends of release check latest canonical authority, even if a public
    // feed checkpoint is pinned or the account later reacquires the same NFT.
    assert(sameOwner(who,await current(who.name)));
    const rows=store.list(who.name,before),messages=[],anchors=new Map();
    for(const row of rows){
      const message=await verified(row,anchors);
      const grant=await findGrant(row,who,reader,anchors);
      messages.push({cursor:row.cursor,storedAt:row.storedAt,...message,...(grant?{grant}:{})});
    }
    const parcel=await inheritance(who,reader);
    // Only a successfully authenticated first page gets the sealed keys.
    // No reader, owner or epoch supplied by the caller selects the snapshot.
    const row=before===undefined && store.findBackup(recoveryScope(config,who));
    const backup=row?JSON.parse(row.packet):null;
    if(row)assert(verifyBackup(config,who,backup)===row.revision);
    assert(sameOwner(who,await current(who.name)) && query.clock.now()<query.expires);
    return {who,messages,next:rows.length===50?rows.at(-1).cursor:null,
      ...(parcel?{inheritance:parcel}:{}),...(backup?{backup}:{})};
  }
  return {publicConfig:config.history,save,grant,access,close:()=>store.close()};
}
