import {copy,typedName,splitText,amountText,reactionReview} from './payment-terms.mjs';
import {displayUnits, message, labelPortal, receiptWallets} from './portal-messages.mjs';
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
const qty=n=>n.toLocaleString('en-US');
const names={feed:'Journal',threads:'Threads',messages:'Messages',profile:'Profile',wallet:'Wallet'};
const links=Object.entries(names).map(([id,title])=>'<a href="#'+id+'" data-tab="'+id+'">'+icon(id)+'<span data-word="'+id+'">'+title+'</span></a>').join('');
function person(name){
  return '<a class="person" translate="no" href="#profile/'+name+'">'+avatar(name)+'<span>@'+name+'</span></a>';
}
const actionButton=(op,text,value='',extra='')=>'<button type="button" class="tap '+extra+'" data-op="'+op+'" data-value="'+value+'">'+icon(op)+'<span>'+text+'</span></button>';
const layout=
'<div class="crest" aria-hidden="true"></div>'+
'<header class="mast"><a href="#feed" class="brand" aria-label="CAW A Hunter’s Dream"><strong translate="no">CAW</strong> <span>A Hunter’s Dream</span></a>'+
'<div class="controls">'+
'<div class="chain-mark" translate="no"><i></i> <span data-word="localEVM">Local EVM</span> <b>1337</b></div>'+
'<a class="boards-jump" href="#/boards" data-word-label="boardTitle" aria-label="Hunter’s Boards"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 5l7-2 2 2 2-2 7 2v15l-7-2-2 2-2-2-7 2zM12 5v15M6 9l3-1m6 0 3 1M6 13l3-1m6 0 3 1"/></svg><span data-word="boards">Boards</span></a>'+
themeMenu+
'<a class="wallet-jump" href="#wallet">'+icon('wallet')+'<span id="wallet-caption" translate="no">Connect wallet</span></a></div></header>'+
'<main id="boards" hidden></main>'+
'<div class="columns"><aside class="rail"><div class="perch" aria-hidden="true">'+circuitCrow()+'</div><nav data-word-label="socialNav" aria-label="Social navigation">'+links+'</nav>'+
'<button id="new-post" class="primary">'+icon('plus')+'<span data-word="newPost">New CAW</span></button>'+
'<div id="active-user"></div><a class="text-link" href="/checkpoint/following?from=wallet">Check a feed receipt ↗</a></aside>'+
'<main class="stream" id="central">'+
'<div class="page-head"><div><p class="tag" id="kicker">Public posts</p><h1 id="page-title">Hunter’s Journal</h1></div>'+
'<div class="mobile-crow" aria-hidden="true">'+circuitCrow()+'</div>'+
'<button class="tap square" id="reload-social" data-word-label="reload" aria-label="Refresh feed">'+icon('refresh')+'</button></div>'+
'<p role="status" id="sync-state">Reading local receipts…</p>'+
'<label id="feed-locale" class="local-language" hidden translate="no"><span data-word="language">Language</span>'+
'<select id="feed-language" autocomplete="off"><option value="en" lang="en">English</option><option value="ja" lang="ja">日本語（翻訳案）</option></select></label>'+
'<section id="topic"></section>'+
'<section class="glass composer" id="composer" data-word-label="newPublic" aria-label="New public post">'+
'<div id="reply-banner" hidden><span id="reply-to"></span><button class="tap" id="cancel-reply" data-word-label="cancelReply" aria-label="Cancel reply">'+icon('close')+'</button></div>'+
'<div class="write"><span id="author-mark"></span><textarea id="body" dir="auto" translate="no" rows="2" placeholder="What’s on your mind?" aria-label="Public post"></textarea></div>'+
'<div class="compose-foot"><span id="cost"></span><span id="count"></span><button class="primary" id="publish">Review '+icon('send')+'</button></div>'+
'<div id="compose-error" role="status"></div></section>'+
'<div id="feedback" role="status"></div><div id="timeline"></div><div id="direct" lang="en" hidden></div>'+
'</main><aside class="panel" id="discover"><section class="glass directory"><h2 data-word="find">Find hunters</h2>'+
'<label class="search-box">'+icon('search')+'<input id="find-name" data-word-label="findName" data-word-hint="findName" type="search" aria-label="Search usernames" placeholder="Search usernames" autocomplete="off"></label>'+
'<div id="members"></div></section>'+
'<section class="glass rates"><p class="tag">Local test network</p><h2>Action fees</h2><div id="fees"></div><p>Test CAW only. The wallet also pays local gas. Review every payment before signing.</p></section>'+
'</aside></div>'+
'<dialog id="confirm" aria-labelledby="confirm-title"><div class="section-head"><p class="tag" data-word="localWallet">Local wallet · 1337</p><button class="tap" id="dismiss" aria-label="Close review">'+icon('close')+'</button></div>'+
'<h2 id="confirm-title">Review</h2><div id="review-data"></div><div id="review-error" role="status"></div><div class="actions">'+
'<button class="primary" id="confirm-send" disabled>Reviewing…</button><a href="#wallet" id="go-wallet">Open wallet</a></div></dialog>';

