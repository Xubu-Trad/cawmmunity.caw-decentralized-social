// This runs after Agency's original offline selection and example arithmetic.
// Only UI labels change. Source quotes, register entries and original numbers
// are independent, verbatim evidence in the requested language of the source.
(()=>{
  const el=(scope,selector)=>scope.querySelector(selector);
  const make=tag=>document.createElement(tag);
  const by=(s)=>el(document,s);
  const head=by('header > div');
  const tools=make('div');
  tools.className='language';
  const locale=make('div');
  for(const [id,title] of [['en','English'],['ja','日本語']]){
    const button=make('button');
    button.type='button';
    button.dataset.language=id;
    button.lang=id;
    button.textContent=title;
    locale.append(button);
  }
  const back=make('a');
  back.href=destination;
  tools.append(locale,back);
  head.prepend(tools);
  // Use the visitor's stored UI preference. Carry it across navigation in a
  // fragment, even when a browser blocks storage for a standalone document.
  const preference=location.hash.match(/^#~(en|ja)\/(q(?:0[1-9]|1[0-4]))?$/);
  if(preference){
    history.replaceState(history.state,'',location.pathname+location.search+(preference[2]?'#'+preference[2]:''));
    selectTopic(false);
  }
  const lang=startLanguage(pairs);
  if(preference)lang.switchTo(preference[1],true);
  const bind=(node,key,args={})=>lang.bind(node,'decision.'+key,args);
  const text=(key,args)=>bind(make('span'),key,args);
  const lead=(node,key)=>node.firstChild.replaceWith(text(key));
  // Carry only the public preset. Never put a custom name or image in a URL.
  const picked=new URL(location.href).searchParams;
  const preset=picked.get('theme');
  const guideURL=new URL(destination,location.href);
  if(destination==='codes.html' && location.hostname==='cawmmunity.tech'){
    guideURL.hostname='cawmmunity.codes';
    guideURL.pathname='/';
  }
  if(['vale','dream','hunter','xubu','eileen','cipher','gilgamesh','enkidu','shiba','punk'].includes(preset)){
    if(preset!=='hunter'||picked.get('sigil')==='5'){
      guideURL.searchParams.set('theme',preset);
      if(preset==='hunter')guideURL.searchParams.set('sigil','5');
    }
  }
  const returnToGuide=()=>{
    guideURL.hash='~'+lang.language+'/sources';
    back.href=guideURL.href;
  };
  document.addEventListener('caw:language',returnToGuide);
  returnToGuide();
  bind(back,'back');
  bind(by('header h1'),'title');
  bind(by('header p'),'intro');
  by('header .tag').lastChild.replaceWith('CAW / ',text('review'));
  tools.prepend(text('language'));
  by('#index').dataset.access='decision.all';
  lead(by('#choose'),'jump');
  for(const quote of document.querySelectorAll('figure,pre,.note,code')){
    quote.setAttribute('translate','no');
    quote.lang='en';
  }
  for(const [i,item] of [...document.querySelectorAll('article')].entries()){
    const n=item.id.slice(1);
    const key=item.id+'-';
    const tag=el(item,'.tag');
    tag.replaceChildren(text('open'),tag.textContent.slice(4));
    el(item,'nav').dataset.access='decision.pages';
    const [prior,next]=item.querySelectorAll('nav > a');
    prior.replaceChildren('← ',text('prior'),' '+prior.hash.slice(-2));
    next.replaceChildren(text('next'),' '+next.hash.slice(-2)+' →');
    const index=by('#index a[href="#'+item.id+'"]');
    index.lastChild.replaceWith(text(key+'title'));
    bind(by('#choose option[value="'+item.id+'"]'),key+'title');
    bind(el(item,'h2'),key+'title');
    bind(el(item,':scope > p'),key+'trial');
    bind(el(item,'aside h3'),'request');
    bind(el(item,'aside p'),key+'prompt');
    const [passage,record]=item.querySelectorAll('details');
    bind(el(passage,'summary'),'original');
    const heading=el(record,'summary');
    heading.replaceChildren(text('entry'),' '+n);
    for(const node of record.children){
      if(node!==heading){
        node.lang='en';
        node.setAttribute('translate','no');
      }
    }
    const panel=el(item,'.compare');
    if(!panel)continue;
    const mint=panel.hasAttribute('data-mint');
    bind(el(panel,'h3'),mint?'mint':'readings');
    lead(el(panel,'label'),mint?'length':'example');
    for(const [j,option] of [...panel.querySelectorAll('option')].entries()){
      if(mint && j===7)bind(option,'over');
      else bind(option,(mint?'letter':i===4?'like':'recaw')+(j?'s':''),{n:mint?String(j+1):option.value});
    }
    bind(el(panel,'[data-static]'),mint?'eight':i===4?'oneLike':'oneRecaw');
    if(mint){
      const [a,b]=panel.querySelectorAll('dt');
      bind(a,'zero');
      bind(b,'dest');
      el(panel,'[data-amount]').nextSibling.replaceWith(' ',text('payer'));
      const amount=el(panel,'p:last-child strong');
      amount.parentNode.replaceChildren(text('supply'),' · ',amount,' ',text('credit'));
    }else{
      const columns=['reading','author','stakers','full','split'];
      panel.querySelectorAll('th').forEach((th,j)=>bind(th,columns[j]));
      el(panel,'caption').firstChild.replaceWith(text('total'),' · ');
      const amount=el(panel,'p strong');
      amount.parentNode.replaceChildren(text('share'),' · ',amount);
      bind(el(panel,'small'),'price');
    }
  }
  bind(by('footer h3'),'contribute');
  bind(by('footer > p'),'how');
  const [terms,font]=document.querySelectorAll('footer details');
  bind(el(terms,'summary'),'about');
  bind(el(font,'summary'),'font');
  const [note,files,...sources]=terms.querySelectorAll(':scope > p');
  bind(note,'caution');
  bind(files,'files');
  for(const source of sources)source.lang='en';
  lang.refresh(document.body);
})();
