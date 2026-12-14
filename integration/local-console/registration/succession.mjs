import {getAddress,hexlify,toUtf8Bytes,formatEther,keccak256} from '/ethers.mjs';
import {sameOwner} from './dm-protocol.mjs';
import {vaultFor,readPage,withRecord} from './dm-vault.mjs';
import {wrapKey} from './dm-crypto.mjs';
import {invitationText,parcelText,verifyInvitation,verifyParcel,lifetime,capacity} from './succession-protocol.mjs';
import {readTransferState,submitTransfer,verifyTransfer,recoverTransfer,sameFunds} from './succession-proof.mjs';

import {confirmationId,verifyConfirmation} from './succession-confirm.mjs';

const layout='<div class="section-head"><h2 id="handoff-title">Pass on a username</h2><span class="pill">NFT transfer</span></div>'+
  '<p>Transfer the name, its vault balance and a snapshot of saved messages. Your wallet balance stays with you.</p>'+
  '<div class="exchange"><div><h3>Receive a name</h3>'+
  '<label for="receive-name">Registered username</label><input id="receive-name" autocomplete="off" autocapitalize="none" placeholder="@username">'+
  '<button id="make-invite" class="secondary">Create transfer code</button>'+
  '<div id="invitation" hidden><label for="invite-code">Send this code directly to the owner</label>'+
  '<input id="invite-code" class="mono" readonly><button id="copy-invite" class="secondary">Copy code</button></div>'+
  '<p id="invite-result" role="status" class="helper">Connect the receiving wallet. Keep this browser and its site data to read the messages.</p></div>'+
  '<div><h3>Send a name</h3><label for="handoff-code">Code from the recipient</label>'+
  '<input id="handoff-code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="0x…">'+
  '<button id="review-handoff" class="secondary">Review transfer</button>'+
  '<p class="helper">Review opens your inbox with a signature per 50 messages. End live chats first. New messages after review may need help from the other participant.</p></div></div>'+
  '<div id="handoff-preview" hidden><div id="handoff-review"></div>'+
  '<label class="accept"><input type="checkbox" id="handoff-consent"><span>I checked this address with the recipient. I give them control of this username, its CAW and the reviewed message history. The transfer is final. Previously saved copies cannot be erased.</span></label>'+
  '<button class="primary" id="send-name" disabled>Sign handoff &amp; transfer NFT</button></div>'+
  '<p role="status" id="handoff-result"></p>'+
  '<div id="recovery" hidden><p id="pending-info" class="helper"></p>'+
  '<div id="manual-receipt" hidden><label for="receipt-hash">Transfer hash from your wallet (optional)</label><input id="receipt-hash" placeholder="0x…" autocomplete="off">'+
  '<p class="helper">Leave this blank to search the last 256 local blocks. Retrying never sends another NFT transfer.</p>'+
  '<button id="discard-handoff">Discard unsent review</button></div>'+
  '<button id="retry-handoff" class="secondary">Verify &amp; retry delivery</button></div>'+
  '<div class="delivery" id="outgoing-confirmation" hidden><h3>Last delivery</h3><p id="delivery-label" class="helper"></p>'+
  '<button id="check-confirmation" class="secondary">Check recipient signature</button><p role="status" id="confirmation-result"></p></div>';

const hash=v=>/^0x[a-f0-9]{64}$/.test(v);
const amount=value=>formatEther(value).replace(/\.0$/,'')+' CAW';
function ensure(ok,message='The wallet or handoff changed. Review it again.'){
  if(!ok)throw Error(message);
}
async function relay(op,body){
  const r=await fetch('/direct/'+op,{method:'POST',headers:{'Content-Type':'application/json'},
    cache:'no-store',body:JSON.stringify(body)});
  ensure(r.ok,op==='invitation'?'Check the code, the current balance and the expiry.':'The relay could not confirm this request.');
  return r.json();
}
async function snapshot(session,invite,status){
  const {config,request,check}=session,who=invite.before;
  const reader=await vaultFor(config,who);
  const view={config,request,who,reader,anchors:new Map()};
  const entries=[];
  let before;
  do{
    status.textContent='Sign to read the next inbox page. '+entries.length+' messages checked.';
    const page=await readPage({...view,check,before,relay});
    ensure(entries.length+page.messages.length<=capacity,'Transfer paused. This inbox exceeds the 250-message local limit.');
    for(const item of page.messages){
      const entry=await withRecord(view,item,async({id,aad,raw})=>({id,wrapped:await wrapKey(invite.vault,aad,raw)}));
      ensure(entry,'Transfer paused. Recover missing messages in this browser before reviewing again.');
      entries.push(entry);
    }
    before=page.next;
  }while(before!==null);
  return entries;
}

