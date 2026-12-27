import {copy,typedName,splitText,amountText,reactionReview} from './payment-terms.mjs';
import {threadIndex,replyPrefix,encodeReply} from '/threads.mjs';
import {mountFlight} from '/flight.mjs';
import {mountDirectory,boardTarget} from './board-routes.mjs';
import {mountHandoff} from '/succession.mjs';
import {mountDirect} from '/direct.mjs';
import {decodePhoto} from '/post-media.mjs';
import {mountPhotos,photoCard} from '/post-media.ui.mjs';

import {icon,avatar,circuitCrow} from '/dream-icons.mjs';
import {themeMenu,mountTheme} from '/dream.mjs';

const $=id=>document.getElementById(id);
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const countLabel=(n,label,plural=label+'s')=>n+' '+(n===1?label:plural);
const qty=n=>n.toLocaleString('en-US');
const names={feed:'Journal',threads:'Threads',messages:'Messages',profile:'Profile',wallet:'Wallet'};
const links=Object.entries(names).map(([id,title])=>'<a href="#'+id+'" data-tab="'+id+'">'+icon(id)+'<span>'+title+'</span></a>').join('');
function person(name){
  return '<a class="person" href="#profile/'+name+'">'+avatar(name)+'<span>@'+name+'</span></a>';
}
const actionButton=(op,text,value='',extra='')=>'<button type="button" class="tap '+extra+'" data-op="'+op+'" data-value="'+value+'">'+icon(op)+'<span>'+text+'</span></button>';
const layout=
'<div class="crest" aria-hidden="true"></div>'+
'<header class="mast"><a href="#feed" class="brand" aria-label="CAW A Hunter’s Dream"><strong translate="no">CAW</strong> <span>A Hunter’s Dream</span></a>'+
'<div class="controls">'+
'<div class="chain-mark"><i></i> Local EVM <b>1337</b></div>'+
'<a class="boards-jump" href="#/boards" aria-label="Hunter’s Boards"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 5l7-2 2 2 2-2 7 2v15l-7-2-2 2-2-2-7 2zM12 5v15M6 9l3-1m6 0 3 1M6 13l3-1m6 0 3 1"/></svg>Boards</a>'+
themeMenu+
'<a class="wallet-jump" href="#wallet">'+icon('wallet')+'<span id="wallet-caption">Connect wallet</span></a></div></header>'+
'<main id="boards" hidden></main>'+
'<div class="columns"><aside class="rail"><div class="perch" aria-hidden="true">'+circuitCrow()+'</div><nav aria-label="Social navigation">'+links+'</nav>'+
'<button id="new-post" class="primary">'+icon('plus')+'New CAW</button>'+
'<div id="active-user"></div><a class="text-link" href="/checkpoint/following?from=wallet">Check a feed receipt ↗</a></aside>'+
'<main class="stream" id="central">'+
'<div class="page-head"><div><p class="tag" id="kicker">Public posts</p><h1 id="page-title">Hunter’s Journal</h1></div>'+
'<div class="mobile-crow" aria-hidden="true">'+circuitCrow()+'</div>'+
'<button class="tap square" id="reload-social" aria-label="Refresh feed">'+icon('refresh')+'</button></div>'+
'<p role="status" id="sync-state">Reading local receipts…</p>'+
'<section id="topic"></section>'+
'<section class="glass composer" id="composer" aria-label="New public post">'+
'<div id="reply-banner" hidden><span id="reply-to"></span><button class="tap" id="cancel-reply" aria-label="Cancel reply">'+icon('close')+'</button></div>'+
'<div class="write"><span id="author-mark"></span><textarea id="body" rows="2" placeholder="What’s on your mind?" aria-label="Public post"></textarea></div>'+
'<div class="compose-foot"><span id="cost"></span><span id="count"></span><button class="primary" id="publish">Review '+icon('send')+'</button></div>'+
'<div id="compose-error" role="status"></div></section>'+
'<div id="feedback" role="status"></div><div id="timeline"></div><div id="direct" hidden></div>'+
'</main><aside class="panel" id="discover"><section class="glass directory"><h2>Find hunters</h2>'+
'<label class="search-box">'+icon('search')+'<input id="find-name" type="search" aria-label="Search usernames" placeholder="Search usernames" autocomplete="off"></label>'+
'<div id="members"></div></section>'+
'<section class="glass rates"><p class="tag">Local test network</p><h2>Action fees</h2><div id="fees"></div><p>Test CAW only. The wallet also pays local gas. Review every payment before signing.</p></section>'+
'</aside></div>'+
'<dialog id="confirm" aria-labelledby="confirm-title"><div class="section-head"><p class="tag">Local wallet · 1337</p><button class="tap" id="dismiss" aria-label="Close review">'+icon('close')+'</button></div>'+
'<h2 id="confirm-title">Review</h2><div id="review-data"></div><div id="review-error" role="status"></div><div class="actions">'+
'<button class="primary" id="confirm-send" disabled>Reviewing…</button><a href="#wallet" id="go-wallet">Open wallet</a></div></dialog>';

