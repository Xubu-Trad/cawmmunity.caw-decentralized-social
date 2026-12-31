import {lanternRules} from './rules.mjs';
// Entry points live in the existing Journal closure. No new identity, no
// global bridge, payment adapter or third-party services.
export function mountLantern({api,member,label,translate,seal,escape}){
  const root=document.documentElement,body=document.body;
  const key=()=>root.lang||'en';
  const t=name=>translate(key(),name);
  const n=v=>Number(v).toLocaleString(key());
  const el=(type,cls='',value)=>{
    const node=document.createElement(type);
    if(cls)node.className='lt-'+cls;
    if(value!==undefined)node.textContent=value;
    return node;
  };
  const stash=(box,...values)=>{box.append(...values.filter(Boolean));return box};
  const block=(cls,...values)=>stash(el('div',cls),...values);
  const tag=(text,cls='note')=>el('p',cls,text);
  const glyph=s=>{const x=el('span','icon',s);x.setAttribute('aria-hidden','true');return x};
  const button=(cls,caption,fn,id)=>{
    const x=el('button',cls,caption);x.type='button';if(id)x.dataset.lt=id;
    x.addEventListener('click',fn);return x;
  };
  const labelled=(node,name)=>{node.setAttribute('aria-label',name);return node};
  const icon=(cls,char,name,fn,id)=>labelled(stash(button(cls,'',fn,id),glyph(char)),name);
  const jump=(text,href,cls='jump')=>{
    const a=el('a',cls,text);
    a.href=href;a.addEventListener('click',()=>dismiss());return a;
  };
  const explain=(heading,...children)=>stash(el('details','info'),el('summary','',heading),...children);
  const mark=()=>{const x=el('img','emblem');x.alt='';x.src='mark.svg';return x};
  const rules=lanternRules();
  const dialog=el('dialog','dialog');
  dialog.id='lantern-game';dialog.setAttribute('aria-labelledby','lt-name');
  dialog.setAttribute('translate','no');
  const title=el('h2','title');title.id='lt-name';
  const banner=el('img','banner');banner.alt='';banner.decoding='async';
  const badge=el('span','edition');
  const handLabel=el('span','hand-label');
  const close=icon('close','×',t('close'),()=>dismiss(),'close');
  const head=block('head',block('identity',mark(),block('name',badge,handLabel,title)),close);
  const bodySlot=block('body'),notice=tag('','notice'),foot=tag('','foot');
  notice.setAttribute('role','status');notice.hidden=true;
  const content=block('content',head,notice,bodySlot,foot);
  dialog.append(banner,content);
  let owner,screen='',seat=null,pract=null,poll,bot,expire,eraseChat,
    queue=0,requestId=0,writing=false,chat,stage,confirmation=false,chatOpen=false,
    muted=false,lastRead=0,draft='',chatStamp='',lastGame='',unread=0,away=false;
  function titleFor(){
    title.textContent=t('title');
    badge.textContent=t('format');
    close.setAttribute('aria-label',t('close'));
    foot.textContent=t('note');
    if(seal)seal.textContent=t('entry');
    for(const a of document.querySelectorAll('a[data-caw-table-launch]')){
      if(a!==seal)a.textContent=t('entry');
      a.setAttribute('aria-label',t('entry')+' · '+t('title'));
      a.setAttribute('aria-haspopup','dialog');
    }
  }
  const link=()=>'<a class="lt-link" href="#lantern" data-caw-table-launch aria-haspopup="dialog">'+escape(t('entry'))+'</a>';
  function art(){
    banner.removeAttribute('src');
    const image=document.querySelector('#main img[data-scene-art]');
    if(root.hasAttribute('data-reading')||!image)return;
    const src=image.currentSrc||image.src;
    if(!src)return;
    const u=new URL(src,location.href);
    if((u.origin===location.origin&&(/^\/[a-z0-9-]+\.webp$/.test(u.pathname)||u.protocol==='blob:'))||
      /^data:image\/(?:jpeg|png|webp);base64,/.test(src))banner.src=src;
  }
  const warn=msg=>{notice.hidden=!msg;notice.textContent=msg||''};
  function clearTimers(){clearTimeout(bot);clearTimeout(poll);clearTimeout(expire);clearTimeout(eraseChat)}
  function reset(){
    clearTimers();queue++;requestId++;writing=false;confirmation=false;
    if(chat){chat.input.value='';chat.log.replaceChildren()}
    seat=chat=stage=ui=null;away=false;handLabel.textContent='';draft=chatStamp=lastGame='';unread=lastRead=0;chatOpen=false;
    bodySlot.replaceChildren();warn('');screen='';
    dialog.removeAttribute('data-busy');dialog.removeAttribute('data-chat');
  }
  function dismiss(forget=false){
    const prior=owner;owner=null;
    if(dialog.open)dialog.close();
    reset();dialog.remove();banner.removeAttribute('src');
    if(forget){pract=null;muted=false}
    if(prior?.isConnected&&!document.hidden)prior.focus({preventScroll:true});
  }
  function show(where,...nodes){
    screen=where;dialog.dataset.screen=where;
    bodySlot.replaceChildren(...nodes);dialog.scrollTop=0;
  }
  const faces=['2','3','4','5','6','7','8','9','10','J','Q','K','A'],suits=['♣','♦','♥','♠'];
  function card(id){
    if(id===undefined)return el('span','space');
    if(id===null){const back=el('span','back');back.setAttribute('aria-hidden','true');return stash(back,mark())}
    const f=rules.face(id)-2,s=rules.suit(id),front=el('span','card');
    const spoken=f>=9?t('faces').split('|')[f-9]:n(f+2);
    front.setAttribute('role','img');labelled(front,spoken+' '+t('suits').split('|')[s]);
    front.dataset.ink=['coal','wine','wine','coal'][s];
    const rank=el('b','rank',faces[f]),pip=el('span','pip',suits[s]);
    rank.setAttribute('aria-hidden','true');pip.setAttribute('aria-hidden','true');
    const mirror=el('span','mirror',suits[s]);mirror.setAttribute('aria-hidden','true');
    return stash(front,rank,pip,mirror);
  }
  function coins(){
    const x=block('chips');
    x.setAttribute('aria-hidden','true');
    for(let k=0;k<3;k++)x.append(stash(el('i','pile'),el('b'),el('b'),el('b'),el('b')));
    return x;
  }
  function dealing(){
    const art=block('fan',card(null),card(23),card(51),coins());
    art.setAttribute('aria-hidden','true');return art;
  }
  function entry(){
    reset();
    const solo=button('primary',pract?t('resume'):t('solo'),()=>practice(),'solo');
    solo.prepend(glyph('♠'));solo.append(glyph('↗'));
    const memberSide=button('invite',t('member'),()=>options(),'together');
    memberSide.prepend(glyph('♢'));memberSide.append(glyph('›'));
    const intro=block('opening',dealing(),block('choices',solo,tag(t('soloHint'),'sub'),memberSide,
      explain(t('rules'),tag(t('shortRules')),tag(t('seatInfo')),tag(t('privacy')))));
    show('welcome',intro);
  }
  function options(note=''){
    reset();
    const back=button('minor','‹ '+t('back'),()=>entry(),'back');
    if(!member()){
      const sign=member(true)?jump(label('profile.create'),'#journal/profile','primary'):
        jump(label('feed.signIn'),'/signin-with-chatgpt?return_to=%2F%23journal','primary');
      if(!member(true))sign.target='_top';
      show('join',block('option',back,el('h3','subtitle',t('member')),tag(t('personal')),sign,tag(t('seatInfo')),tag(t('privacy'))));
      return;
    }
    const input=el('input','code');
    input.placeholder='XXXX XXXX XXXX XXXX';input.maxLength=19;input.autocomplete='off';input.autocapitalize='characters';
    input.spellcheck=false;input.dir='ltr';input.required=true;
    const join=el('button','invite',t('join'));join.type='submit';join.dataset.lt='join';
    const form=stash(el('form','join'),stash(el('label','',t('code')),input),join);
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const code=input.value.replace(/[\s-]/g,'').toUpperCase();
      if(!/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{16}$/.test(code)){warn(t('issue'));input.focus();return}
      remote('join',{code});
    });
    show('join',block('option',back,el('h3','subtitle',t('member')),
      block('buttons',button('primary',t('quick'),()=>remote('find'),'find'),
        button('invite',t('invite'),()=>remote('create'),'create')),
      form,tag(t('seatInfo')),tag(t('privacy'))));
    warn(note);
  }
  function waiting(){
    const q=seat.listed;
    const copy=button('invite',t('copy'),async()=>{
      const id=seat?.code;
      try{await navigator.clipboard.writeText(id);if(seat?.code===id)copy.textContent=t('copied')}
      catch{const range=document.createRange();range.selectNodeContents(token);
        const s=getSelection();s.removeAllRanges();s.addRange(range)}
    },'copy');
    const token=el('bdi','token',seat.code.match(/.{4}/g).join(' '));
    token.dir='ltr';
    show('waiting',block('option',mark(),el('h3','subtitle',q?t('search'):t('share')),
      !q&&block('share',token,copy),tag(t('seatInfo')),
      button('minor',t('leave'),()=>remote('leave'),'leave')));
  }
  function askLeave(){
    confirmation=true;
    const row=block('confirm',el('strong','',t(screen==='solo'?'exit':'confirm')),
      button('minor',t('stay'),()=>{cancelLeave();ui.leave.focus()},'stay'),
      button('danger',t('leave'),()=>{
        if(screen==='solo'){pract=null;entry()}else remote('leave');
      },'end'));
    row.setAttribute('role','group');ui.bar.replaceWith(row);row.querySelector('button').focus({preventScroll:true});
  }
  function cancelLeave(){
    confirmation=false;
    dialog.querySelector('.lt-confirm')?.replaceWith(ui.bar);
  }
  function schedule(){
    clearTimeout(poll);
    if(!dialog.open||!seat||!member()||!['live','waiting'].includes(screen)||document.hidden)return;
    const delay=screen==='waiting'?4400:seat.game?.turn===seat.seat&&!chatOpen?4200:2100;
    poll=setTimeout(()=>remote('read'),delay);
  }
  async function remote(move,extra={}){
    if(!member()||!dialog.open||writing)return;
    const read=move==='read',sending=move==='speak'||move==='signal';
    const stamp=queue,seq=++requestId;
    const body={action:'lantern',move,...extra};
    if(seat&&!read){
      body.code=seat.code;
      if(sending)body.cursor=seat.cursor;else body.serial=seat.serial;
    }
    clearTimeout(poll);
    writing=!read;
    if(writing)dialog.dataset.busy='1';
    try{
      const data=await api('',body);
      if(seq!==requestId||stamp!==queue||!dialog.open||!member())return;
      const v=data.table;
      if(!v){
        const old=seat;
        if(move==='leave'||screen==='checking')entry();
        else options(old?t('expired'):t('issue'));
        return;
      }
      if(seat&&v.code!==seat.code){options(t('expired'));return}
      if(sending&&chat){
        if(move==='speak'&&chat.input.value===extra.text){draft='';chat.input.value=''}
        chat.feedback.textContent='';
      }
      if(!read||away)warn('');
      away=false;
      const serial=seat?.serial;
      seat=v;
      clearTimeout(expire);
      expire=setTimeout(()=>options(t('expired')),v.remaining);
      if(!v.game){if(screen!=='waiting')waiting();return}
      if(screen!=='live')room('live');
      if(serial!==v.serial)draw(v.game);
      syncChat(v.messages);
    }catch{
      if(seq!==requestId||stamp!==queue||!dialog.open||!member())return;
      if(screen==='checking'){
        show('retry',block('option',tag(t('issue')),button('invite',t('retry'),openSeat,'retry'),
          button('minor',t('solo'),()=>{reset();practice()},'solo')));
      }else if(sending&&chat){
        chat.feedback.textContent=t('slow');
      }else{
        warn(t('issue'));away=read;
        if(confirmation)cancelLeave();
      }
    }finally{
      if(seq===requestId&&stamp===queue){
        writing=false;dialog.removeAttribute('data-busy');schedule();
      }
    }
  }
  function openSeat(){
    if(!member()){entry();return}
    show('checking',block('option',mark(),tag(t('pending'))));
    remote('read');
  }
  function open(trigger){
    if(dialog.open||document.hidden||document.querySelector('dialog[open]'))return;
    owner=trigger?.closest('#seal')?document.querySelector('#seal summary'):trigger;
    document.querySelector('#seal')?.removeAttribute('open');
    body.append(dialog);art();titleFor();
    show('checking',tag(t('pending')));
    dialog.showModal();close.focus({preventScroll:true});openSeat();
  }
  let ui;
  function createChat(){
    const aside=el('aside','chat');
    aside.id='lt-talk';
    labelled(aside,t('chat'));
    const log=el('ol','log');log.setAttribute('aria-live','polite');log.setAttribute('aria-relevant','additions');
    log.tabIndex=0;labelled(log,t('chat'));
    const box=el('form','form'),input=el('input','input');
    input.autocomplete='off';input.spellcheck=false;input.maxLength=140;input.placeholder=t('say');input.dir='auto';input.required=true;
    input.enterKeyHint='send';labelled(input,t('say'));input.value=draft;
    input.addEventListener('input',()=>{draft=input.value});
    const submit=el('button','send',t('send'));submit.type='submit';submit.dataset.lt='send';
    box.append(input,submit);
    const feedback=tag('','feedback');feedback.setAttribute('role','status');
    box.addEventListener('submit',e=>{
      e.preventDefault();
      if(!input.value.trim()||/[<>\u202A-\u202E\u2066-\u2069]/u.test(input.value)){feedback.textContent=t('issue');return}
      speak({text:input.value});
    });
    const quick=block('quick');
    for(const signal of ['wave','nice','cheers','gg']){
      quick.append(button('phrase',t(signal),()=>speak({signal}),signal));
    }
    const privacy=tag(screen==='solo'?t('soloChat'):t('small')+' '+t('privacy'),'disclosure');
    const mute=button('mute',t(muted?'unmute':'mute'),()=>{
      muted=!muted;
      lastRead=seat?.cursor||0;unread=0;chatStamp='';
      syncChat(currentMessages());
    },'mute');
    const toggle=icon('hide','×',t('close'),()=>toggleChat(false),'hide');
    aside.append(block('chat-top',el('h3','',t('chat')),mute,toggle),privacy,log,quick,feedback,box);
    return {aside,log,input,quick,box,mute,feedback,toggle};
  }
  function currentMessages(){
    return (screen==='solo'?pract.messages:seat?.messages||[]).filter(m=>m.until>Date.now());
  }
  function syncChat(rows){
    if(!chat)return;
    const user=screen==='solo'?0:seat.seat;
    clearTimeout(eraseChat);
    for(const m of rows)if(!m.until)m.until=Date.now()+m.remaining;
    const items=rows.filter(m=>m.until>Date.now());
    if(items.length){
      eraseChat=setTimeout(()=>syncChat(currentMessages()),Math.max(1,Math.min(...items.map(m=>m.until))-Date.now()+1));
    }
    if(chatOpen||muted)lastRead=Math.max(lastRead,...items.map(m=>m.id));
    unread=items.filter(m=>m.seat!==user&&m.id>lastRead).length;
    ui.count.textContent=unread?' '+n(unread):'';
    if(!chatOpen){chat.log.replaceChildren();chatStamp='';return}
    const stamp=(muted?'m':'r')+items.map(m=>m.id).join('-');
    if(chatStamp===stamp)return;
    chatStamp=stamp;
    chat.mute.textContent=t(muted?'unmute':'mute');
    chat.mute.setAttribute('aria-pressed',String(muted));
    chat.box.hidden=chat.quick.hidden=muted;
    chat.feedback.hidden=muted;
    const log=chat.log,bottom=log.scrollHeight-log.scrollTop-log.clientHeight<12;
    const keep=muted?[]:items.map(m=>String(m.id));
    for(const line of [...log.children])if(!keep.includes(line.dataset.id))line.remove();
    if(!keep.length)log.append(el('li','empty',muted?t('quiet'):t('empty')));
    else for(const m of items){
      if([...log.children].some(line=>line.dataset.id===String(m.id)))continue;
      const text=m.signal?t(m.signal):m.text;
      const speaker=m.seat===user?t('you'):t(screen==='solo'?'bird':'guest');
      const line=el('li',m.seat===user?'own':'other');line.dataset.id=m.id;
      line.append(el('b','',speaker),el('bdi','text',text));log.append(line);
    }
    if(bottom||items.at(-1)?.seat===user)log.scrollTop=log.scrollHeight;
  }
  function toggleChat(on,focus=true){
    chatOpen=!!on;dialog.toggleAttribute('data-chat',chatOpen);
    chat.aside.hidden=!chatOpen;
    ui.talk.setAttribute('aria-expanded',String(chatOpen));
    chatStamp='';
    syncChat(currentMessages());
    if(focus){
      if(chatOpen){
        chat.mute.focus({preventScroll:true});
        if(innerWidth<840)chat.aside.scrollIntoView({block:'nearest'});
      }else ui.talk.focus();
    }
  }
  function speak(data){
    if(!chat||muted||!chatOpen)return;
    if(screen==='live'){remote(data.signal?'signal':'speak',data);return}
    if(screen!=='solo')return;
    const add=(i,data)=>pract.messages.push({...data,seat:i,id:++pract.cursor,until:Date.now()+180000});
    add(0,data);add(1,{signal:data.signal==='gg'?'gg':data.signal?'cheers':'wave'});
    pract.messages=pract.messages.slice(-8);draft='';chat.input.value='';chat.feedback.textContent='';
    syncChat(currentMessages());
  }
  function practice(){
    if(!pract)pract={game:rules.deal(null,undefined,0),messages:[],cursor:0};
    room('solo');draw(rules.view(pract.game,0));raven();
  }
  function raven(){
    clearTimeout(bot);
    if(!dialog.open||screen!=='solo'||pract.game.turn!==1)return;
    // A local practice opponent can only consider the public view and its own pair.
    bot=setTimeout(()=>{
      if(!dialog.open||screen!=='solo'||pract.game.turn!==1)return;
      const p=rules.view(pract.game,1),a=p.legal,chance=rules.random(100);
      const [u,v]=p.cards[1].map(rules.face);
      const ranked=p.board.length?rules.evaluate([...p.cards[1],...p.board]).rank:'';
      const strong=ranked?!['high','pair'].includes(ranked):u===v||u+v>22;
      let move=a.call?'call':'check',to;
      if(!strong&&a.call>60&&chance<44&&ranked!=='pair')move='fold';
      else if(a.raise&&chance<(strong?37:10)&&a.to<=100){
        move='raise';to=Math.min(a.max,Math.max(a.min,a.to+20));
      }
      rules.act(pract.game,1,move,to);
      draw(rules.view(pract.game,0));raven();
    },850+rules.random(360));
  }
  function play(move,to){
    if(confirmation||writing)return;
    if(screen==='solo'){
      if(move==='next'){
        pract.game=rules.deal(pract.game.stack.includes(0)?null:pract.game);
      }else{
        if(pract.game.turn!==0)return;
        rules.act(pract.game,0,move,to);
      }
      draw(rules.view(pract.game,0));raven();
    }else if(screen==='live'){
      remote(move,move==='raise'?{to}:{});
    }
  }
  function room(mode){
    lastGame='';chatStamp='';screen=mode;
    const leave=button('minor',t('leave'),askLeave,'leave');
    const talk=button('talk',t('chat'),()=>toggleChat(!chatOpen),'chat');
    const count=el('b','badge');talk.prepend(glyph('◌'));talk.append(count);
    talk.setAttribute('aria-controls','lt-talk');
    const meta=el('span','meta');
    const bar=block('toolbar',leave,meta,talk);
    const table=block('table');
    const hint=tag('','hint');hint.setAttribute('role','status');hint.setAttribute('aria-atomic','true');
    const controls=block('controls');
    ui={meta,bar,table,controls,hint,leave,talk,count};
    stage=block('stage',bar,table,hint,controls);
    chat=createChat();
    show(mode,block('room',stage,chat.aside));
    toggleChat(matchMedia('(min-width: 930px)').matches,false);
  }
  function nextControls(v){
    const a=v.legal,slot=ui.controls;
    slot.replaceChildren();
    if(v.result){
      const waiting=screen==='live'&&seat.ready[v.seat];
      if(waiting)slot.append(tag(t('ready')));
      else slot.append(button('primary',t(v.ended?'again':'next'),()=>play('next'),'next'));
      return;
    }
    if(!a){
      const waiting=stash(el('span','wait'),glyph('·  ·  ·'));
      waiting.setAttribute('aria-hidden','true');slot.append(waiting);
      return;
    }
    const moves=block('moves');
    const fold=button('fold',t('fold'),()=>play('fold'),'fold');
    const meet=button('primary',a.call?t('call')+' '+n(a.call):t('check'),()=>play(a.call?'call':'check'),'call');
    if(a.call)moves.append(fold);
    moves.append(meet);
    if(a.raise){
      const label=a.to?t('raise'):t('bet');
      const raise=button('invite',label,()=>{
        const slider=el('input','range');
        slider.type='range';slider.min=a.min;slider.max=a.max;slider.step='1';slider.value=a.min;
        labelled(slider,label);
        const cancel=icon('close','×',t('back'),()=>{nextControls(v);slot.querySelector('[data-lt=raise]')?.focus()},'cancel');
        const submit=button('primary','',()=>play('raise',Number(slider.value)),'commit');
        const update=()=>{
          const x=Number(slider.value),all=x===a.max&&x===v.stack[v.seat]+v.bet[v.seat];
          submit.textContent=(all?t('all'):label)+' '+n(x);
          slider.setAttribute('aria-valuetext',n(x));
        };
        slider.addEventListener('input',update);update();
        const max=button('minor',t('max'),()=>{slider.value=a.max;update()},'max');
        slot.replaceChildren(block('wager',cancel,slider,max,submit));slider.focus({preventScroll:true});
      },'raise');
      moves.append(raise);
    }
    slot.append(moves);
  }
  function draw(v){
    const me=v.seat,o=1-me;
    const who=i=>i===me?t('you'):t(screen==='solo'?'bird':'guest');
    const street=v.result&&v.result.why==='show'?'final':v.street==='turn'?'fourth':v.street;
    handLabel.textContent=ui.meta.textContent=t(screen==='solo'?'practice':'community')+' · '+t('hand')+' '+n(v.hand);
    function player(i){
      const name=el('b','person',who(i));
      const label=el('div','seat-info');
      const chips=el('strong','amount',n(v.stack[i]));chips.prepend(glyph('◉'));
      const chipInfo=el('span','sr',t('chips')+' ');chips.prepend(chipInfo);
      const head=block('seat-name',name);
      if(i===v.dealer)head.append(labelled(el('span','dealer','D'),t('dealer')));
      label.append(head,chips);
      const pair=block('pair',...(v.cards[i]||[null,null]).map(card));
      if(i===me)labelled(pair,t('help'));
      const participant=block('seat',label,pair);
      participant.dataset.who=i===me?'you':'other';
      const stake=el('span','stake');
      const action=v.last?.seat===i?v.last:null;
      if(v.result?.ranks)stake.textContent=t(v.result.ranks[i]);
      else if(v.result&&v.result.winner!==i)stake.textContent=t('folded');
      else if(v.bet[i])stake.textContent=t('bet')+' '+n(v.bet[i]);
      else if(action?.type==='check')stake.textContent=t('check');
      participant.append(stake);
      if(i===v.turn)participant.dataset.turn='1';
      if(i===v.result?.winner)participant.dataset.won='1';
      return participant;
    }
    const pot=el('b','pot',t('pot')+' '+n(v.pot));pot.prepend(glyph('◈'));
    const body=block('board',...Array.from({length:5},(_,index)=>card(v.board[index])));
    body.setAttribute('role','group');labelled(body,t('board'));
    const fold=v.result?.why==='fold';
    let text;
    if(v.result){
      const result=v.result.winner;
      text=t(result===null?'split':result===me?'win':'loss')+' · '+n(v.pot);
      if(!fold)text+=' · '+t(v.result.ranks[result??0]);
      else text+=' · '+who(1-result)+' '+t('folded');
      if(v.ended)text+=' · '+t('match');
    }else{
      const what=v.last;
      const action=what?t(what.type)+(what.amount?' '+n(what.amount):''):'';
      text=t(street)+' · '+(what?who(what.seat)+' '+action+' · ':'')+t(v.turn===me?'turn':'wait');
    }
    const prior=ui.controls.contains(document.activeElement);
    if(text!==ui.hint.textContent)ui.hint.textContent=text;
    if(JSON.stringify(v)!==lastGame){
      const felt=block('felt',mark(),block('pool',pot),body);
      ui.table.replaceChildren(felt,player(o),player(me));
      ui.table.dataset.step=street;
      lastGame=JSON.stringify(v);
    }
    nextControls(v);
    if(prior)ui.controls.querySelector('button[data-lt=call],button[data-lt=next]')?.focus({preventScroll:true});
  }
  titleFor();
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button||event.shiftKey||event.metaKey||event.ctrlKey||event.altKey)return;
    const a=event.target.closest?.('a[data-caw-table-launch]');
    if(a){event.preventDefault();open(a)}
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(confirmation)cancelLeave();else dismiss()});
  document.addEventListener('caw:language',()=>{if(dialog.open)dismiss();titleFor()});
  document.addEventListener('caw:forget',()=>dismiss(true));
  window.addEventListener('pagehide',()=>dismiss(true));
  document.addEventListener('visibilitychange',()=>{
    if(!dialog.open)return;
    if(screen==='solo'){if(document.hidden)clearTimeout(bot);else raven()}
    else if(document.hidden)dismiss(true);
  });
  window.addEventListener('hashchange',()=>{if(dialog.open)dismiss()});
  return {link};
}
