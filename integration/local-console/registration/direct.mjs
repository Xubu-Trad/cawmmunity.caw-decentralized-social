import {hexlify,getBytes,toUtf8Bytes} from '/ethers.mjs';
import {chatIdentity,statement,verifyOffer,reversed,invitationDuration,maxMessages} from './direct-protocol.mjs';

import {messageSigner,signPacket,binding,authenticate} from './dm-protocol.mjs';
import {vaultFor,sharePage} from './dm-vault.mjs';
import {sealMessage,openMessage,wrapKey,readKey} from './dm-crypto.mjs';
import {mountInbox} from './dm-inbox.mjs';

const curve={name:'ECDH',namedCurve:'P-256'};
const utf8=new TextEncoder();
const confirmation='community.caw / key confirmation v1';

async function relay(op,input) {
  const response=await fetch('/direct/'+op,{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
    body:JSON.stringify(input),keepalive:op==='end'
  });
  if(op==='poll' && response.status===503)throw Error('The local connection timed out. Reconnect and resume sharing history.');
  if(!response.ok)throw Error('This live chat is unavailable. Both people can start a new chat.');
  return response.json();
}

// A fresh ephemeral pair on each invitation and direction-specific HKDF keys
// make the sequence number unique under its AES key. The live keys are not persisted.
async function deriveKeys(s,offer) {
  const other=reversed(s.identity);
  verifyOffer(other,offer);
  const peer=await crypto.subtle.importKey('raw',getBytes(offer.key),curve,false,[]);
  const secret=await crypto.subtle.deriveBits({name:'ECDH',public:peer},s.pair.privateKey,256);
  const base=await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveKey']);
  const mine=statement(s.identity,s.offer),theirs=statement(other,offer);
  async function one(first,second,usage){
    const salt=await crypto.subtle.digest('SHA-256',utf8.encode(JSON.stringify([first,second])));
    const info=utf8.encode('community.caw local direct chat v1');
    return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info},base,{name:'AES-GCM',length:256},false,[usage]);
  }
  const encrypt=await one(mine,theirs,'encrypt'),decrypt=await one(theirs,mine,'decrypt');
  return {encrypt,decrypt};
}

function algorithm(seq) {
  const iv=new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8,seq);
  return {name:'AES-GCM',iv};
}
function valid(text) {
  return text.trim().length>0 && Array.from(text).length<=420 && !/[\uD800-\uDFFF]/u.test(text);
}