export function mountSocial(api){
  const root=$('social');
  root.innerHTML=layout;
  const funded=Boolean(api.config.actions.funded);
  const language=()=>funded?api.language():'en';
  const t=()=>copy[language()];
  const amount=value=>{
    const [integer,fraction]=String(value).split('.');
    return BigInt(integer).toLocaleString('en-US')+(fraction && fraction!=='0'?'.'+fraction:'');
  };
  if(funded){
    root.querySelector('.rail .text-link').textContent='Legacy receipt viewer ↗';
  }
  mountTheme(root);
  const flight=mountFlight(root.querySelector('.mast'));
  const handoff=mountHandoff($('succession'),api);
  const direct=mountDirect($('direct'),{...api,getName:()=>active()?.name});
  const directoryView=mountDirectory(root);
  const modal=$('confirm'),submit=$('confirm-send'),box=$('body'),composer=$('composer');
  let data=null,groups=threadIndex([]),page='',which='',reply=null,reviewed=null,request=0;
  let reading=false,retry=false,signing=false,lastIdentity='';
  const drafts=new Map();
  const photos=mountPhotos(root,counter,api.config.readOnly);
  function publication(){
    const body=box.value+photos.suffix();
    return reply?encodeReply(reply,body):body;
  }
  const profile=name=>data?.profiles.find(p=>p.name===name);
  const owned=()=>data?.profiles.filter(p=>p.owner===api.getAccount())||[];
  const active=()=>owned().find(p=>p.name===api.getName())||owned()[0];
  const quote=kind=>api.actionInfo(kind);
  const errorText=e=>e?.shortMessage||e?.message||'Unable to complete this request.';
  const feedLink='/checkpoint/following?from=wallet';
  function labelActions(){
    const label=t(),rates=root.querySelector('.rates');
    for(const el of [rates,modal,$('cost'),$('publish')]){
      el.lang=language();el.translate=false;
    }
    rates.querySelector('.tag').textContent=label.local;
    rates.querySelector('h2').textContent=label.fees;
    if(funded)rates.querySelector('p:last-child').textContent=label.use;
    $('fees').replaceChildren();
    for(const k of ['post','like','recaw','follow']){
      const action=k==='post'?label.postOrReply:label[k];
      $('fees').insertAdjacentHTML('beforeend','<div><span>'+escapeText(action)+'</span><b>'+qty(quote(k).fee)+' CAW</b></div>');
    }
    $('publish').firstChild.nodeValue=label.review+' ';
    $('dismiss').setAttribute('aria-label',label.close);
    $('go-wallet').textContent=label.open;
  }
  labelActions();
  function updateIdentity(){
    const user=active(),address=api.getAccount();
    const identity=(address||'')+'/'+(user?.name||'')+'/'+(user?.epoch||'');
    if(lastIdentity && !lastIdentity.startsWith('/') && !lastIdentity.endsWith('//') && lastIdentity!==identity){
      direct.reset();reply=null;box.value='';drafts.clear();
      if(!signing && modal.open)modal.close();
    }
    lastIdentity=identity;
    $('wallet-caption').textContent=address?api.getBalance()+' CAW':'Connect wallet';
    const account=user?person(user.name):'<a class="text-link" href="#wallet">'+(address?'Register a name':'Set up your wallet')+' ↗</a>';
    $('active-user').innerHTML='<p class="tag">My identity</p>'+account+
      (owned().length>1?'<label>Posting as<select id="identity-select">'+owned().map(p=>'<option '+(p.name===user.name?'selected':'')+'>'+p.name+'</option>').join('')+'</select></label>':'');
    if($('identity-select'))$('identity-select').onchange=e=>{api.setName(e.target.value);updateIdentity();render();};
    $('author-mark').innerHTML=user?avatar(user.name):icon('profile');
    $('author-mark').title=user?'Posting as @'+user.name:'Choose an identity in Wallet';
    root.querySelector('.rail .text-link[href^="/checkpoint"]').href=feedLink+(user?'#name='+user.name:'');
  }
  const postsBy=name=>data.items.filter(i=>i.post.name===name && i.post.kind==='post').length;
  function directory(){
    const query=$('find-name').value.trim().toLowerCase().replace(/^@/,'');
    const users=(data?.profiles||[]).filter(p=>p.name.includes(query));
    $('members').innerHTML=users.map(p=>'<div>'+person(p.name)+'<small>'+countLabel(postsBy(p.name),'post')+'</small></div>').join('')||
      '<p class="helper">'+(data?'No matching names.':'No current profiles.')+'</p>';
  }
  $('find-name').oninput=directory;
  function counter(){
    const n=Array.from(box.value).length,max=420-(reply?Array.from(replyPrefix(reply)).length:0)-photos.suffix().length;
    $('count').textContent=n+' / '+max;
    $('count').classList.toggle('warn',n>max);
    $('cost').textContent=qty(quote('post').fee)+' CAW · '+t().public;
    $('publish').disabled=!data||photos.busy||(!box.value.trim()&&!photos.suffix())||n>max;
    $('reply-banner').hidden=!reply;
    const target=groups.byHash.get(reply);
    if(target)$('reply-to').textContent='Reply to @'+target.item.post.name+' · 69 characters reserved for the link';
    box.placeholder=target?'Write a public reply…':'What’s on your mind?';
    box.setAttribute('aria-label',target?'Public reply':'Public post');
  }
  function setReply(hash,focus=false){
    if(reply!==hash){
      drafts.set(reply,box.value);
      reply=hash;
      photos.select(hash);
      box.value=drafts.get(hash)||'';
    }
    $('compose-error').textContent='';
    counter();
    if(focus){box.focus();composer.scrollIntoView({block:'center'});}
  }
  box.oninput=counter;
  $('cancel-reply').onclick=()=>{setReply(null);location.hash='compose';};
  function empty(title,hint){
    return '<section class="glass empty"><h2>'+title+'</h2><p>'+hint+'</p></section>';
  }
  function card(item,thread=false){
    const {post:p,height}=item,repost=p.kind==='recaw',hash=repost?p.originalHash:p.hash;
    const entry=groups.byHash.get(hash),author=repost?p.originalName:p.name,me=active();
    const parent=groups.byHash.get(entry?.parent);
    const liked=data.likes.filter(l=>l.hash===hash);
    const echoes=data.items.filter(i=>i.post.originalHash===hash);
    const replies=entry?.replies.length||0;
    const own=me?.owner===(funded?profile(author)?.owner:p.author), likedByMe=me&&liked.some(l=>l.name===me.name);
    const shared=me&&echoes.some(i=>i.post.name===me.name);
    const time=new Date(p.timestamp*1000).toISOString();
    const paid=quote(repost?'recaw':'post').fee;
    return '<article class="glass post'+(thread?' bubble':'')+(thread&&me?.name===author?' mine':'')+'" data-hash="'+p.hash+'">'+
      (repost?'<a class="via" href="#profile/'+p.name+'">'+icon('recaw')+' @'+p.name+' reCAWed</a>':'')+
      '<div class="by">'+person(author)+'<time datetime="'+time+'" title="'+time+'">'+time.slice(11,16)+' UTC · #'+height+'</time></div>'+
      (parent?'<a class="via" href="#thread/'+entry.root+'">Reply to @'+parent.item.post.name+'</a>':'')+
      photoCard(entry?.text??p.body,escapeText)+
      '<div class="tools" lang="'+language()+'" translate="no">'+actionButton('reply',t().reply+(replies?' '+replies:''),hash)+
      (own||shared?'<span class="muted">'+icon('recaw')+' reCAW '+echoes.length+'</span>':actionButton('recaw','reCAW'+(echoes.length?' '+echoes.length:''),hash))+
      (own||likedByMe?'<span class="muted">'+icon('like')+' '+(likedByMe?t().liked:t().like)+' '+liked.length+'</span>':actionButton('like',t().like+(liked.length?' '+liked.length:''),hash))+
      (!thread?'<a aria-label="Open thread" href="#thread/'+(entry?.root||hash)+'">'+icon('threads')+'</a>':'')+'</div>'+
      '<details><summary>'+icon('receipt')+qty(paid)+' CAW · payment receipt</summary>'+
      '<p class="mono">'+p.hash+'</p><p class="mono">Block '+p.blockHash+'</p>'+
      (decodePhoto(entry?.text??p.body).hash?'<p class="mono">Image SHA-256 · '+decodePhoto(entry?.text??p.body).hash+'</p>':'')+
      (funded?'<p class="mono">Original writer · '+p.author+'</p>':'')+
      (repost?'<p>Author · '+p.authorCredit+' CAW · '+(funded?'@'+author:p.author)+'</p>':'')+
      p.credits.map(c=>'<p>Staker · '+escapeText(c.amount)+' CAW · '+c.staker+'</p>').join('')+
      (entry?.parent?'<p>Parent post · '+entry.parent+'</p>':'')+'</details></article>';
  }
  function profilePanel(user){
    const mine=user.owner===api.getAccount(),followed=active()?.following.includes(user.name);
    const fans=data.profiles.filter(p=>p.following.includes(user.name)).map(p=>p.name);
    const group=(people,label)=>people.length?'<details><summary>'+label+'</summary><div class="people">'+people.map(person).join('')+'</div></details>':'<span>'+label+'</span>';
    return '<section class="glass bio">'+person(user.name)+
      '<div class="metrics"><span>'+countLabel(postsBy(user.name),'post')+'</span>'+
      group(fans,countLabel(fans.length,'follower'))+group(user.following,user.following.length+' following')+'</div>'+
      (funded?'<dl class="name-funds">'+[['Available CAW',user.credit],['Staked CAW',user.stake],
        ['Direct earnings',user.directEarned],['Staking rewards',user.stakingEarned]]
        .map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+amount(value)+'</dd></div>').join('')+
        '</dl><p class="helper">Earnings are lifetime totals in CAW. Rewards go to the name, including payments on earlier posts.</p>':'')+
      '<details><summary>Username NFT · owner and balance</summary><p class="mono">Owner '+user.owner+'</p>'+
      '<p class="mono">Token '+user.tokenId+'</p><p>Ownership epoch '+user.epoch+' · NFT balance '+user.credit+' CAW</p></details>'+
      '<div class="actions">'+(mine?'<a class="text-link" href="#wallet" data-manage="'+user.name+'">Manage wallet ↗</a>':
      (followed?'<span class="tag" translate="no">'+t().following+'</span>':'<button class="primary" translate="no" lang="'+language()+'" data-op="follow" data-value="'+user.name+'">'+t().follow+' · '+qty(quote('follow').fee)+' CAW</button>')+
      '<a class="text-link" href="#messages/'+user.name+'">'+icon('messages')+' Message</a>')+'</div></section>';
  }
  function render(){
    if(page==='wallet'||page==='boards')return;
    if(directoryView.topic()==='conversation' && data && !groups.byHash.has(which)){
      const first=groups.threads.find(t=>t.length>1)?.[0]||groups.threads[0]?.[0];
      if(first)which=first.root;
    }
    const me=active(),title=$('page-title'),topic=$('topic'),timeline=$('timeline');
    $('kicker').textContent=({feed:'Public posts',following:'Following',profile:'Profile',threads:'Conversations',thread:'Thread',messages:'Private messages'})[page];
    title.textContent=({feed:'Hunter’s Journal',following:'Hunter’s Journal',profile:'Hunter’s Record',threads:'By the Lamplight',thread:'A Hunter’s Note',messages:'Whispers'})[page];
    photos.unload();
    topic.replaceChildren();timeline.replaceChildren();
    if(location.hash==='#compose'||directoryView.topic()==='compose')title.textContent='The Writing Desk';
    $('direct').hidden=page!=='messages';
    composer.hidden=!['feed','following','thread'].includes(page);
    if(page==='messages'){
      if(!me){
        const selected=profile(api.getName());
        topic.innerHTML=api.getAccount() && selected && selected.owner!==api.getAccount()?
          empty('History locked','This wallet does not own @'+selected.name+'. Only the current owner can open this inbox. <a href="#wallet">Choose a wallet</a>.'):
          empty('Choose an identity','<a href="#wallet">Connect a username wallet</a> to start a chat.');
      }
      $('direct').hidden=!me;
      if(which && !profile(which) && data)topic.innerHTML=empty('Unknown username','Check the current username before signing.');
      return;
    }
    if(!data){counter();return;}
    let items=data.items;
    if(page==='feed'||page==='following'){
      topic.innerHTML='<div class="switch"><a href="#feed" aria-current="'+(page==='feed')+'">Latest</a><a href="#following" aria-current="'+(page==='following')+'">Following</a></div>'+
        (funded && me?'<div class="funded-strip"><span>@'+me.name+' · '+amount(me.credit)+' CAW available · '+amount(me.stake)+' staked</span>'+
          '<a href="#wallet" data-manage="'+me.name+'">'+(Number(me.credit)<5000?'Deposit CAW':'Manage funds')+' ↗</a></div>':'');
      if(page==='following')items=items.filter(i=>me?.following.includes(i.post.name));
    }else if(page==='profile'){
      const user=which?profile(which):me;
      if(!user){
        title.textContent=which?'Unknown profile':'People';
        topic.innerHTML=empty(which?'Name unavailable':'Your identity travels with your NFT','<a href="#wallet">Choose a username in Wallet</a> or explore a profile here.')+
          '<div class="glass people">'+data.profiles.map(p=>person(p.name)).join('')+'</div>';
        return;
      }
      topic.innerHTML=profilePanel(user);
      items=items.filter(i=>i.post.name===user.name);
    }else if(page==='threads'){
      const list=groups.threads.filter(group=>group.length>1);
      timeline.innerHTML=list.map(group=>{
        const first=group[0],last=group.at(-1);
        return '<a class="glass preview" href="#thread/'+first.root+'">'+avatar(first.item.post.name)+
          '<div><b>@'+first.item.post.name+'</b><p>'+escapeText(decodePhoto(first.text).text||'Image')+'</p><small>'+ countLabel(group.length-1,'reply','replies')+' · latest from @'+last.item.post.name+'</small></div></a>';
      }).join('')||empty('No public threads yet','Use Reply on a post to begin. For one-to-one chats, open <a href="#messages">Messages</a>.');
      return;
    }else if(page==='thread'){
      const first=groups.byHash.get(which);
      topic.innerHTML='<a class="text-link" href="#feed">'+icon('back')+' Back to feed</a>';
      const chain=groups.threads.find(t=>t[0].root===first?.root);
      if(!chain){composer.hidden=true;timeline.innerHTML=empty('Post unavailable','This post is absent from the selected branch.');return;}
      if(!reply || groups.byHash.get(reply)?.root!==first.root)setReply(which);
      timeline.innerHTML=chain.map(entry=>card(entry.item,true)).join('');
      photos.load();
      counter();return;
    }
    timeline.innerHTML=items.map(i=>card(i)).join('')||empty('No posts here yet',page==='following'?'Open a profile to follow a username.':'Publish a CAW to start this feed.');
    photos.load();
    counter();
  }
  async function read(path){
    const r=await fetch(path,{cache:'no-store'});
    if(!r.ok)throw Error((await r.text()).slice(0,190)||'Local node unavailable.');
    return r.json();
  }
  async function refresh(force=false){
    if(reading){retry=true;return;}
    if(page==='wallet')return;
    reading=true;
    try{
      if(data && !force){
        const h=await read('/checkpoint/head');
        if(h.head===data.head && h.signed===data.signed)return;
      }
      $('sync-state').textContent='Checking ownership and receipts…';
      const next=await read('/social');
      if(funded && next.funded?.address!==api.config.actions.funded)throw Error('Funded deployment mismatch.');
      const updated=threadIndex(next.items);
      if(api.getAccount())await api.refreshBalance();
      data=next;groups=updated;
      if(reply && !groups.byHash.has(reply)){
        $('compose-error').textContent='The original post is no longer available. Cancel this reply or refresh.';
      }
      if(page==='wallet')return;
      $('sync-state').textContent=(next.signed?'Pinned':'Local')+' block '+Number(next.height)+' · '+countLabel(next.items.length,'verified entry','verified entries');
      updateIdentity();directory();render();
      if(location.hash==='#compose')box.focus();
    }catch(error){
      direct.reset();
      data=null;groups=threadIndex([]);
      $('sync-state').textContent='Feed paused. '+errorText(error);
      if(!signing && modal.open)modal.close();
      $('feedback').textContent='';
      $('active-user').replaceChildren();
      $('author-mark').replaceChildren();
      directory();render();counter();
    }finally{
      reading=false;
      if(retry){retry=false;void refresh(true);}
    }
  }
  function route(){
    const {key,value,id}=boardTarget(location.hash);
    const previous=page;
    page=Object.hasOwn(names,key)||['following','thread','boards'].includes(key)?key:'feed';
    which=value;
    if(page==='profile'&&value){
      try{which=typedName(decodeURIComponent(value));}catch{which='?';}
    }
    if(previous==='messages' && page!=='messages')direct.hide();
    if(key==='runtime')page='wallet';
    if(page!==previous)$('feedback').textContent='';
    if(page!=='thread' && page!=='wallet' && reply)setReply(null);
    if(modal.open && !signing)modal.close();
    root.dataset.view=page;
    root.hidden=page==='wallet';
    $('wallet-page').hidden=!root.hidden;
    flight.show(key==='compose'?'compose':page==='boards'?'feed':page);
    directoryView.show(id,page);
    if(page==='boards'){
      window.scrollTo(0,0);
      return;
    }
    if(root.hidden){
      $('enter-feed').href=reply?'#thread/'+reply:'#feed';
      if(id)return;
      if(key==='runtime')$('runtime').scrollIntoView();
      else window.scrollTo(0,0);
      return;
    }
    if(page==='messages'){
      if(/^[a-z0-9]+$/.test(value))direct.open(value);
      else if(id)$(id==='messages'||id==='shared-history'?'dm-live':'dm-saved')?.click();
    }
    if(page==='thread' && groups.byHash.has(which))setReply(which);
    for(const link of root.querySelectorAll('[data-tab]')){
      const current=page==='following'?'feed':page==='thread'?'threads':page;
      if(link.dataset.tab===current)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    }
    updateIdentity();directory();render();
    window.scrollTo(0,0);
    if(key==='compose'){setReply(null,true);}
    void refresh(!data||previous==='wallet'||previous==='boards');
  }
  function closeReview(){
    reviewed=null;request++;
    api.cancel();
    $('review-data').replaceChildren();
    $('review-error').textContent='';
  }
  $('dismiss').onclick=()=>modal.close();
  modal.oncancel=e=>{if(signing)e.preventDefault();};
  modal.onclose=closeReview;
  $('go-wallet').onclick=()=>modal.close();
  async function prepare(kind,value,afterApproval=false){
    const ticket=++request,me=active();
    reviewed=null;
    if(!modal.open)modal.showModal();
    const label=t();
    $('confirm-title').textContent=label.review+' · '+label[kind==='post'&&reply?'reply':kind];
    $('go-wallet').hidden=!!me;
    $('review-error').textContent='';
    submit.disabled=true;submit.textContent=label.working;
    const body=$('review-data');
    body.replaceChildren();
    if(!me){
      body.textContent=label.setup;
      submit.hidden=true;return;
    }
    submit.hidden=false;
    try{
      if(kind==='post' && reply && !groups.byHash.has(reply))throw Error('This reply target is no longer available.');
      const r=await api.review(kind,value,me.name);
      if(ticket!==request || !modal.open)return;
      if(afterApproval && r.needsApproval)throw Error('Allowance is still pending. Recheck your activity before retrying.');
      const price=quote(kind),{terms,fee}=price,p=r.payment;
      const context=r.original?'@'+r.original.name+'\n'+r.original.body:kind==='follow'?'@'+value:value;
      const cost=qty(fee);
      if(funded&&(!p.funded||p.kind!==kind||p.name!==me.name||amountText(p.amount)!==cost||
         !!p.payee!==!!price.direct||p.approval!==r.needsApproval))throw Error('Review the payment again.');
      const reaction=funded&&reactionReview(label,r,price,api.config.token);
      if(reaction){
        // Insert only escaped strings, including the original public post.
        const detail=escapeText(reaction.details);
        body.innerHTML='<section class="appreciation" data-holder="'+reaction.state+'">'+
          '<strong>'+escapeText(reaction.title)+'</strong>'+
          '<p>'+escapeText(reaction.split)+'</p><p>'+escapeText(reaction.who)+'</p></section>'+
          '<p>'+escapeText(reaction.from)+'</p><blockquote dir="auto">'+escapeText(context)+'</blockquote>'+
          '<p class="review-cost">'+escapeText(label.gas)+' '+escapeText(label.distribution)+'</p>'+
          '<p class="note">'+escapeText(label.pending)+'</p>'+
          '<details><summary>'+escapeText(label.records)+'</summary><pre>'+detail+'</pre>'+
          '<pre lang="en">'+escapeText(r.summary+'\nOriginal '+value)+'</pre></details>'+
          '<p class="note">'+escapeText(label.final)+'</p>';
      }else{
        const line=funded?splitText(label,kind,price):terms[0].toUpperCase()+terms.slice(1)+' CAW.';
        const recipient=p.recipient?(funded?label.credited:label.payee)+' '+(funded?'@'+p.payee+' · '+label.epoch+' '+p.targetEpoch+' · '+label.owner+' ':'')+p.recipient:'';
        body.innerHTML='<p class="tag">@'+escapeText(me.name)+' · '+cost+' '+label.cost+'</p><blockquote dir="auto">'+escapeText(context)+'</blockquote>'+
          '<p>'+escapeText(line)+'</p>'+
          (funded?'<p>'+label.from+' @'+escapeText(me.name)+' · '+label.nameBalance+' '+amountText(p.credit)+' CAW</p>':'')+
          (recipient?'<p class="mono">'+escapeText(recipient)+'</p>':'')+
          (funded?'<p class="note">'+escapeText(label.pending)+'</p>':'')+
          '<p class="review-cost">'+(funded?label.distribution+' ':'')+label.gas+'</p>'+
          '<p class="note">'+(r.needsApproval?label.first:(afterApproval?'Approval verified. ':'')+label.final)+'</p>'+
          '<details><summary>'+label.details+'</summary><pre lang="en">'+escapeText(r.summary+(r.original?'\nOriginal '+value:''))+'</pre></details>';
      }
      if(kind==='post')photos.review(body);
      reviewed={r,kind,value,name:me.name,parent:reply};
      submit.textContent=r.needsApproval?'Approve '+cost+' CAW':kind==='post'?label.write:label.pay;
      submit.disabled=false;
    }catch(error){
      if(ticket===request){$('review-error').textContent=errorText(error);submit.hidden=true;$('go-wallet').hidden=false;}
    }
  }
  submit.onclick=async()=>{
    if(!reviewed || signing)return;
    const {r,kind,value,name,parent}=reviewed;
    reviewed=null;signing=true;submit.disabled=true;
    $('dismiss').disabled=true;
    submit.textContent=t().waiting;
    try{
      if(active()?.name!==name || (kind==='post' && (parent!==reply || value!==publication())))throw Error('Draft changed. Review it again.');
      if(parent && kind==='post'){
        const current=await read('/social');
        if(!current.items.some(i=>i.post.hash===parent))throw Error('The parent post is no longer on this branch.');
      }
      if(kind==='post' && !r.needsApproval && photos.suffix()){
        await photos.store();
        if(active()?.name!==name || parent!==reply || value!==publication())throw Error('Draft changed. Review it again.');
      }
      const receipt=await api.sign(r);
      if(receipt.approval){
        await prepare(kind,value,true);
        return;
      }
      modal.close();
      if(kind==='post'){box.value='';drafts.delete(parent);photos.clear();setReply(null);}
      $('feedback').textContent=receipt.evidence.replace(/^\d+/,amount=>qty(Number(amount)))+' · block '+receipt.block;
      if(kind==='post' && !parent && page!=='feed')location.hash='feed';
      await refresh(true);
    }catch(error){
      $('review-error').textContent=errorText(error);
      $('go-wallet').hidden=false;submit.hidden=true;
    }finally{
      signing=false;$('dismiss').disabled=false;
    }
  };
  $('publish').onclick=()=>{
    try{void prepare('post',publication());}
    catch(e){$('compose-error').textContent=errorText(e);}
  };
  $('new-post').onclick=()=>{if(location.hash==='#compose')setReply(null,true);else location.hash='compose';};
  $('reload-social').onclick=()=>refresh(true);
  root.addEventListener('click',e=>{
    const manage=e.target.closest('[data-manage]');
    if(manage)api.setName(manage.dataset.manage);
    const trigger=e.target.closest('button[data-op]');
    if(!trigger)return;
    const {op,value}=trigger.dataset;
    if(op==='reply'){
      setReply(value);
      if(page!=='thread'){location.hash='thread/'+value;}
      requestAnimationFrame(()=>setReply(value,true));
    }else void prepare(op,value);
  });
  window.addEventListener('hashchange',route);
  setInterval(()=>{if(!document.hidden && page!=='wallet' && !modal.open)void refresh();},9000);
  if(api.getName() && ['like','recaw'].includes($('operation').value) && $('argument').value)history.replaceState(null,'','#wallet');
  route();
  return {
    languageChanged(){labelActions();counter();if(page!=='wallet')render();},
    connected(){handoff.reset();},
    reset(){handoff.reset();direct.reset();if(modal.open)modal.close();box.value='';drafts.clear();photos.reset();reply=null;data=null;groups=threadIndex([]);$('feedback').textContent='';if(page!=='wallet')route();},
    nameChanged(){direct.reset();}
  };
}