export function mountSocial(api){
  const root=$('social');
  root.innerHTML=layout;
  const funded=Boolean(api.config.actions.funded);
  const language=()=>funded?api.language():'en';
  const t=()=>copy[language()];
  const say=(key,fields)=>message('social',language(),key,fields);
  const walletText=key=>message('wallet',language(),key);
  const html=(key,fields)=>escapeText(say(key,fields));
  const countLabel=(n,key,plural=key+'s')=>n+' '+html(n===1?key:plural);
  function actionCost(kind){
    if(!funded)return '';
    return '<small class="exact-cost">'+qty(quote(kind).fee)+' CAW</small>';
  }
  const amount=value=>amountText(displayUnits(value));
  if(funded){
    root.querySelector('.rail .text-link').dataset.word='legacy';
    $('feed-locale').hidden=false;
    $('feed-language').onchange=()=>{
      if(!signing&&!modal.open)api.chooseLanguage($('feed-language').value);
      $('feed-language').value=language();
    };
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
  const photos=mountPhotos(root,counter,api.config.readOnly,say);
  function publication(){
    const body=box.value+photos.suffix();
    return reply?encodeReply(reply,body):body;
  }
  const profile=name=>data?.profiles.find(p=>p.name===name);
  const owned=()=>data?.profiles.filter(p=>p.owner===api.getAccount())||[];
  const active=()=>owned().find(p=>p.name===api.getName())||owned()[0];
  const quote=kind=>api.actionInfo(kind);
  const errorText=e=>e?.shortMessage||e?.message||say('failed');
  const feedLink='/checkpoint/following?from=wallet';
  function labelActions(){
    const label=t(),rates=root.querySelector('.rates');
    if(funded){
      labelPortal(root,'social',language());
      $('feed-language').value=language();
      for(const area of ['#central','.rail','#discover']){
        const el=root.querySelector(area);
        el.lang=language();
      }
      for(const id of ['active-user','topic','timeline','feedback','sync-state','reply-to','members','author-mark','compose-error']){
        $(id).translate=false;
      }
      $('feedback').lang='en';
      if(!data&&!reading)$('sync-state').textContent=say('reading');
    }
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
    $('wallet-caption').textContent=address?api.getBalance()+' CAW':walletText('connect');
    const account=user?person(user.name):'<a class="text-link" href="#wallet">'+html(address?'registerName':'setup')+' ↗</a>';
    $('active-user').innerHTML='<p class="tag">'+html('myIdentity')+'</p>'+account+
      (owned().length>1?'<label>'+html('posting')+'<select id="identity-select">'+owned().map(p=>'<option '+(p.name===user.name?'selected':'')+'>'+p.name+'</option>').join('')+'</select></label>':'');
    if($('identity-select'))$('identity-select').onchange=e=>{api.setName(e.target.value);updateIdentity();render();};
    $('author-mark').innerHTML=user?avatar(user.name):icon('profile');
    $('author-mark').title=user?say('posting')+' @'+user.name:say('chooseIdentity');
    root.querySelector('.rail .text-link[href^="/checkpoint"]').href=feedLink+(user?'#name='+user.name:'');
  }
  const postsBy=name=>data.items.filter(i=>i.post.name===name && i.post.kind==='post').length;
  function directory(){
    const query=$('find-name').value.trim().toLowerCase().replace(/^@/,'');
    const users=(data?.profiles||[]).filter(p=>p.name.includes(query));
    $('members').innerHTML=users.map(p=>'<div>'+person(p.name)+'<small>'+countLabel(postsBy(p.name),'post')+'</small></div>').join('')||
      '<p class="helper">'+html(data?'noMatches':'noProfiles')+'</p>';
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
    if(target)$('reply-to').textContent=say('toAuthor',{name:target.item.post.name})+' · '+say('replyLimit',{count:Array.from(replyPrefix(reply)).length});
    box.placeholder=say(target?'replyPrompt':'prompt');
    box.setAttribute('aria-label',say(target?'publicReply':'publicPost'));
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
    const holder=funded?profile(author):null;
    const originalAbsent=Boolean(repost&&!entry);
    const unlinked=entry&&!entry.parent&&/^↳ 0x[0-9a-f]{64}\n/.test(entry.text);
    // Keep the writer, current holder and actual payee separate. A later transfer
    // can change the second. A missing receipt field cannot be inferred from either.
    const wallets=funded?receiptWallets(p.author,holder?.owner):null;
    const source=funded?'<p class="mono" data-writer>'+(wallets.writer?html('writer')+' · '+escapeText(wallets.writer):html('noWriter'))+'</p>'+
      '<p class="mono" data-owner>'+(wallets.holder?html('holder',{name:author})+' · '+escapeText(wallets.holder):html('noHolder'))+'</p>'+
      (wallets.changed?'<p class="helper" data-owner-changed>'+html('ownerChanged',{name:author})+'</p>':''):'';
    const credit=!repost?'':funded
      ? '<p data-recipient>'+html('paidName')+' · '+
        (typeof p.recipientName==='string' && p.recipientName.trim()?'@'+escapeText(p.recipientName):html('paidUnknown'))+
        ' · '+escapeText(p.authorCredit)+' CAW</p>'
      : '<p>'+html('author')+' · '+escapeText(p.authorCredit)+' CAW · '+escapeText(p.author)+'</p>';
    const controls=originalAbsent?'<p class="helper" data-unlinked>'+html('missingOriginal')+'</p>':
      '<div class="tools" lang="'+language()+'" translate="no">'+actionButton('reply',t().reply+(replies?' '+replies:''),hash)+
      (own||shared?'<span class="muted">'+icon('recaw')+' reCAW '+echoes.length+'</span>':
        actionButton('recaw','reCAW'+(echoes.length?' '+echoes.length:'')+actionCost('recaw'),hash))+
      (own||likedByMe?'<span class="muted">'+icon('like')+' '+(likedByMe?t().liked:t().like)+' '+liked.length+'</span>':
        actionButton('like',t().like+(liked.length?' '+liked.length:'')+actionCost('like'),hash))+
      (!thread?'<a aria-label="'+html('threadLink')+'" href="#thread/'+(entry?.root||hash)+'">'+icon('threads')+'</a>':'')+'</div>';
    return '<article class="glass post'+(thread?' bubble':'')+(thread&&me?.name===author?' mine':'')+'" data-hash="'+escapeText(p.hash)+'">'+
      (repost?'<a class="via" href="#profile/'+escapeText(p.name)+'">'+icon('recaw')+' @'+escapeText(p.name)+' '+html('recawed')+'</a>':'')+
      '<div class="by">'+person(author)+'<time datetime="'+time+'" title="'+time+'">'+time.slice(11,16)+' UTC · #'+height+'</time></div>'+
      (parent?'<a class="via" href="#thread/'+entry.root+'">'+html('toAuthor',{name:parent.item.post.name})+'</a>':'')+
      (unlinked?'<p class="helper" data-unlinked>'+html('noReference')+'</p>':'')+
      photoCard(entry?.text??p.body,escapeText,say)+controls+
      '<details translate="no"><summary>'+icon('receipt')+qty(paid)+' CAW · '+html('receipt')+'</summary>'+
      '<p class="mono">'+escapeText(p.hash)+'</p><p class="mono">'+html('block')+' '+escapeText(p.blockHash)+'</p>'+
      (repost?'<p class="mono">'+html('originalHash')+' · '+escapeText(p.originalHash)+'</p>':'')+
      (decodePhoto(entry?.text??p.body).hash?'<p class="mono">'+html('imageDigest')+' · '+decodePhoto(entry?.text??p.body).hash+'</p>':'')+
      source+credit+
      p.credits.map(c=>'<p>'+html('staker')+' · '+escapeText(c.amount)+' CAW · '+escapeText(c.staker)+'</p>').join('')+
      (entry?.parent?'<p class="mono">'+html('parent')+' · '+entry.parent+'</p>':'')+'</details></article>';
  }
  function profilePanel(user){
    const mine=user.owner===api.getAccount(),followed=active()?.following.includes(user.name);
    const fans=data.profiles.filter(p=>p.following.includes(user.name)).map(p=>p.name);
    const group=(people,label)=>people.length?'<details><summary>'+label+'</summary><div class="people">'+people.map(person).join('')+'</div></details>':'<span>'+label+'</span>';
    return '<section class="glass bio">'+person(user.name)+
      '<div class="metrics"><span>'+countLabel(postsBy(user.name),'post')+'</span>'+
      group(fans,countLabel(fans.length,'follower'))+group(user.following,user.following.length+' '+html('followingCount'))+'</div>'+
      (funded?'<dl class="name-funds">'+[[t().available+' CAW',user.credit],[t().staked,user.stake],
        [t().direct,user.directEarned],[t().rewards,user.stakingEarned]]
        .map(([label,value])=>{
          const formatted=amount(value);
          return '<div'+(formatted.length>10?' class="precise"':'')+'><dt>'+escapeText(label)+'</dt><dd>'+formatted+'</dd></div>';
        }).join('')+
        '</dl><p class="helper">'+html('income')+'</p>':'')+
      '<details translate="no"><summary>'+html('ownership')+'</summary><p class="mono">'+html('owner')+' '+escapeText(user.owner)+'</p>'+
      '<p class="mono">'+html('tokenId')+' '+escapeText(user.tokenId)+'</p><p>'+html('period')+' '+escapeText(user.epoch)+' · '+html('nftCredit')+' '+amount(user.credit)+' CAW</p></details>'+
      '<div class="actions">'+(mine?'<a class="text-link" href="#wallet" data-manage="'+user.name+'">'+html('manageWallet')+'</a>':
      (followed?'<span class="tag" translate="no">'+t().following+'</span>':'<button class="primary" translate="no" lang="'+language()+'" data-op="follow" data-value="'+user.name+'">'+t().follow+' · '+qty(quote('follow').fee)+' CAW</button>')+
      '<a class="text-link" href="#messages/'+user.name+'">'+icon('messages')+' '+html('message')+'</a>')+'</div></section>';
  }
  function render(){
    if(page==='wallet'||page==='boards')return;
    if(directoryView.topic()==='conversation' && data && !groups.byHash.has(which)){
      const first=groups.threads.find(t=>t.length>1)?.[0]||groups.threads[0]?.[0];
      if(first)which=first.root;
    }
    const me=active(),title=$('page-title'),topic=$('topic'),timeline=$('timeline');
    $('kicker').textContent=say(({feed:'publicPosts',following:'following',profile:'profile',threads:'conversations',thread:'thread',messages:'localMessages'})[page]);
    title.textContent=say(({feed:'journal',following:'journal',profile:'record',threads:'lamplight',thread:'note',messages:'whispers'})[page]);
    photos.unload();
    topic.replaceChildren();timeline.replaceChildren();
    if(location.hash==='#compose'||directoryView.topic()==='compose')title.textContent=say('desk');
    $('direct').hidden=page!=='messages';
    composer.hidden=!['feed','following','thread'].includes(page);
    if(page==='messages'){
      if(!me){
        const selected=profile(api.getName());
        topic.innerHTML=api.getAccount() && selected && selected.owner!==api.getAccount()?
          empty(html('locked'),html('noAccess',{name:selected.name})+' <a href="#wallet">'+html('chooseWallet')+'</a>'):
          empty(html('pick'),'<a href="#wallet">'+html('connectName')+'</a> '+html('toStart'));
      }
      $('direct').hidden=!me;
      if(which && !profile(which) && data)topic.innerHTML=empty(html('unknown'),html('confirmName'));
      return;
    }
    if(!data){counter();return;}
    let items=data.items;
    if(page==='feed'||page==='following'){
      topic.innerHTML='<div class="switch"><a href="#feed" aria-current="'+(page==='feed')+'">'+html('latest')+'</a><a href="#following" aria-current="'+(page==='following')+'">'+html('following')+'</a></div>'+
        (funded && me?'<div class="funded-strip"><span>@'+me.name+' · '+html('availableAmount',{amount:amount(me.credit)})+' · '+html('stakeAmount',{amount:amount(me.stake)})+'</span>'+
          '<a href="#wallet" data-manage="'+me.name+'">'+html(displayUnits(me.credit)<BigInt(quote('post').fee)*10n**18n?'deposit':'manage')+' ↗</a></div>':'');
      if(page==='following')items=items.filter(i=>me?.following.includes(i.post.name));
    }else if(page==='profile'){
      const user=which?profile(which):me;
      if(!user){
        title.textContent=say(which?'unknownProfile':'people');
        topic.innerHTML=empty(html(which?'missing':'identityMoves'),'<a href="#wallet">'+html('chooseInWallet')+'</a> '+html('exploreProfile'))+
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
          '<div><b>@'+first.item.post.name+'</b><p>'+escapeText(decodePhoto(first.text).text||say('picture'))+'</p><small>'+ countLabel(group.length-1,'reply','replies')+' · '+html('latestFrom')+' @'+last.item.post.name+'</small></div></a>';
      }).join('')||empty(html('noThreads'),html('startThread')+' <a href="#messages">'+html('messages')+'</a>');
      return;
    }else if(page==='thread'){
      const first=groups.byHash.get(which);
      topic.innerHTML='<a class="text-link" href="#feed">'+icon('back')+' '+html('back')+'</a>';
      const chain=groups.threads.find(t=>t[0].root===first?.root);
      if(!chain){composer.hidden=true;timeline.innerHTML=empty(html('missingPost'),html('notHere'));return;}
      if(!reply || groups.byHash.get(reply)?.root!==first.root)setReply(which);
      timeline.innerHTML=chain.map(entry=>card(entry.item,true)).join('');
      photos.load();
      counter();return;
    }
    timeline.innerHTML=items.map(i=>card(i)).join('')||empty(html('noPosts'),html(page==='following'?'followHelp':'publishHelp'));
    photos.load();
    counter();
  }
  async function read(path){
    const r=await fetch(path,{cache:'no-store'});
    if(!r.ok)throw Error((await r.text()).slice(0,190)||'Local node unavailable.');
    return r.json();
  }
  function syncLabel(result){
    return say(result.signed?'pinned':'local')+' '+Number(result.height)+' · '+countLabel(result.items.length,'entry','entries');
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
      $('sync-state').textContent=say('sync');
      const next=await read('/social');
      if(funded && next.funded?.address!==api.config.actions.funded)throw Error(say('different'));
      const updated=threadIndex(next.items);
      if(api.getAccount())await api.refreshBalance();
      data=next;groups=updated;
      if(reply && !groups.byHash.has(reply)){
        $('compose-error').textContent=say('lostReply');
      }
      if(page==='wallet')return;
      $('sync-state').textContent=syncLabel(next);
      updateIdentity();directory();render();
      if(location.hash==='#compose')box.focus();
    }catch(error){
      direct.reset();
      data=null;groups=threadIndex([]);
      $('sync-state').textContent=say('paused')+' '+errorText(error);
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
      if(kind==='post' && reply && !groups.byHash.has(reply))throw Error(say('lostTarget'));
      const r=await api.review(kind,value,me.name);
      if(ticket!==request || !modal.open)return;
      if(afterApproval && r.needsApproval)throw Error(say('pending'));
      const price=quote(kind),{terms,fee}=price,p=r.payment;
      const context=r.original?'@'+r.original.name+'\n'+r.original.body:kind==='follow'?'@'+value:value;
      const cost=qty(fee);
      if(funded&&(!p.funded||p.kind!==kind||p.name!==me.name||amountText(p.amount)!==cost||
         !!p.payee!==!!price.direct||p.approval!==r.needsApproval))throw Error(say('reviewAgain'));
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
          '<p class="note">'+(r.needsApproval?label.first:(afterApproval?say('approvalOk')+' ':'')+label.final)+'</p>'+
          '<details><summary>'+label.details+'</summary><pre lang="en">'+escapeText(r.summary+(r.original?'\nOriginal '+value:''))+'</pre></details>';
      }
      if(kind==='post')photos.review(body);
      reviewed={r,kind,value,name:me.name,parent:reply};
      submit.textContent=r.needsApproval?say('approval',{amount:cost}):kind==='post'?label.write:label.pay;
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
      if(active()?.name!==name || (kind==='post' && (parent!==reply || value!==publication())))throw Error(say('draftChanged'));
      if(parent && kind==='post'){
        const current=await read('/social');
        if(!current.items.some(i=>i.post.hash===parent))throw Error(say('missingParent'));
      }
      if(kind==='post' && !r.needsApproval && photos.suffix()){
        await photos.store();
        if(active()?.name!==name || parent!==reply || value!==publication())throw Error(say('draftChanged'));
      }
      const receipt=await api.sign(r);
      if(receipt.approval){
        await prepare(kind,value,true);
        return;
      }
      modal.close();
      if(kind==='post'){box.value='';drafts.delete(parent);photos.clear();setReply(null);}
      $('feedback').textContent=receipt.evidence.replace(/^\d+/,amount=>qty(BigInt(amount)))+' · block '+receipt.block;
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
    languageChanged(){
      labelActions();
      photos.languageChanged();
      counter();
      updateIdentity();
      directory();
      if(data&&!reading)$('sync-state').textContent=syncLabel(data);
      if(page!=='wallet')render();
    },
    connected(){handoff.reset();},
    reset(){handoff.reset();direct.reset();if(modal.open)modal.close();box.value='';drafts.clear();photos.reset();reply=null;data=null;groups=threadIndex([]);$('feedback').textContent='';if(page!=='wallet')route();},
    nameChanged(){direct.reset();}
  };
}
