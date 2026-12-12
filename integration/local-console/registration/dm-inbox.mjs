import {openArchive,exportArchive} from './dm-archive.mjs';
import {newCode,saveSnapshot,restoreSnapshot} from './dm-recovery.mjs';
import {mailboxOwner,sameOwner} from './dm-protocol.mjs';
import {vaultFor,readPage,withRecord} from './dm-vault.mjs';

import {hexlify,toUtf8Bytes} from '/ethers.mjs';
import {verifyParcel} from './succession-protocol.mjs';
import {checkSnapshot,confirmationText,confirmationId,verifyConfirmation} from './succession-confirm.mjs';

export function mountInbox(container,{config,getWallet,getAccount,getName},relay){
  const chat=container.querySelector('.direct-panel');
  const node=document.createElement('section');
  node.className='glass inbox';
  node.hidden=true;
  node.innerHTML='<p class="tag">Username NFT · saved history</p><h2>Saved messages</h2>'+
    '<p class="helper">Unlock history on a known device, or restore a backup with your current wallet and recovery code.</p>'+
    '<div class="actions"><button type="button" class="primary" id="dm-unlock">Unlock history</button>'+
    '<button type="button" id="dm-open-file">Open .caw file</button><input type="file" id="dm-import" accept=".caw" hidden>'+
    '<button type="button" id="dm-lock" hidden>Lock</button></div>'+
    '<p class="status" id="dm-status" role="status"></p>'+
    '<details class="portable" id="dm-portable"><summary>New device recovery</summary>'+
    '<p class="helper">Use the wallet that owns this name. Messages stay encrypted on the relay. No CAW or gas.</p>'+
    '<label for="dm-restore-code">Recovery code</label>'+
    '<input id="dm-restore-code" type="password" maxlength="90" autocomplete="off" spellcheck="false" placeholder="Paste your saved code">'+
    '<div class="actions"><button id="dm-restore" type="button" class="primary">Restore messages</button></div>'+
    '<p class="helper">On your original device, back up up to 250 readable messages. Repeat after new chats or a transfer. Each backup replaces the last one for this owner and needs its own code.</p>'+
    '<button id="dm-create-code" type="button">Create backup code</button>'+
    '<div id="dm-secret" hidden><p>Keep this code offline. Anyone with the code and a copy of the encrypted data can read this snapshot.</p>'+
    '<code id="dm-new-code" tabindex="0"></code>'+
    '<p class="helper">Save it before continuing. Sign once per 50 messages, then approve the encrypted backup.</p>'+
    '<div class="actions"><button id="dm-save-code" type="button" class="primary">I saved it · Back up</button>'+
    '<button id="dm-discard" type="button">Cancel</button></div></div></details>'+
    '<div id="dm-delivery" class="delivery" hidden><p class="tag">Inherited messages</p>'+
    '<p class="helper">Optional · Verify the entire snapshot, then sign to tell the previous owner it opened here. Each page needs a signature. No CAW or gas.</p>'+
    '<button type="button" id="confirm-history">Verify &amp; confirm receipt</button>'+
    '<p class="helper">Save a copy of the inherited snapshot while the relay is available. To reopen it without the relay you’ll need this browser’s site data, the current wallet and the local chain.</p>'+
    '<button type="button" id="dm-export">Save encrypted .caw file</button>'+
    '<p id="confirmation-status" class="helper" role="status"></p></div>'+
    '<div id="dm-entries" aria-label="Saved messages"></div>'+
    '<button type="button" id="dm-older" hidden>Read older messages</button>';
  const tabs=document.createElement('div');
  tabs.className='switch dm-tabs';
  tabs.innerHTML='<button type="button" id="dm-live">Direct chat</button><button type="button" id="dm-saved">Saved messages</button>';
  container.prepend(tabs,node);
  const by=id=>container.querySelector('#dm-'+id);
  const live=by('live'),saved=by('saved'),unlock=by('unlock'),lock=by('lock'),
    older=by('older'),status=by('status'),entries=by('entries');
  const confirm=document.getElementById('confirm-history'),receipt=document.getElementById('confirmation-status');
  const quantity=n=>n+' message'+(n===1?'':'s');
  const download=by('export'),file=by('import'),open=by('open-file');
  const portable=by('portable'),code=by('new-code'),entry=by('restore-code');
  let expiry;
  function hideSecret(){
    clearTimeout(expiry);
    entry.value=code.textContent='';
    by('secret').hidden=true;
    by('create-code').hidden=false;
  }
  function busy(value){
    for(const control of portable.querySelectorAll('button,input'))control.disabled=value;
  }
  let access=null;
  function clear(message=''){
    hideSecret();
    busy(false);
    if(access)clearTimeout(access.timer);
    access=null;
    by('delivery').hidden=true;
    receipt.textContent='';
    open.disabled=download.disabled=confirm.disabled=false;
    entries.replaceChildren();
    unlock.hidden=false;
    unlock.textContent='Unlock history';
    unlock.disabled=older.disabled=false;
    lock.hidden=older.hidden=true;
    status.textContent=message;
  }
  function select(show){
    if(!show)clear();
    live.setAttribute('aria-pressed',String(!show));
    saved.setAttribute('aria-pressed',String(show));
    node.hidden=!show;
    chat.hidden=show;
  }
  function current(s){
    if(access!==s || s.wallet!==getWallet() || s.name!==getName() ||
       s.account!==getAccount() || Date.now()>=s.until)throw Error('History locked.');
  }
  async function check(s){
    current(s);
    const [who,accounts]=await Promise.all([mailboxOwner(s.request,config,s.name),s.request('eth_accounts')]);
    current(s);
    if(who.owner!==s.account || accounts[0]?.toLowerCase()!==s.account.toLowerCase() ||
       (s.who && !sameOwner(s.who,who)))throw Error('Owner changed.');
    return who;
  }
  function guard(s){
    s.timer=setTimeout(async()=>{
      try{await check(s);guard(s);}
      catch{if(access===s)clear('History locked. Check the current NFT owner and reconnect.');}
    },1500);
  }
  function renderRecord({message,mine,partner:otherName,original:historical},storedAt){
    const card=document.createElement('article');
    card.className='saved-message'+(mine?' mine':'');
    const header=document.createElement('header'),link=document.createElement('a'),time=document.createElement('time');
    link.href='#profile/'+otherName;
    link.textContent=(mine?'To @':'From @')+otherName;
    time.dateTime=new Date(storedAt).toISOString();
    time.textContent=new Date(storedAt).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'});
    header.append(link,time);
    const line=document.createElement('p');
    line.dir='auto';
    line.textContent=message;
    const signers=document.createElement('details'),title=document.createElement('summary'),owner=document.createElement('p');
    title.textContent='Owners when sent';
    owner.className='mono';
    owner.textContent=[historical.self,historical.peer].map(p=>'@'+p.name+' · epoch '+p.epoch+' · '+p.owner).join('\n');
    signers.append(title,owner);
    card.append(header,line,signers);
    return card;
  }
  function begin(){
    clear();
    const wallet=getWallet();
    const s=access={wallet,config,anchors:new Map(),account:getAccount(),name:getName(),until:Date.now()+120000,
      request:(method,params=[])=>wallet.request({method,params})};
    unlock.disabled=open.disabled=true;
    lock.hidden=false;
    status.textContent='Checking ownership…';
    return s;
  }
  async function read(before,recoveryCode){
    const s=begin();
    try{
      s.who=await check(s);
      s.reader=await vaultFor(config,s.who);
      current(s);
      status.textContent='Sign to read @'+s.name+' history. No CAW or gas.';
      const view={...s,before,relay,check:()=>check(s),current:()=>current(s)};
      let restored;
      if(recoveryCode!==undefined){
        busy(true);
        status.textContent='Sign to check this name and restore the encrypted snapshot.';
        restored=await restoreSnapshot(view,recoveryCode,(n,total)=>{
          current(s);
          status.textContent='Verified '+n+' of '+total+'. Sign for the next page.';
        });
      }
      const page=restored?.first??await readPage(view);
      const fragment=document.createDocumentFragment(),missing=new Set();
      for(const item of page.messages){
        current(s);
        const card=await withRecord(s,item,record=>renderRecord(record,item.storedAt));
        if(card)fragment.append(card);
        else{
          const {self,peer}=item.context;
          missing.add('@'+(self.name===s.name?peer.name:self.name));
        }
      }
      await check(s);
      entries.replaceChildren(fragment);
      if(page.inheritance){
        s.parcel=page.inheritance;
        by('delivery').hidden=false;
        receipt.textContent=quantity(s.parcel.entries.length)+' in the signed snapshot.';
      }
      unlock.disabled=open.disabled=false;
      unlock.textContent='Refresh history';
      s.next=page.next;
      older.hidden=!page.next;
      status.textContent=page.messages.length?'@'+s.name+' · NFT epoch '+s.who.epoch+' · '+s.account.slice(0,6)+'…'+s.account.slice(-4)+' · locks within 2 minutes':'No saved messages for @'+s.name+'.';
      if(missing.size)status.textContent+=' · Ask '+[...missing].join(', ')+' to share history in a live chat. Some messages are locked on this device.';
      if(restored){
        status.textContent='Restored '+quantity(restored.count)+' on this device. '+status.textContent;
        portable.open=false;
      }
      busy(false);
      guard(s);
    }catch(error){
      if(access===s)clear(error?.code===4001?'Signature cancelled.':recoveryCode!==undefined?
        'Could not restore. Check the owner, latest code, network and backup.':'History locked. Confirm the current owner, chain and device storage.');
    }
  }
  by('create-code').onclick=()=>{
    hideSecret();
    code.textContent=newCode();
    by('create-code').hidden=true;
    by('secret').hidden=false;
    code.focus();
    expiry=setTimeout(hideSecret,120000);
  };
  by('discard').onclick=hideSecret;
  portable.ontoggle=()=>{if(!portable.open)hideSecret();};
  by('restore').onclick=()=>{
    const value=entry.value;
    if(!value.trim()){entry.focus();return;}
    void read(undefined,value);
  };
  by('save-code').onclick=async()=>{
    const value=code.textContent;
    if(!value)return;
    const s=begin();
    busy(true);
    try{
      s.who=await check(s);
      s.reader=await vaultFor(config,s.who);
      current(s);
      const total=await saveSnapshot({...s,relay,check:()=>check(s),current:()=>current(s)},value,(n,seal)=>{
        current(s);
        status.textContent=seal?'Sign to back up '+quantity(n)+'.':'Sign to check the next page. '+n+' verified.';
      });
      current(s);
      portable.open=false;
      clear('Backed up '+quantity(total)+'. Keep the new code private.');
    }catch(error){
      if(access===s)clear(error?.code===4001?'Signature cancelled.':
        'Backup unconfirmed. Check ownership, connection and that all 1–250 messages open here. Keep both codes if you signed.');
    }
  };
  confirm.onclick=async()=>{
    const s=access;
    if(!s?.parcel || confirm.disabled)return;
    const parcel=s.parcel;
    confirm.disabled=unlock.disabled=older.disabled=open.disabled=download.disabled=true;
    let accepted=false;
    try{
      const view={...s,relay,check:()=>check(s)};
      const total=await checkSnapshot(view,parcel,readPage,withRecord,(seen,n,page)=>{
        current(s);
        receipt.textContent='Verifying page '+page+' · '+seen+' of '+n+' messages opened.';
      });
      await check(s);
      receipt.textContent='Sign to confirm '+quantity(total)+' to the previous owner.';
      const signature=await s.request('personal_sign',[hexlify(toUtf8Bytes(confirmationText(config,parcel))),s.who.owner]);
      await check(s);
      verifyConfirmation(config,parcel,signature);
      const reply=await relay('confirm',{code:verifyParcel(config,parcel),signature});
      await check(s);
      if(reply.id!==confirmationId(config,parcel))throw Error('Wrong confirmation.');
      verifyConfirmation(config,parcel,reply.signature);
      receipt.textContent='Confirmed '+quantity(total)+' · signature verified.';
      accepted=true;
    }catch(e){
      if(access===s)receipt.textContent=e.code===4001?'Confirmation cancelled.':'Confirmation unavailable. Check ownership, connection and all snapshot messages, then retry.';
    }finally{
      if(access===s){confirm.disabled=accepted;unlock.disabled=older.disabled=open.disabled=download.disabled=false;}
    }
  };
  download.onclick=async()=>{
    const s=access;
    if(!s?.parcel || download.disabled)return;
    const alreadyConfirmed=confirm.disabled;
    s.saving=true;
    confirm.disabled=unlock.disabled=older.disabled=download.disabled=open.disabled=true;
    try{
      const blob=await exportArchive({...s,relay,check:()=>check(s)},s.parcel,(seen,n,page)=>{
        current(s);
        receipt.textContent='Preparing encrypted file · page '+page+' · '+seen+' of '+n;
      });
      current(s);
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download='caw-inbox.caw';
      try{link.click();}finally{setTimeout(()=>URL.revokeObjectURL(link.href),30000);}
      receipt.textContent='Encrypted download ready. Keep this browser’s site data to reopen it.';
    }catch(e){
      if(access===s)receipt.textContent=e?.code===4001?'Export cancelled.':'Could not verify the complete snapshot. No file was created.';
    }finally{
      s.saving=false;
      if(access===s && s.redacted)clear(receipt.textContent);
      else if(access===s){
        confirm.disabled=alreadyConfirmed;
        unlock.disabled=older.disabled=download.disabled=open.disabled=false;
      }
    }
  };
  open.onclick=()=>file.click();
  file.onchange=async()=>{
    const selected=file.files?.[0];
    file.value='';
    if(!selected || node.hidden || open.disabled)return;
    const s=begin();
    try{
      s.who=await check(s);
      s.reader=await vaultFor(config,s.who);
      current(s);
      status.textContent='Sign locally to open this file. No CAW or gas.';
      const fragment=document.createDocumentFragment();
      const count=await openArchive({...s,check:()=>check(s)},selected,(record,time)=>{
        current(s);
        fragment.append(renderRecord(record,time));
      });
      current(s);
      entries.replaceChildren(fragment);
      status.textContent='Opened '+quantity(count)+' from file · NFT epoch '+s.who.epoch+' · locks within 2 minutes';
      unlock.disabled=open.disabled=false;
      guard(s);
    }catch(error){
      if(access===s)clear(error?.code===4001?'File opening cancelled.':'Cannot open this file. Check the username, current owner, receiving browser and file integrity.');
    }
  };
  live.onclick=()=>select(false);
  saved.onclick=()=>select(true);
  lock.onclick=()=>clear('History locked.');
  unlock.onclick=()=>read();
  older.onclick=()=>{if(access?.next)void read(access.next);};
  window.addEventListener('pagehide',()=>clear());
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)hideSecret();
    if(!document.hidden || !entries.childElementCount)return;
    // A phone may switch to a wallet app to approve a page read. Remove
    // all plaintext now. Only the guarded export may finish in this case.
    if(access?.saving){
      entries.replaceChildren();
      access.redacted=true;
      status.textContent='History hidden while saving.';
    }else clear('History locked.');
  });
  select(false);
  return {reset:()=>select(false),lock:()=>clear()};
}