export function mountDirect(container,{config,getWallet,getAccount,getName}) {
  container.innerHTML =
    '<section class="card direct-panel" aria-labelledby="direct-title">'+
    '<p class="eyebrow">One to one · local test</p><h2 id="direct-title">Direct chat</h2>'+
    '<p class="invite-help">Both people sign a chat invitation with their own username wallet. No CAW or gas.</p>'+
    (config.history?'<p class="dm-warning">A username transfer can include your saved conversation. Either participant can share its history with a future owner. Losing both devices may make messages unreadable.</p>':'')+
    '<label for="direct-peer">Recipient username</label>'+
    '<input id="direct-peer" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Username">'+
    '<div class="actions"><button class="primary" type="button" id="direct-connect">Start chat</button>'+
    '<button class="secondary" type="button" id="direct-end" hidden>End chat</button></div>'+
    '<p class="status" id="direct-status" role="status"></p>'+
    (config.history?'<div id="direct-handoff" hidden><button type="button" id="direct-share">Share history</button><p class="helper" role="status" id="direct-recovery"></p></div>':'')+
    '<div class="direct-log" id="direct-messages" role="log" aria-label="Conversation"></div>'+
    '<form class="direct-composer"><label for="direct-text">Message</label>'+
    '<textarea id="direct-text" rows="2" placeholder="Type your message…" autocomplete="off" disabled></textarea>'+
    '<div class="actions"><button id="direct-send" type="submit" class="primary" disabled>Send</button>'+
    '<span id="direct-count" class="helper">0 / 420</span></div></form>'+
    '<p class="helper">The relay sees names and timing. Live chats last 15 minutes or 100 messages per person. '+
    (config.history?'Ending the chat keeps saved messages.':'Live only. History is unavailable in this mode.')+'</p></section>';
  const inbox=config.history?mountInbox(container,{config,getWallet,getAccount,getName},relay):null;

  const find=id=>container.querySelector('#direct-'+id);
  const peer=find('peer'),start=find('connect'),end=find('end'),status=find('status'),
        log=find('messages'),text=find('text'),send=find('send'),count=find('count');
  const handoff=find('handoff'),share=find('share'),recovery=find('recovery');
  let session=null;
  if(share)share.onclick=async()=>{
    const s=session;
    if(!s?.connected || s.sharing)return;
    share.disabled=s.sharing=true;
    const target='@'+s.to+' · NFT epoch '+s.identity.peer.epoch;
    recovery.textContent='Sign to read one inbox page and share only your conversation with '+target+'.';
    try{
      const result=await sharePage(s,config,relay,()=>check(s),s.before,count=>{
        if(session===s)recovery.textContent='Sharing '+count+'…';
      });
      active(s);
      s.before=result.next??undefined;
      share.textContent=result.next?'Share older history':'Share history';
      recovery.textContent='Shared '+result.shared+' messages with '+target+'.'+
        (result.missing?' '+result.missing+' still locked on this device.':'')+
        (result.next?' Continue to include older messages.':' Ask them to refresh saved messages.');
    }catch(error){
      if(session===s)recovery.textContent=error?.code===4001?'Share cancelled.':'Could not finish sharing. Check both owners and retry. Earlier shares may have been saved.';
    }finally{
      if(session===s)share.disabled=s.sharing=false;
    }
  };

  function update(){
    count.textContent=Array.from(text.value).length+' / 420';
    text.disabled=!session?.connected || session.outbound>maxMessages;
    send.disabled=text.disabled || session?.sending || !valid(text.value);
    peer.disabled=start.disabled=!!session;
    end.hidden=!session;
    if(handoff)handoff.hidden=!session?.connected;
    container.classList.toggle('connected',!!session?.connected);
  }
  function reset(message=''){
    const old=session;
    session=null;
    if(old){
      clearTimeout(old.timer);
      if(old.ticket)relay('end',{ticket:old.ticket}).catch(()=>{});
    }
    if(share){
      share.disabled=false;
      share.textContent='Share history';
      recovery.textContent='';
    }
    status.textContent=message;
    peer.value=text.value='';
    log.replaceChildren();
    update();
  }
  function show(s,body,mine){
    const item=document.createElement('div'),author=document.createElement('strong'),line=document.createElement('p');
    author.textContent='@'+(mine?s.from:s.to);
    line.dir='auto';
    line.textContent=body;
    item.className='direct-message'+(mine?' mine':'');
    item.append(author,line);
    log.append(item);
    log.scrollTop=log.scrollHeight;
  }
  function active(s){
    if(session!==s || getWallet()!==s.wallet || getName()!==s.from ||
       getAccount()?.toLowerCase()!==s.account || Date.now()>=s.expires)
      throw Error('Account changed or chat expired. Restart to continue.');
  }
  async function check(s){
    active(s);
    const request=(method,params=[])=>s.wallet.request({method,params});
    const [accounts,context]=await Promise.all([
      request('eth_accounts'),chatIdentity(request,config,s.from,s.to)
    ]);
    active(s);
    if(s.account!==accounts[0]?.toLowerCase() || context.self.owner.toLowerCase()!==s.account ||
       (s.identity && JSON.stringify(s.identity)!==JSON.stringify(context)))
      throw Error('Username ownership changed or your wallet does not own that username.');
    return context;
  }
  async function transmit(s,body){
    // A failed send discards the chat rather than retrying an IV.
    const seq=s.outbound++;
    let packet,archive;
    if(config.history && seq>0){
      const {hash:anchor}=await s.wallet.request({method:'eth_getBlockByNumber',params:['latest',false]});
      const aad=binding(s.identity,s.offer,s.remote,seq,anchor);
      const {sealed,raw}=await sealMessage(s.offer.vault,aad,body);
      try{
        sealed.peerWrapped=await wrapKey(s.remote.vault,aad,raw);
        packet=await crypto.subtle.encrypt(algorithm(seq),s.keys.encrypt,raw);
      }
      finally{raw.fill(0);}
      archive={anchor,sealed,sig:await signPacket(s.signer.privateKey,aad,sealed)};
    }else packet=await crypto.subtle.encrypt(algorithm(seq),s.keys.encrypt,utf8.encode(body));
    active(s);
    await relay('send',{ticket:s.ticket,seq,body:hexlify(new Uint8Array(packet)),archive});
    active(s);
  }
  async function poll(s){
    try{
      const result=await relay('poll',{ticket:s.ticket,cursor:s.inbound});
      if(result.ended){
        if(session===s){s.ticket=null;reset('Chat ended. Start a new chat to continue.');}
        return;
      }
      await check(s);
      if(result.offer){
        if(!s.keys){
          s.keys=await deriveKeys(s,result.offer);
          s.remote=result.offer;
          s.expires=Math.min(s.expires,result.offer.expires);
          active(s);
          await transmit(s,confirmation);
        }else if(JSON.stringify(s.remote)!==JSON.stringify(result.offer)){
          throw Error('Chat identity changed.');
        }
        for(const packet of result.messages){
          if(packet.seq!==s.inbound || packet.seq>maxMessages)throw Error('Unexpected message order.');
          const bytes=await crypto.subtle.decrypt(algorithm(packet.seq),s.keys.decrypt,getBytes(packet.body));
          let message;
          if(config.history && packet.seq>0){
            const raw=new Uint8Array(bytes);
            try{
              const aad=await authenticate(reversed(s.identity),s.remote,s.offer,packet.seq,packet.archive);
              const saved=await readKey(s.reader.privateKey,aad,packet.archive.sealed.peerWrapped);
              try{
                if(!saved.every((byte,i)=>byte===raw[i]))throw Error('Inconsistent device envelope.');
                message=await openMessage(raw,aad,packet.archive.sealed);
              }finally{saved.fill(0);}
            }finally{raw.fill(0);}
          }else message=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
          active(s);
          if(packet.seq===0){
            if(message!==confirmation)throw Error('Chat keys could not be confirmed.');
            s.connected=true;
            if(share){
              share.disabled=false;
              share.textContent='Share history';
              recovery.textContent='Give @'+s.to+' (epoch '+s.identity.peer.epoch+') earlier messages from this chat. Check their wallet before signing. This cannot be undone.';
            }
            status.textContent='Connected · @'+s.from+' ↔ @'+s.to+' · encrypted';
            update();
          }else{
            if(!s.connected || !valid(message))throw Error('Invalid message.');
            show(s,message,false);
          }
          s.inbound++;
        }
      }
      active(s);
      s.timer=setTimeout(()=>poll(s),s.connected?1500:800);
    }catch(error){
      const reason=['The local connection timed out. Reconnect and resume sharing history.','Chat keys could not be confirmed.','Username ownership changed or your wallet does not own that username.',
        'Chat identity changed.','The signed invitation does not match current NFT ownership.',
        'Unexpected message order.','Chat invitation expired. Start a new chat.','Account changed or chat expired. Restart to continue.'].includes(error.message)?
        error.message:'Check both usernames and reconnect to start a new conversation.';
      if(session===s)reset('Chat ended. '+reason);
    }
  }
  start.onclick=async()=>{
    if(session)return;
    const wallet=getWallet(),account=getAccount()?.toLowerCase(),from=getName(),to=peer.value.trim();
    if(!wallet || !account || !from){status.textContent='Connect your wallet and choose your registered username first.';return;}
    if(!/^[a-z0-9]+$/.test(to) || from===to){status.textContent='Enter a different username with lowercase letters and digits.';return;}
    const s=session={wallet,account,from,to,expires:Date.now()+invitationDuration,inbound:0,outbound:0};
    update();
    status.textContent='Checking both username NFTs…';
    try{
      s.identity=await check(s);
      s.pair=await crypto.subtle.generateKey(curve,false,['deriveBits']);
      const key=hexlify(new Uint8Array(await crypto.subtle.exportKey('raw',s.pair.publicKey)));
      s.offer={key,expires:s.expires};
      if(config.history){
        s.reader=await vaultFor(config,s.identity.self);
        s.offer.vault=s.reader.key;
        s.signer=await messageSigner();
        s.offer.signer=s.signer.publicKey;
      }
      active(s);
      status.textContent='Sign the invitation to @'+to+' in your disposable wallet.';
      const data=hexlify(toUtf8Bytes(statement(s.identity,s.offer)));
      s.offer.signature=await wallet.request({method:'personal_sign',params:[data,s.identity.self.owner]});
      await check(s);
      verifyOffer(s.identity,s.offer);
      const {ticket}=await relay('hello',{from,to,...s.offer});
      if(session!==s){relay('end',{ticket}).catch(()=>{});return;}
      s.ticket=ticket;
      active(s);
      status.textContent='Waiting for @'+to+' to start a chat with @'+from+'.';
      poll(s);
    }catch(e){
      if(session===s)reset(e?.code===4001?'Invitation cancelled.':'Could not start chat. Confirm both usernames and your selected wallet.');
    }
  };
  text.oninput=update;
  text.form.onsubmit=async event=>{
    event.preventDefault();
    const s=session,body=text.value;
    if(!s?.connected || s.sending || !valid(body) || s.outbound>maxMessages)return;
    s.sending=true;
    update();
    try{
      await check(s);
      await transmit(s,body);
      if(text.value===body)text.value='';
      show(s,body,true);
      if(s.outbound>maxMessages)status.textContent='Message limit reached. End this chat before starting another.';
      s.sending=false;
      update();
    }catch{
      if(session===s)reset('Could not confirm delivery. Check both owners and start a new chat.');
    }
  };
  end.onclick=()=>reset('Chat ended.');
  window.addEventListener('pagehide',()=>reset());
  return {
    open(name){
      inbox?.reset();
      if(name && name!==session?.to){reset();peer.value=name;}
    },
    hide:()=>inbox?.lock(),
    reset:()=>{inbox?.reset();reset();}
  };
}
