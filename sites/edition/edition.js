// One paired catalog, one reading preference, no wallet or provider on these pages.
(()=>{
  'use strict';
  const page=document.documentElement;
  const find=s=>document.querySelector(s);
  const lang=window.cawLanguage;
  const view=find('#reading-mode');
  const shortcuts=find('#shortcuts');
  if(!shortcuts||!view||!lang)return;
  const docs=document.body.dataset.entrance==='codes';
  const tag=(what,cls,key)=>{
    const node=document.createElement(what);
    if(cls)node.className=cls;
    if(key)lang.bind(node,key.includes('.')?key:'edition.'+key);
    return node;
  };
  const label=(el,key)=>lang.bind(el,'edition.'+key);
  const button=(key,action)=>{
    const item=tag('button','sheet-button',key);
    item.type='button';item.addEventListener('click',action);
    return item;
  };
  function anchor(key,url){
    const node=tag('a','sheet-link',key);
    node.href=url;
    return node;
  }
  const reading=tag('select','shortcut-mode');
  reading.id='quick-mode';
  for(const mode of ['art','dark','light']){
    const item=tag('option','','home.'+mode);
    item.value=mode;reading.append(item);
  }
  const sync=()=>{reading.value=view.value;};
  function change(mode){
    view.value=mode;
    view.dispatchEvent(new Event('change',{bubbles:true}));
    sync();
  }
  reading.onchange=()=>change(reading.value);
  view.addEventListener('change',sync);sync();
  const quick=tag('label','','view');quick.htmlFor=reading.id;
  const mode=tag('div','quick-choice');
  mode.append(quick,reading);
  const plain=find('#plain-intro');
  if(plain)plain.onclick=()=>{
    find('#skip-intro').click();
    change('dark');
    reading.focus({preventScroll:true});
  };
  // Keep the support pages and the Journal out of a wallet's execution context.
  const guide=tag('dialog','guide-sheet');
  guide.setAttribute('aria-labelledby','short-title');
  const head=tag('div','sheet-head');
  const title=tag('h2');title.id='short-title';
  const close=button('close',()=>guide.close());
  const list=tag('ol','sheet-body');
  const bottom=tag('div','sheet-footer');
  head.append(title,close);
  guide.append(head,list,bottom);
  document.body.append(guide);
  let prior,position;
  guide.addEventListener('close',()=>{
    if(guide.open)return;
    if(prior?.isConnected && position?.route===location.href){
      prior.focus({preventScroll:true});
      window.scrollTo({left:position.x,top:position.y,behavior:'instant'});
    }
    prior=null;
  });
  const hide=()=>{if(guide.open)guide.close();};
  window.addEventListener('hashchange',hide);
  window.addEventListener('pagehide',hide);
  const subjects={intro:'first',name:'manifesto',route:'network',proof:'proof',ledger:'ledger'};
  const trigger=(kind,key=subjects[kind])=>{
    const t=button(key,()=>{
      if(guide.open)return;
      prior=t;position={route:location.href,x:scrollX,y:scrollY};
      label(title,subjects[kind]);list.replaceChildren();bottom.replaceChildren();
      for(let i=1;i<=5;i+=2){
        const row=tag('li');
        row.append(tag('h3','',kind+i),tag('p','',kind+(i+1)));
        list.append(row);
      }
      const next=kind==='ledger'?ledgerLink():
        kind==='intro'?anchor('feedback',find('header a[data-msg="nav.journal"]').href+'/general'):
        kind==='name'?anchor('terms','decisions.html#q01'):
        kind==='proof'?anchor('guide.source','technical.html#evidence'):
        anchor('try',docs?find('[data-msg="nav.fees"]').href:'#explore');
      next.addEventListener('click',hide);
      bottom.append(next);
      if(kind==='ledger')bottom.prepend(tag('p','','permission'));
      guide.showModal();
      close.focus({preventScroll:true});
      guide.scrollTop=0;
    });
    t.setAttribute('aria-haspopup','dialog');
    return t;
  };
  function ledgerLink(){
    const item=anchor('preview','ledger.html');
    item.dataset.cross='';
    return item;
  }
  const trail=tag('div','trail');
  trail.append(trigger(docs?'proof':'intro'),trigger('ledger'));
  shortcuts.append(trail,mode);
  shortcuts.hidden=false;
  for(const [selector,kind,key] of [
    ['#welcome>div','intro','open'],['#project>div','name','manifesto'],
    ['#explore>div','route','advice'],['#account-proof','ledger','ledger'],
    ['#verify','proof','proof'],['#quickstart>div','route','network'],['#sources>div','name','manifesto']]){
    const section=find(selector);
    if(!section)continue;
    const holder=tag('div','details-row');
    holder.append(trigger(kind,key));
    section.append(holder);
  }
  // Only immutable text nodes travel to the native foreground reader.
  // The original Journal handles the author, reply target and post body.
  const payments=find('.fees');
  if(payments){
    const compare=tag('details','fee-table');
    const grid=tag('div','compare');
    const caption=tag('p','comparison');
    const lines=tag('div','arithmetic');
    compare.append(tag('summary','','title'),grid,caption,tag('h3','','actions'),lines,tag('p','','trial'));
    payments.append(compare);
    const num=new Intl.NumberFormat('en-US');
    const value=n=>{
      const item=tag('b');
      item.translate=false;item.textContent=num.format(n);return item;
    };
    const formatted=(key,first,second)=>{
      const row=tag('div','fee-line');
      row.append(tag('strong','',key),value(first),value(second));
      return row;
    };
    function calculate(){
      const active=[...payments.querySelectorAll('input:checked')];
      const heading=()=>{
        const row=tag('div','fee-line legend');
        row.append(tag('span'),tag('span','','personal'),tag('span','','pool'));
        return row;
      };
      let first=0,second=0,delta=0;
      lines.replaceChildren(heading());
      for(const input of active){
        const [a,b]=payments.breakdown[input.name];
        first+=a;second+=b;
        if(['like','recaw'].includes(input.name))delta+=b;
        lines.append(formatted(input.parentNode.querySelector('[data-msg]').dataset.msg,a,b));
      }
      if(!active.length)lines.replaceChildren(tag('p','','none'));
      const total=first+second;
      if(['direct','pool','total'].some((id,i)=>find('#'+id).textContent!==num.format([first,second,total][i]))){
        compare.hidden=true;return;
      }
      grid.replaceChildren(heading(),formatted('appendix',first,second),formatted('main',first+delta,second-delta));
      label(caption,delta?'same':'sameNow');
      compare.hidden=false;
    }
    payments.addEventListener('change',calculate);
    window.addEventListener('pageshow',calculate);
    calculate();
  }
  // One bounded light layer on visible sections, no loop per post.
  const watch=new IntersectionObserver(entries=>{
    for(const row of entries)row.target.classList.toggle('near',row.isIntersecting);
  });
  for(const area of document.querySelectorAll('.welcome,.access-pair,.access-detail')){
    area.classList.add('lit');
    watch.observe(area);
  }
  document.addEventListener('visibilitychange',()=>page.toggleAttribute('data-edition-sleep',document.hidden));
})();