export function mountHandoff(root,api){
  const {config}=api;
  if(config.readOnly || config.history?.mode!=='participants-v3')return {reset(){}};
  root.innerHTML=layout;
  if(config.actions.funded)root.querySelector('p').textContent='Transfer the username, its available credit, stake, future earnings and a snapshot of saved messages. Your wallet funds stay with you.';
  root.hidden=false;
  const jump=document.createElement('button');
  jump.type='button';
  jump.id='handoff-jump';
  jump.textContent='Transfer or receive a username ↓';
  jump.onclick=()=>{
    root.scrollIntoView({block:'start'});
    root.focus({preventScroll:true});
  };
  root.tabIndex=-1;
  document.querySelector('#wallet-page .hero').append(jump);
  const el=id=>root.querySelector('#'+id);
  const result=el('handoff-result'),notice=el('invite-result');
  const prefix='caw-transfer:'+config.genesis+':'+config.registry+':';
  const deliveredKey=()=>prefix+'delivered:'+api.getAccount();
  function lastDelivery(){
    el('outgoing-confirmation').hidden=true;
    el('confirmation-result').textContent='';
    el('delivery-label').textContent='';
    if(!api.getAccount())return;
    try{
      const saved=JSON.parse(localStorage.getItem(deliveredKey()));
      if(!saved || saved.invite.before.owner!==api.getAccount())return;
      verifyParcel(config,saved);
      el('delivery-label').textContent='@'+saved.invite.before.name+' → '+saved.invite.to+' · Recipient confirmation is optional. Checking it never reopens the inbox.';
      el('outgoing-confirmation').hidden=false;
    }catch{result.textContent='Unable to load the last signed handoff on this device.';}
  }
  let review=null,generation=0,busy=false;
  function clear(){
    review=null;
    el('handoff-preview').hidden=true;
    el('handoff-review').replaceChildren();
    el('handoff-consent').checked=false;
    el('send-name').disabled=true;
  }
  function controls(){
    let pending=null;
    try{
      if(api.getAccount())pending=JSON.parse(localStorage.getItem(prefix+api.getAccount()));
    }catch{result.textContent='Unable to read saved transfers in this browser.';}
    el('recovery').hidden=!pending;
    el('manual-receipt').hidden=!!pending?.hash;
    if(pending)el('pending-info').textContent='Saved handoff for @'+pending.invite.before.name+
      '. Check your wallet activity before retrying. Retrying only checks the receipt and delivers encrypted keys.';
    for(const id of ['handoff-code','review-handoff','receive-name','make-invite','retry-handoff','discard-handoff','handoff-consent'])
      el(id).disabled=busy || (!!pending && ['handoff-code','review-handoff'].includes(id));
    el('check-confirmation').disabled=busy;
    el('send-name').disabled=!!pending || busy || !review || !el('handoff-consent').checked;
  }
  function reset(){
    generation++;
    clear();
    for(const field of ['handoff-code','receive-name','invite-code','receipt-hash'])el(field).value='';
    el('invitation').hidden=true;
    notice.textContent='Keep this browser and its site data to read the messages. No test funds required to receive.';
    result.textContent='';
    lastDelivery();
    controls();
  }
  async function run(output,task){
    if(busy)return;
    if(!api.beginHandoff()){output.textContent='Finish the current wallet action first.';return;}
    busy=true;
    controls();
    const selected=generation;
    const wallet=api.getWallet(),owner=api.getAccount(),key=prefix+owner;
    const request=(method,params=[])=>wallet.request({method,params});
    const check=async()=>{
      ensure(owner && wallet,'Connect a wallet in The Workshop first.');
      const [first]=await request('eth_accounts');
      ensure(selected===generation && wallet===api.getWallet() && owner===api.getAccount() && getAddress(first)===owner);
    };
    const sign=async text=>{
      await check();
      const sig=await request('personal_sign',[hexlify(toUtf8Bytes(text)),owner]);
      await check();
      return sig;
    };
    try{
      await check();
      await task({wallet,owner,key,config,request,check,sign});
    }catch(error){
      if(selected===generation)output.textContent=error.code===4001?'Wallet request declined.':error.shortMessage||error.message;
    }finally{
      busy=false;
      api.endHandoff();
      controls();
    }
  }
  el('receive-name').oninput=()=>{
    el('invitation').hidden=true;
    el('invite-code').value='';
    notice.textContent='';
  };
  el('make-invite').onclick=()=>run(notice,async({request,check,sign,owner})=>{
    el('receive-name').oninput();
    const name=el('receive-name').value.trim().replace(/^@/,'');
    notice.textContent='Checking the username and preparing this browser…';
    const before=await readTransferState(request,config,name);
    ensure(before.owner!==owner,'Connect a different receiving wallet.');
    const reader=await vaultFor(config,{name,owner,epoch:String(BigInt(before.epoch)+1n)});
    // Leave headroom between client and relay clocks at the upper limit.
    const expires=String(Math.floor(Date.now()/1000)+lifetime-5);
    const invite={before,to:owner,vault:reader.key,expires};
    invite.signature=await sign(invitationText(config,invite));
    const code=verifyInvitation(config,invite);
    ensure((await relay('invite',{invite})).code===code);
    await check();
    el('invitation').hidden=false;
    el('invite-code').value=code;
    el('copy-invite').textContent='Copy code';
    notice.textContent='@'+name+' · '+amount(before.credit)+(config.actions.funded?' available · '+amount(before.stake)+' staked':'')+' · expires '+new Date(Number(expires)*1000).toLocaleTimeString()+
      '. After transfer, open Messages → Saved messages in this browser.';
  });
  el('copy-invite').onclick=async()=>{
    try{await navigator.clipboard.writeText(el('invite-code').value);el('copy-invite').textContent='Copied';}
    catch{el('invite-code').select();el('copy-invite').textContent='Select and copy';}
  };
  el('handoff-code').oninput=()=>{clear();result.textContent='';};
  el('handoff-consent').onchange=controls;
  function validate(session,invite){
    const code=verifyInvitation(config,invite);
    ensure(code===el('handoff-code').value.trim() && session.owner===invite.before.owner,
      'This code does not match your wallet or the recipient’s signed request.');
  }
  el('review-handoff').onclick=()=>run(result,async session=>{
    clear();
    const code=el('handoff-code').value.trim();
    ensure(hash(code),'Paste the full transfer code.');
    const {invite}=await relay('invitation',{code});
    validate(session,invite);
    const {before,to,vault}=invite;
    for(const at of [before.anchor,undefined]){
      const state=await readTransferState(session.request,config,before.name,at);
      ensure(sameOwner(before,state) && sameFunds(before,state),'The username or credit changed. Request a fresh code.');
    }
    const entries=await snapshot(session,invite,result);
    await session.check();
    validate(session,invite);
    parcelText(config,{invite,entries});
    const rows=[['Username','@'+before.name],['Recipient',to],[config.actions.funded?'Available NFT credit':'Vault balance',amount(before.credit)],
      ...(config.actions.funded?[['Staked principal',amount(before.stake)],
        ['Lifetime direct earnings',amount(before.directEarned)],['Lifetime staking rewards',amount(before.stakingEarned)],
        ['On transfer','Past earnings are already accounted for. Future earnings on earlier posts go to the name.']]:[]),
      ['Saved history',entries.length+(entries.length===1?' message':' messages')],['Ownership epoch',before.epoch+' → '+(BigInt(before.epoch)+1n)],
      ['Device fingerprint',keccak256(vault)],['Cost','Local gas only · no CAW fee']];
    for(const [label,value] of rows){
      const node=document.createElement('div'),title=document.createElement('small'),line=document.createElement('strong');
      title.textContent=label;
      line.textContent=value;
      node.append(title,line);
      el('handoff-review').append(node);
    }
    review={invite,entries};
    result.textContent='';
    el('handoff-preview').hidden=false;
    el('handoff-preview').scrollIntoView({block:'nearest'});
  });

  async function deliver(session,parcel){
    const {invite:{before,to}}=parcel;
    ensure(before.owner===session.owner);
    let proof;
    if(!parcel.hash){
      verifyParcel(config,{...parcel,hash:'0x'+'0'.repeat(64)});
      result.textContent='Searching recent blocks for the signed handoff…';
      proof=await recoverTransfer(session.request,config,before,to).catch(()=>null);
      ensure(proof,'No verified match in recent blocks. Check your wallet activity and enter the mined transaction hash to retry.');
      parcel.hash=proof.hash;
    }
    const code=verifyParcel(config,parcel),tx=parcel.hash;
    result.textContent='Checking NFT transfer '+tx+'…';
    for(let i=0;!proof && i<15;i++){
      await session.check();
      proof=await verifyTransfer(session.request,config,before,to,tx);
      if(proof)break;
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
    ensure(proof,'No receipt yet. Use retry to check the same transaction.');
    const current=await readTransferState(session.request,config,before.name);
    ensure(current.owner===to && current.epoch===proof.epoch,'The recipient no longer controls this username. Delivery stopped.');
    await session.check();
    // Keep the verified hash across a second interruption during delivery.
    const pending=JSON.parse(localStorage.getItem(session.key));
    ensure(pending && (!pending.hash || pending.hash===tx) && JSON.stringify({...pending,hash:tx})===JSON.stringify(parcel));
    if(!pending.hash)localStorage.setItem(session.key,JSON.stringify(parcel));
    result.textContent='NFT transferred. Confirming encrypted delivery…';
    const confirmed=await relay('deliver',{parcel}).catch(()=>null);
    ensure(confirmed?.code===code && confirmed.count===parcel.entries.length,
      'NFT transferred. Encrypted delivery is unconfirmed. Retry from this browser without another transfer.');
    await session.check();
    // Keep only the last signed package with ciphertext addressed to the
    // recipient device. Status checks never ask for the former owner's inbox.
    localStorage.setItem(deliveredKey(),JSON.stringify(parcel));
    localStorage.removeItem(session.key);
    lastDelivery();
    result.textContent='Transfer verified · '+tx+'\n@'+before.name+' now belongs to '+to+
      '. '+amount(proof.credit)+(config.actions.funded?' available and '+amount(proof.stake)+' staked.':' remains with the name.')+' The relay accepted '+confirmed.count+' encrypted message keys.';
    el('handoff-code').value='';
    void api.changes?.verify(result,tx,[before.name]);
    if(api.getName()===before.name)api.setName('');
    void api.refreshBalance();
  }
  el('send-name').onclick=()=>run(result,async session=>{
    const parcel=review;
    ensure(parcel && el('handoff-consent').checked && !localStorage.getItem(session.key));
    validate(session,parcel.invite);
    const {before,to}=parcel.invite;
    const text=parcelText(config,parcel);
    parcel.signature=await session.sign(text);
    validate(session,parcel.invite);
    // Verify both signatures and reserve storage before asking for a transaction.
    verifyParcel(config,{...parcel,hash:'0x'+'0'.repeat(64)});
    ensure(review===parcel && !localStorage.getItem(session.key));
    localStorage.setItem(session.key,JSON.stringify({...parcel,hash:''})+' '.repeat(66));
    clear();
    result.textContent='Confirm the username transfer in your wallet.';
    try{
      parcel.hash=await submitTransfer(session.request,config,before,to);
      api.changes?.submitted(result,before.name,parcel.hash);
    }catch(error){
      if(error.code===4001)localStorage.removeItem(session.key);
      throw error;
    }
    localStorage.setItem(session.key,JSON.stringify(parcel));
    await deliver(session,parcel);
  });
  el('retry-handoff').onclick=()=>run(result,async session=>{
    const parcel=JSON.parse(localStorage.getItem(session.key));
    if(!parcel.hash)parcel.hash=el('receipt-hash').value.trim();
    ensure(!parcel.hash || hash(parcel.hash),'Enter the mined transaction hash from your wallet.');
    await deliver(session,parcel);
  });
  el('discard-handoff').onclick=()=>run(result,async session=>{
    const parcel=JSON.parse(localStorage.getItem(session.key));
    const before=parcel.invite.before;
    ensure(!parcel.hash && sameOwner(before,await readTransferState(session.request,config,before.name)));
    if(confirm('Discard only if your wallet did not submit this transfer. You may lose the encrypted handoff if it is pending.')){
      localStorage.removeItem(session.key);
      result.textContent='Review discarded.';
    }
  });
  const status=el('confirmation-result');
  el('check-confirmation').onclick=()=>run(status,async session=>{
    status.textContent='Verifying receipt…';
    const parcel=JSON.parse(localStorage.getItem(deliveredKey()));
    const code=verifyParcel(config,parcel);
    const {before,to}=parcel.invite;
    ensure(before.owner===session.owner);
    const response=await relay('confirmation',{code});
    await session.check();
    ensure(response.id===confirmationId(config,parcel),'The response did not match this handoff.');
    const proof=await verifyTransfer(session.request,config,before,to,parcel.hash);
    ensure(proof,'The transfer is still pending.');
    await session.check();
    if(response.signature===null){
      status.textContent='Awaiting recipient confirmation. Delivery alone does not confirm the messages opened.';
      return;
    }
    verifyConfirmation(config,parcel,response.signature);
    const count=parcel.entries.length;
    status.textContent='Recipient confirmed '+count+' message'+(count===1?'':'s')+' · signature and transfer verified at block '+proof.anchor.slice(0,12)+'…';
  });
  reset();
  return {reset};
}
