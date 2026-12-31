// No form, cookies, device identifiers, telemetry, clipboard access or submit path.
'use strict';
(()=>{
  const {revision,questions,labels,referenceJa}=JSON.parse(document.getElementById('copy').textContent);
  const has=(o,k)=>Object.hasOwn(o,k);
  const root=document.querySelector('main'),language=document.getElementById('language');
  const url='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/'+revision+'/';
  const drafts=new Map();
  let lang='en',index=4,view='question',beforeList='question';
  function make(type,text,cls){
    const e=document.createElement(type);
    if(text)e.textContent=text;
    if(cls)e.className=cls;
    return e;
  }
  function button(label,action,cls=''){
    const b=make('button',label,cls);b.type='button';b.addEventListener('click',action);
    return b;
  }
  function link(href,label){
    const a=make('a',label);
    a.href=href;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.target='_blank';
    return a;
  }
  const state=q=>drafts.get(q.id)||{option:-1,reason:''};
  const active=d=>d.option>=0||!!d.reason.trim();
  function sources(q,t){
    const block=make('details'),refs=make('div',null,'refs');
    block.append(make('summary',t.read),refs);
    refs.append(make('p',t.original+' · '+t.sources,'muted'));
    for(const [type,n,quote] of q.sources){
      const path=type==='r2'?'r2-message.txt':'manifesto-pinned.md';
      const a=link(url+'sources/primary/'+path+'#L'+n,(type==='r2'?'R2':'Manifesto')+' · L'+n+' ↗');
      const b=make('blockquote',quote);b.lang='en';refs.append(a,b);
      if(lang==='ja'){
        const gloss=make('p',null,'gloss');gloss.lang='ja';
        gloss.append(make('strong',t.gloss),make('span',referenceJa[type][n]));
        refs.append(gloss);
      }
    }
    return block;
  }
  function position(q,t){
    const box=make('div',null,'topline');
    box.append(make('p',t.question+' '+q.id+' / 14','small'),button(t.home,()=>{
      beforeList=view;show('list');
    },'all'));
    return box;
  }
  function list(q,t){
    const top=make('div',null,'topline');
    top.append(make('span',t.status,'small'),button(t.back,()=>show(beforeList),'all'));
    root.append(top,make('h1',t.index),make('p',t.discussion,'intro'));
    const nav=make('nav');
    nav.setAttribute('aria-label',t.index);
    questions.forEach((row,i)=>{
      const item=button('',()=>{index=i;show('question')});
      if(q.id===row.id)item.setAttribute('aria-current','step');
      item.append(make('span',row.id,'number'),make('span',row[lang][0]));
      if(active(state(row)))item.append(make('small',t.drafted));
      nav.append(item);
    });
    root.append(nav);
  }
  function next(t){
    return button(t.next+' →',()=>{index=(index+1)%questions.length;show('question')},'text next');
  }
  function edit(q,d,t){
    const [title,example,...choices]=q[lang];
    root.append(position(q,t),make('h1',title),make('p',example,'intro'),sources(q,t));
    const opts=make('fieldset');
    opts.append(make('legend',t.choose,'small'));
    const actions=make('div',null,'actions');
    const review=button(t.review,()=>show('preview'),'primary');
    const reset=button(t.clear,()=>show('confirm'),'text clear');
    const change=()=>{
      drafts.set(q.id,d);
      review.disabled=!active(d);
      reset.hidden=d.option<0&&!d.reason;
    };
    [...choices,t.other].forEach((text,i)=>{
      const label=make('label',null,'choice'),radio=make('input');
      radio.type='radio';radio.name='reading';radio.value=String(i);
      radio.autocomplete='off';radio.checked=d.option===i;
      label.append(radio,make('span',text));
      radio.addEventListener('change',()=>{d.option=i;change()});
      opts.append(label);
    });
    root.append(opts);
    const hint=make('label',t.why+' · '+t.optional,'reason');
    const reason=make('textarea');
    reason.rows=2;reason.value=d.reason;reason.autocomplete='off';
    reason.spellcheck=false;reason.setAttribute('autocorrect','off');reason.setAttribute('autocapitalize','off');
    reason.placeholder=t.placeholder;reason.dir='auto';reason.id='reason';hint.htmlFor=reason.id;
    reason.addEventListener('input',()=>{d.reason=reason.value;change()});
    reason.setAttribute('aria-describedby','local-note');
    const notice=make('p',t.notice,'muted');notice.id='local-note';
    actions.append(review,next(t),reset);
    root.append(hint,reason,actions,notice);
    const more=make('details'),refs=make('div',null,'refs');
    more.append(make('summary',t.about),refs);
    refs.append(make('p',t.discussion),link(url+'docs/community-review/READINGS.md',t.about2+' ↗'));
    root.append(more);
    change();
  }
  function reviewDraft(q,d,t){
    const [title,,a,b]=q[lang],choice=[a,b,t.other][d.option];
    root.append(position(q,t),make('h1',t.ready),make('p',t.reviewNote,'intro'));
    const pre=make('textarea');
    pre.readOnly=true;pre.rows=7;pre.autocomplete='off';pre.dir='auto';pre.spellcheck=false;
    pre.setAttribute('aria-label',t.ready);
    pre.value=['CAW · '+q.id+' · '+title,choice,d.reason.trim()].filter(Boolean).join('\n\n');
    const status=make('p',t.before,'muted');
    status.setAttribute('role','status');
    const actions=make('div',null,'actions');
    actions.append(button(t.select,()=>{pre.focus();pre.select();status.textContent=t.selected},'primary'),
      button(t.back,()=>show('question'),'text back'),next(t));
    root.append(pre,status,actions,sources(q,t));
  }
  function show(mode,focus=true){
    view=mode;
    const t=labels[lang],q=questions[index],d=state(q);
    document.documentElement.lang=lang;language.value=lang;language.setAttribute('aria-label',t.lang);
    document.querySelector('#brand').textContent=t.brand;
    document.querySelector('#status').textContent=t.status;
    document.querySelector('#local').textContent=t.local+' · '+t.private;
    document.title='CAW · '+t.brand;
    root.replaceChildren();
    if(view==='list')list(q,t);
    else if(view==='preview'&&active(d))reviewDraft(q,d,t);
    else if(view==='confirm'){
      root.append(make('h1',t.confirmDiscard),make('p',q[lang][0],'intro'));
      const actions=make('div',null,'actions');
      actions.append(button(t.cancel,()=>show('question'),'primary'),button(t.confirm,()=>{
        drafts.delete(q.id);show('question');
      },'text clear'));
      root.append(actions);
    }else{view='question';edit(q,d,t)}
    const heading=root.querySelector('h1');
    heading.tabIndex=-1;
    if(focus){heading.focus({preventScroll:true});window.scrollTo(0,0)}
  }
  function start(){
    const [code,id]=location.hash.slice(1).split('-');
    lang=has(labels,code)?code:'en';
    const found=questions.findIndex(q=>q.id===id);
    index=found<0?4:found;beforeList='question';show('question',false);
  }
  language.addEventListener('change',()=>{
    if(!has(labels,language.value))return;
    const open=[...root.querySelectorAll('details')].map(e=>e.open);
    lang=language.value;show(view,false);
    root.querySelectorAll('details').forEach((e,i)=>{e.open=!!open[i]});
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing&&view!=='question'){
      e.preventDefault();show(view==='list'?beforeList:'question');
    }
  });
  window.addEventListener('pagehide',()=>{drafts.clear();root.replaceChildren()});
  window.addEventListener('pageshow',e=>{if(e.persisted)start()});
  start();
})();
