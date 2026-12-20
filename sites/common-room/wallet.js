// The practice surface never reads a profile, browser account or wallet provider.
// Only explicit local import/export carries its invented action log between tabs.
(()=>{
'use strict';
const M=window.CAWPractice, ui=window.cawLanguage, units=window.cawAmounts;
if(!M || !ui || !units || !document.querySelector('a[href="#wallet"]'))return;
const t=k=>ui.message(k.includes('.')?k:'r.'+k);
const titles={publish:'fees.post',like:'feed.like',recaw:'fees.recaw',follow:'feed.follow'};
const label=kind=>t(titles[kind]||kind);
const amount=n=>units.displayAmount(n,ui.language)+' tCAW';
const el=(tag,css='',str='')=>{
  const x=document.createElement(tag);if(css)x.className=css;
  if(str!=='')x.textContent=str;
  return x;
};
function button(str,fn,id,css=''){
  const b=el('button',css,str);b.type='button';b.dataset.do=id;b.addEventListener('click',fn);return b;
}
function row(k,v){
  const x=el('div','coin-row');
  x.append(el('span','',k),el('bdi','',v));return x;
}
function choice(label,values,value,change,id){
  const l=el('label','coin-select'),s=el('select');s.id=id;
  for(const v of values)s.add(new Option(v,v));
  s.value=value;s.onchange=()=>change(s.value);l.append(el('span','',label),s);return l;
}
const panel=el('dialog','room-sheet');panel.id='trial';panel.setAttribute('aria-labelledby','trial-title');
const cap=el('header','coin-cap'),head=el('h2',''),safety=el('p','coin-safe');
head.id='trial-title';head.tabIndex=-1;safety.id='trial-note';
panel.setAttribute('aria-describedby','trial-note');
const box=el('div','coin-body'),close=button('×',()=>panel.close(),'close','r-close');
const alert=el('div','coin-alert');alert.setAttribute('role','status');alert.tabIndex=-1;
cap.append(head,close,safety);panel.append(cap,alert,box);document.body.append(panel);
let actor='A',actions=M.start(),state=M.replay(actions),selected='',returnHash='',trigger=null;
let serial=0;
const drafts=new Map();
const find=name=>state.accounts.find(a=>a.name===name);
const focus=x=>{x.focus({preventScroll:true});panel.scrollTop=0};
const to=(...nodes)=>{box.replaceChildren(...nodes);alert.textContent='';serial++;panel.scrollTop=0};
const status=(s)=>{alert.textContent=s;focus(alert)};
const buttonBar=(...children)=>{const strip=el('div','coin-actions');strip.append(...children);return strip};
const cancel=()=>button(t('cancel'),()=>home(t('cancelled')),'cancel');
const who=x=>t('wallet')+' '+x;
const message=err=>({
  insufficient:t('insufficient'),duplicate:t('duplicate'),owner:t('globe.whoText'),
  stake:t('fees.stakers')+' · 0',text:'1–420',amount:t('globe.invalid'),
  name:t('name')+' · a–z / 0–9 · 1–64',limit:t('history')+' · '+M.cap+' / '+M.cap
}[err.message]||t('globe.invalid'));
function showReceipt(item){
  const s=el('section','coin-receipt');
  const h=el('h4','',label(item.kind)+' · @'+item.name);
  h.append(el('bdi','coin-pos','#'+item.pos));s.append(h);
  s.append(row(t('globe.walletOwn'),who(item.actor)));
  if(item.amount)s.append(row(t('amount'),amount(item.amount)));
  if(item.kind==='transfer')s.append(row(t('transferTo'),who(item.owner)));
  if(item.recipient)s.append(row(t('fees.creators'),'@'+item.recipient));
  s.append(row(t('cost'),amount(item.total)));
  if(item.pool)s.append(row(t('fees.creators'),amount(item.direct)),row(t('fees.stakers'),amount(item.pool)));
  s.append(row(who(item.actor),amount(item.wallet)),row(t('globe.creditLine'),amount(item.credit)));
  return s;
}
function balances(account){
  const group=el('div','coin-facts');
  group.append(row(t('currentOwner'),who(account.owner)),row(t('available'),amount(account.credit)),
    row(t('staked'),amount(account.stake)),row(t('globe.earningsDirect'),amount(account.direct)),
    row(t('globe.earningsStake'),amount(account.rewards)));
  return group;
}
function home(result=''){
  const own=state.accounts.filter(a=>a.owner===actor);
  const acc=own.find(a=>a.name===selected) || own[0];
  selected=acc?.name||'';
  head.textContent=t('sim');safety.textContent=t('fake');close.setAttribute('aria-label',t('globe.close'));
  const grid=el('div','coin-grid'),left=el('div','coin-stack'),right=el('div','coin-stack');
  const vault=el('section','coin-hero');
  const pick=el('div','coin-pick');
  pick.setAttribute('role','group');pick.setAttribute('aria-label',t('switch'));
  for(const id of M.wallets){
    const b=button(id,()=>{actor=id;selected='';home();focus(panel.querySelector('[data-do="actor-'+id+'"]'))},'actor-'+id);
    b.setAttribute('aria-pressed',String(actor===id));b.setAttribute('aria-label',t('switch')+' · '+who(id));
    pick.append(b);
  }
  vault.append(el('span','coin-kicker',t('switch')),pick,el('h3','',t('globe.walletOwn')+' '+actor),
    el('bdi','coin-amount',amount(state.balances[actor])),
    button('+ '+t('register'),()=>form('register'),'register',acc?'':'coin-primary'));
  if(!acc)vault.append(el('p','coin-help',t('begin')));
  left.append(vault);
  if(acc){
    const namebox=el('section','coin-account');
    namebox.append(choice(t('globe.nameOwn'),own.map(a=>a.name),selected,name=>{
      selected=name;home();focus(panel.querySelector('#coin-name'));
    },'coin-name'),balances(acc));
    const controls=buttonBar();
    for(const kind of ['deposit','withdraw','stake','unstake','transfer']){
      controls.append(button(label(kind),()=>form(kind),kind,kind==='deposit'?'coin-primary':''));
    }
    namebox.append(controls);left.append(namebox);
  }
  left.append(el('p','coin-help',t('globe.explains')));
  const stage=el('section','coin-social');
  stage.append(el('h3','',t('fees.actions')));
  const costs=el('div','coin-rates');
  for(const k of ['publish','like','recaw','follow'])costs.append(row(label(k),amount(M.cost(k).total)));
  stage.append(costs);
  if(acc)stage.append(button('+ '+label('publish')+' · @'+selected,()=>form('publish'),'publish','coin-primary'));
  right.append(stage);
  const stream=el('section','coin-stream');
  stream.append(el('h3','',t('feed.posts')+' · '+t('practice')));
  const visited=new Set();
  for(const p of state.posts.slice().reverse()){
    const a=find(p.name);
    const node=el('article','coin-note');
    node.append(el('h4','','@'+p.name+'   ·   #'+p.id),el('bdi','coin-text',p.body),
      row(t('creator'),who(p.writer)),row(t('currentOwner'),who(a.owner)));
    if(acc&&a.owner!==actor){
      const bar=buttonBar();
      for(const kind of ['like','recaw','follow']){
        const target=kind==='follow'?p.name:p.id;
        if(kind==='follow'&&visited.has(target))continue;
        const used=actions.some(r=>r[0]===kind&&r[2]===selected&&r[4][0]===target);
        const b=button((used?'✓ ':'')+label(kind),()=>preview([kind,actor,selected,acc.epoch,[target,a.epoch]]),kind);
        b.disabled=used;bar.append(b);
      }
      visited.add(p.name);node.append(bar);
    }
    stream.append(node);
  }
  right.append(stream);grid.append(left,right);
  const note=el('p','coin-advice',t('keep'));
  const trail=el('details','coin-log');
  trail.append(el('summary','',t('history')+' · '+state.journal.length));
  trail.ontoggle=()=>{
    if(trail.open&&trail.children.length===1){
      for(const item of state.journal.slice().reverse())trail.append(showReceipt(item));
    }
  };
  const about=el('details','coin-about');about.append(el('summary','',t('learn')));
  for(const key of ['fees.example','fees.rule','fees.owner','globe.explains','globe.reason'])
    about.append(el('p','coin-help',t(key)));
  const actionsBar=buttonBar(button(t('export'),save,'export'),button(t('import'),restore,'restore'),
    button(t('reset'),()=>replace(M.start(),t('reset')),'reset'));
  to(note,grid,trail,actionsBar,about);
  if(result)status(result);else focus(head);
}
function draftKey(k){return [actor,selected,k,find(selected)?.epoch].join('/')}
function form(kind){
  const f=el('form','coin-form'),a=find(selected);
  const key=draftKey(kind),isName=kind==='register',isPost=kind==='publish',isTransfer=kind==='transfer';
  const value=el(isPost?'textarea':isTransfer?'select':'input');
  value.id='coin-value';value.required=true;
  f.autocomplete='off';
  f.append(el('h3','',label(kind)+' · '+(isName?who(actor):'@'+selected)));
  if(!isName)f.append(balances(a));
  const l=el('label','coin-field');
  const hint=el('p','coin-help'),estimate=el('div','coin-estimate');
  if(isTransfer){
    for(const w of M.wallets)if(actor!==w)value.add(new Option(who(w),w));
    hint.textContent=t('globe.whatText')+' '+t('globe.keepText');
  }else if(isPost){value.maxLength=840;value.rows=5}
  else if(isName){
    value.maxLength=64;value.pattern='[a-z0-9]{1,64}';value.autocapitalize='off';value.spellcheck=false;
    value.placeholder='a–z / 0–9 · 1–64';
    hint.textContent=t('fees.owner');
  }else{
    value.inputMode='decimal';value.maxLength=100;
    value.placeholder=units.displayAmount(M.unit*80000n,ui.language,false);
    hint.textContent=t('globe.hint');
  }
  if(drafts.has(key))value.value=drafts.get(key);
  l.append(el('span','',isTransfer?t('transferTo'):isPost?t('practice'):isName?t('name'):t('amount')+' · tCAW'),value);
  const update=()=>{
    drafts.set(key,value.value);estimate.replaceChildren();
    if(isPost)estimate.append(row(t('practice'),[...value.value].length+' / 420'));
    try{estimate.append(row(t('cost'),amount(M.cost(kind,value.value).total)))}catch{}
  };
  value.oninput=update;update();
  const submit=el('button','coin-primary',t('preview'));submit.type='submit';submit.dataset.do='preview';
  f.onsubmit=event=>{
    event.preventDefault();
    const raw=value.value;
    try{
      const input=isName?null:isTransfer||isPost?raw:String(units.parseAmount(raw,ui.language));
      preview([kind,actor,isName?raw:selected,isName?0:a.epoch,input],key);
    }catch(e){status(message(e))}
  };
  f.append(l,hint,estimate,buttonBar(submit,cancel()));to(f);focus(value);
}
function preview(rowData,key){
  try{
    const next=actions.concat([rowData]);M.encode(next);
    const preview=M.replay(next),item=preview.journal.at(-1);
    const s=el('section','coin-form');
    s.append(el('h3','',t('preview')));
    if(item.kind==='publish')s.append(el('bdi','coin-text',rowData[4]));
    if(item.kind==='like'||item.kind==='recaw'){
      const target=state.posts[rowData[4][0]-1];
      s.append(el('bdi','coin-text','#'+target.id+' · '+target.body));
    }
    s.append(showReceipt(item));
    if(item.kind==='transfer'){
      s.append(el('h4','',t('globe.what')),balances(find(item.name)),el('p','coin-help',t('globe.whatText')));
    }
    if(item.pool)s.append(el('p','coin-help',t('fees.rule')));
    if(item.kind==='register')s.append(el('p','coin-help',t('fees.owner')));
    const ok=button(t('confirm'),()=>{
      if(!ok.isConnected||!panel.open)return;
      actions=next;state=preview;
      if(key)drafts.delete(key);
      selected=item.name;
      home('✓ '+t('success')+' · #'+item.pos+' · '+label(item.kind)+' · @'+item.name+
        (item.kind==='transfer'?' → '+who(item.owner):' · '+amount(item.amount||item.total)));
    },'confirm','coin-primary');
    const bar=buttonBar(ok);
    if(key)bar.append(button(t('back'),()=>form(item.kind),'back'));
    bar.append(cancel());s.append(bar);to(s);focus(head);
  }catch(e){status(message(e))}
}
function save(){
  const url=URL.createObjectURL(new Blob([M.encode(actions)],{type:'application/json'}));
  const link=el('a');link.download='caw-practice.json';link.href=url;
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function replace(next,title){
  const candidate=M.replay(next);
  const s=el('section','coin-form');
  s.append(el('h3','',title),el('p','coin-help',t('replace')),row(t('history'),next.length+''),
    row(t('globe.nameOwn'),candidate.accounts.map(a=>'@'+a.name).join(' · ')||'—'));
  s.append(buttonBar(button(t('export'),save,'export'),button(t('confirm'),()=>{
    actor='A';selected='';actions=next;state=candidate;drafts.clear();home('✓ '+title+' · '+t('success'));
  },'confirm','coin-primary'),cancel()));
  to(s);focus(head);
}
function restore(){
  const l=el('label','coin-field');
  const f=el('input');f.id='coin-file';f.type='file';f.accept='.json,application/json';
  l.append(t('import')+' · JSON',f);
  to(l,el('p','coin-help',t('replace')),buttonBar(cancel()));focus(f);
  f.onchange=async()=>{
    const file=f.files[0];if(!file)return;const token=++serial;
    try{
      if(file.size>M.maxBytes||!file.name.toLowerCase().endsWith('.json'))throw Error();
      const bytes=await file.arrayBuffer();
      const valid=M.decode(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes));
      if(serial===token&&panel.open)replace(valid,t('import'));
    }catch{if(serial===token&&panel.open){f.value='';status(t('bad'))}}
  };
}
function route(){
  if(location.hash!=='#wallet'){
    if(panel.open)panel.close();return;
  }
  if(panel.open||document.querySelector('dialog[open]'))return;
  panel.showModal();home();
}
document.addEventListener('click',e=>{
  const link=e.target.closest?.('a[href="#wallet"]');
  if(!link||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.defaultPrevented)return;
  trigger=link.closest('details')?.querySelector('summary')||link;returnHash=location.hash;
  if(location.hash==='#wallet')route();
});
panel.addEventListener('close',()=>{
  serial++;
  box.replaceChildren();
  if(location.hash==='#wallet'){
    const url=new URL(location.href);url.hash=returnHash==='#wallet'?'':returnHash;
    history.replaceState(history.state,'',url);
    (trigger||document.querySelector('.brand'))?.focus({preventScroll:true});
  }
  trigger=null;returnHash='';
});
window.addEventListener('hashchange',route);
document.addEventListener('caw:language',()=>{if(panel.open)home()});
document.addEventListener('close',e=>{if(e.target!==panel)queueMicrotask(route)},true);
document.addEventListener('caw:entered',()=>queueMicrotask(route));
window.addEventListener('pageshow',route);
route();
})();
