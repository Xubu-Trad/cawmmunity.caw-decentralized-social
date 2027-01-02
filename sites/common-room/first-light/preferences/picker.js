const prefs=choices(names.map(row=>row[0]),read,write);
const nativeName=code=>names.find(row=>row[0]===code)?.[1]||code;
function labelPair(node,from,to,guess){
  if(!from||same(from,to))return;
  const pair=el('span','lang-route');
  if(guess)pair.append(el('span','',captionFor('likely')+' '));
  const values=el('bdi');values.dir='ltr';
  values.append(el('bdi','',nativeName(from)),' → ',el('bdi','',nativeName(to)));
  pair.append(values);node.append(pair);
}
function translationPreferences(){
  const anchor=$('#language-sheet .r-limits');
  if(!canSeePublic||!anchor)return;
  const prefsBox=el('details','language-tools source-rules');
  const title=el('summary'),area=el('div','rule-picker');
  prefsBox.append(title,area);anchor.after(prefsBox);
  let saved=true;
  function render(){
    title.textContent=captionFor('rules');
    const to=ui.language;
    const from=optionList(to==='en'?'ja':'en');
    const a=el('label'),b=el('label');
    const mode=el('select');
    from.id='rule-source';mode.id='rule-mode';
    for(const opt of [...from.options])if(same(opt.value,to))opt.remove();
    const describe=el('small','rule-status');describe.setAttribute('role','status');
    const hint=el('small','rule-scope');
    function show(){
      const label=automatic?t('automatic'):captionFor('original');
      mode.replaceChildren(new Option(t('watch.default')+' · '+label,'default'),
        new Option(t('automatic'),'auto'),new Option(captionFor('original'),'original'));
      mode.value=prefs.get(from.value,to);
      hint.textContent=saved?t('localOnly'):captionFor('tab');
      describe.replaceChildren();labelPair(describe,from.value,to,false);
      describe.append(el('span','',mode.options[mode.selectedIndex].textContent));
    }
    a.append(field('span','globe.from'),from);b.append(el('span','',t('globe.to')+' · '+nativeName(to)),mode);
    area.replaceChildren(a,b,describe,hint);
    from.onchange=show;
    mode.onchange=()=>{
      if(ui.language!==to)return;
      saved=prefs.set(from.value,to,mode.value);
      cache.clear();show();refresh();
    };
    show();
  }
  document.addEventListener('caw:language',render);
  document.addEventListener('change',e=>{
    if(e.target.matches('.room-check input')){
      const prior=area.querySelector('#rule-source')?.value;render();
      const next=area.querySelector('#rule-source');
      if(prior){next.value=prior;next.onchange()}
    }
  });
  render();
}
translationPreferences();

// The short phrase book can give a source for a whole unambiguous phrase.
// Never treat the interface locale, saved fallback or profile as detection.
function exactHint(phrases){
  let answer='';
  for(const phrase of phrases){
    const row=short.get(normalize(edges(phrase).body));
    if(!row||row.index<0||row.langs.size!==1)return '';
    const code=[...row.langs][0];
    if(answer&&answer!==code)return '';
    answer=code;
  }
  return answer;
}
// If different blocks point to different languages, a single dominant
// guess could defeat a reader's "original" preference. Leave it manual.
function conflictingHints(phrases){
  if(phrases.length<2)return false;
  if(phrases.length>96)return true;
  let first='';
  for(const line of phrases){
    const code=localHint(line)||exactHint([line]);
    if(!code)continue;
    if(first&&first!==code)return true;
    first=code;
  }
  return false;
}
function sourceCode(code){
  if(typeof code!=='string'||code.length>35||!/^([a-z]{2,3})(-[a-z0-9]{2,8})*$/i.test(code))return '';
  if(base(code)==='zh'){
    if(/^zh-(Hant|HK|TW|MO)(-|$)/i.test(code))return 'zh-Hant';
    if(/^zh-(Hans|CN|SG)(-|$)/i.test(code))return 'zh-Hans';
    return '';
  }
  if(base(code)==='tl')return 'fil';
  return names.find(([key])=>same(key,code))?.[0]||'';
}
// The API must be installed already. One unresponsive detector may not
// prevent the rest of the visible posts from being read or changed manually.
async function preflight(phrases,signal){
  const lang=window.LanguageDetector;
  if(!supported(lang)||signal.aborted)return '';
  const stop=new AbortController(),opts={signal:stop.signal};
  let timer,detector;
  const abort=()=>stop.abort();
  signal.addEventListener('abort',abort,{once:true});
  const reading=async()=>{
    if(await lang.availability()!=='available'||stop.signal.aborted)return '';
    detector=await lang.create(opts);
    if(stop.signal.aborted){detector?.destroy();return ''}
    const [best]=await detector.detect(phrases.join('\n'),opts);
    if(!Number.isFinite(best?.confidence)||best.confidence<.8||best.confidence>1)return '';
    return sourceCode(best.detectedLanguage);
  };
  try{
    return await Promise.race([reading(),new Promise(resolve=>{
      timer=setTimeout(abort,3500);
      stop.signal.addEventListener('abort',()=>resolve(''),{once:true});
    })]);
  }catch{return ''}
  finally{
    clearTimeout(timer);signal.removeEventListener('abort',abort);stop.abort();
    try{detector?.destroy()}catch{}
  }
}
