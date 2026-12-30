// A portable translator for browsers without a usable native pair.
// Only public note prose is passed to a dedicated same-origin worker.
// Serialise work so a long feed cannot allocate a worker per card.
function pocketReader(bytes){
  const can=typeof Worker==='function'&&!!globalThis.crypto?.subtle&&typeof WebAssembly==='object';
  const activePairs=new Set();
  const supported=new Set(Object.keys(bytes).flatMap(k=>k.split('/')));
  let worker,route='',expire,last=0,serial=Promise.resolve(),cancel;
  const alias=x=>({fil:'tl','zh-CN':'zh-Hans','zh-TW':'zh-Hant',zh:'zh-Hans',no:'nb'}[x]||x);
  const key=(input,output)=>alias(input)+'/'+alias(output);
  function pair(a,b){
    const from=alias(a),to=alias(b);
    if(!can||!from||!to||from===to||!supported.has(from)||!supported.has(to))return null;
    const dirs=from==='en'||to==='en'?[from+'/'+to]:[from+'/en','en/'+to];
    if(!dirs.every(d=>bytes[d]>0))return null;
    const n=dirs.reduce((total,d)=>total+bytes[d],4960506);
    return {from,to,total:n,mb:Math.ceil(n/1000000),id:key(from,to)};
  }
  function sets(id,yes){
    const old=read('pairs.1');
    const pairs=new Set((old||'').split(',').filter(k=>/^[A-Za-z-]{2,8}\/[A-Za-z-]{2,8}$/.test(k)));
    if(yes)pairs.add(id);else pairs.delete(id);
    write('pairs.1',[...pairs].slice(-32).join(','));
  }
  function enabled(p){
    return !!p&&(activePairs.has(p.id)||(read('pairs.1')||'').split(',').includes(p.id));
  }
  function release(){
    clearTimeout(expire);
    worker?.terminate();
    worker=null;route='';activePairs.clear();
  }
  function end(){
    cancel?.();release();
  }
  const stop=()=>{end();cache.clear()};
  window.addEventListener('pagehide',stop);
  document.addEventListener('caw:language',stop);
  function translate(spec,input,allow,valid,onProgress){
    const go=()=>new Promise((resolve,reject)=>{
      if(!valid()||!spec||(!allow&&!enabled(spec)))return resolve(null);
      const {id:combo,from,to}=spec;
      clearTimeout(expire);
      if(worker&&route!==combo)release();
      if(!worker){
        worker=new Worker('/local-reader.js',{name:'CAW'});
        route=combo;
      }
      const w=worker,id=++last;
      let done=false;
      const finish=(values,error)=>{
        if(done)return;
        done=true;clearTimeout(timer);
        w.onmessage=w.onerror=w.onmessageerror=null;
        cancel=null;
        if(error){
          if(error==='absent')sets(combo,false);
          release();reject(Error(error));return;
        }
        expire=setTimeout(release,120000);
        resolve(valid()?values:null);
      };
      const timer=setTimeout(()=>finish(null,'timeout'),allow?240000:75000);
      cancel=()=>finish(null,'stopped');
      w.onerror=e=>{e.preventDefault();finish(null,'load')};
      w.onmessageerror=()=>finish(null,'load');
      w.onmessage=event=>{
        const msg=event.data;
        if(!msg||msg.id!==id)return;
        if(Number.isFinite(msg.progress)){
          if(valid())onProgress(Math.min(1,msg.progress/spec.total));
          return;
        }
        const lines=msg.results;
        if(!Array.isArray(lines)||lines.length!==input.length||!lines.every(clean)||
           lines.some(s=>/[\0\r\n]/.test(s))||lines.join('').length>4800)
          return finish(null,msg.failed==='absent'?'absent':'incomplete');
        activePairs.add(combo);
        if(msg.stored)sets(combo,true);
        finish(lines);
      };
      try{w.postMessage({id,from,to,input,allow:allow===true})}catch{finish(null,'worker')}
    });
    const task=serial.then(go,go);
    serial=task.then(()=>{},()=>{});
    return task;
  }
  function options(from,to,output=false){
    const get=optionList(from);
    const known=new Set(names.map(([code])=>alias(code)));
    if(!output)for(const el of [...get.options])if(alias(el.value)===alias(to))el.remove();
    let render;
    try{render=new Intl.DisplayNames([ui.language],{type:'language'})}catch{}
    for(const code of [...supported].sort()){
      if(!known.has(code)&&(output?bytes['en/'+code]:code!==alias(to)&&bytes[code+'/en'])){
        let title=code;
        try{title=render?.of(code)||code}catch{}
        get.add(new Option(title,code));
      }
    }
    if(!output)get.insertBefore(new Option(t('globe.from'),''),get.firstChild);
    get.value=from==='tl'?'fil':from||'';
    if(!get.value)get.selectedIndex=0;
    return get;
  }
  return {pair,enabled,translate,options};
}

function cardChoice(reason,detected,canDownload=false,failed=false){
  if(!active())return;
  // A matching interface language is still a valid source. Only change
  // the manual destination. Never auto-run a pair other than the requested one.
  const from=detected||manualFrom||localHint(original)||selectedDefault(target);
  const matching=!!from&&same(from,target);
  if(matching)failed=false;
  const promptOnly=reason==='manual';
  const native=supported(window.Translator);
  const controls=el('div','passage-controls');
  const action=(key,fn)=>{
    const b=field('button',key,'passage-action');
    b.type='button';b.onclick=fn;return b;
  };
  const more=el('details','r-translator');
  const pick=reader.options(from,'');
  pick.required=true;
  const side=el('label'),destination=el('label');
  const last=read('destination.'+page+'.v1');
  const choose=reader.options(target,'',true);
  function alternate(){
    const ok=value=>value&&!same(pick.value,value)&&Array.from(choose.options).some(o=>o.value===value);
    choose.value=[last,page,'en','ja'].find(ok)||target;
  }
  if(matching)alternate();
  side.append(field('span','globe.from'),pick);
  destination.append(field('span','globe.to'),choose);
  const lang=name=>names.find(a=>a[0]===name)?.[1]||name;
  const mode=el('div','pocket-mode'),info=el('small','pocket-label');
  const saveTarget=()=>write('destination.'+page+'.v1',choose.value);
  const nativePick=action('translateNow',()=>{
    if(!pick.value){pick.focus();pick.reportValidity();return}
    if(same(pick.value,choose.value)||!native){choose.focus();return}
    saveTarget();
    translate(source,pick.value,false,true,choose.value);
  });
  // This label includes the download size. Do not let a later catalog pass
  // replace it with the bare verb from a data-msg attribute.
  const pack=el('button','passage-action');pack.type='button';
  pack.dataset.localPair='';
  const caption=field('small','visit.storage','r-limits');
  const msg=el('small','r-reason');
  msg.setAttribute('role','status');
  async function use(spec,allow){
    if(!active()||!spec||data.box!==box)return;
    if(choose.value!==target)return translate(source,pick.value,false,true,choose.value,true);
    const bar=el('progress','passage-load');
    bar.max=1;bar.setAttribute('aria-label',t('preparing'));
    const waiting=field('small',allow?'preparing':'globe.busy');
    waiting.setAttribute('role','status');
    const current=()=>active()&&data.box===box&&box.isConnected&&bar.isConnected;
    box.replaceChildren(waiting,bar);
    try{
      const lines=await reader.translate(spec,phrases,allow,current,x=>{bar.value=x});
      if(!current())return;
      if(!lines||!lines.some((s,i)=>s!==phrases[i]))return choice(t('notReady'),spec.from,false,true);
      remember(JSON.stringify([target,spec.from,phrases]),lines);
      if(spec.from===localHint(original)||!localHint(original)&&spec.from===selectedDefault(target))remember(key,lines);
      publish(lines);
      if(allow&&automatic&&target===ui.language)for(const n of here()){
        if(n===source)continue;
        const row=known.get(n);
        if(!row?.prose||!row.box?.querySelector('[data-local-pair]')||row.box.querySelector('details[open]'))continue;
        const src=localHint(row.prose.phrases.join('\n'))||selectedDefault(target);
        if(reader.pair(src,target)?.id===spec.id)translate(n);
      }
    }catch{if(current())choice(t('notReady'),spec.from,false,true)}
  }
  function offer(){
    const a=pick.value,d=choose.value,spec=reader.pair(a,d),known=reader.enabled(spec);
    for(const option of choose.options)option.disabled=!!a&&same(a,option.value);
    pack.hidden=!spec;
    caption.hidden=!spec;
    nativePick.hidden=!!spec;
    dl.hidden=!(canDownload&&native&&a===from&&d===target);
    if(spec){
      info.textContent=lang(a)+' → '+lang(d);
      pack.textContent=(known&&!failed?t('translateNow'):t('visit.load'))+
        (known&&!failed?'':' · '+spec.mb+' MB');
      pack.onclick=()=>{saveTarget();use(spec,!known||failed)};
    }else info.textContent='';
    if(!a)msg.textContent=t('globe.from')+' ↑';
    else if(same(a,d))msg.textContent=t('globe.to')+' ↑';
    else if(!spec&&!native)msg.textContent=t('visit.none');
    else msg.textContent=failed?t('visit.retry'):'';
    msg.hidden=!msg.textContent;
  }
  const ready=reader.pair(pick.value,target);
  if(ready&&!failed&&!promptOnly&&(installed||reader.enabled(ready)))return void use(ready,installed&&!reader.enabled(ready));
  const dl=el('button','passage-action',t('download'));dl.type='button';
  if(canDownload&&from&&native){
    dl.onclick=()=>translate(source,from,true,true,target);
    dl.dataset.fetchPack='';
    dl.append(document.createTextNode(' · '+from+' → '+target));
    controls.append(dl);
    if(download&&reason===t('notReady'))controls.append(field('small','notReady','r-limits'));
  }
  mode.append(info,pack,caption,msg);
  const summary=field('summary','translateNow','passage-action');
  more.append(summary,side,destination,nativePick);
  function changed(){
    failed=false;
    if(pick.value&&same(pick.value,choose.value))alternate();
    offer();
    more.insertBefore(mode,nativePick);
  }
  pick.onchange=choose.onchange=changed;
  const select=action('visit.select',()=>{
    if(!active()||data.box!==box)return;
    const selection=window.getSelection();if(!selection)return;
    const range=document.createRange();range.selectNodeContents(source);
    selection.removeAllRanges();selection.addRange(range);
  });
  if(ready&&!canDownload&&!promptOnly){
    controls.append(mode);
    // Keep a quick download on the card, then put the action below the
    // controls when the reader opens the manual language picker.
    more.addEventListener('toggle',()=>{
      if(more.open)more.insertBefore(mode,nativePick);
      else if(pick.value===from&&choose.value===target)controls.insertBefore(mode,more);
    });
  }else more.insertBefore(mode,nativePick);
  more.append(select,field('small','visit.selection','r-limits'));
  controls.append(more);box.replaceChildren(controls);
  offer();
  if(promptOnly||failed||once&&!ready&&!canDownload)more.open=true;
}

export function readingTools(source,sizes){
  const match=(a,b)=>{
    if(source.split(a).length!==2)throw Error('Journal language integration · '+a.slice(0,50));
    source=source.replace(a,()=>b);
  };
  match('// No requests, cookies, telemetry, viewer identity or account storage.',
    '// Only fixed, verified language files may be downloaded, on request, by the separate reader.');
  // The conservative English detector missed ordinary prose containing
  // articles and prepositions but few social-media terms. Keep its margin,
  // script and ambiguity checks. Do not use the reader's locale as evidence.
  match("en:'the this that those", "en:'the for and but over between after before through under than were because without every other while asked being this that those");
  match('function translate(source,manualFrom,download=false,once=false){',
    'function translate(source,manualFrom,download=false,once=false,output,installed=false){');
  match('target=ui.language,prior=data.box;', 'page=ui.language,target=output||page,prior=data.box;');
  match('&&source.isConnected&&ui.language===target;', '&&source.isConnected&&ui.language===page;');
  match("    box.replaceChildren(field('small','globe.translated'),btn);",[
    "    const revise=field('button','globe.to','passage-action');revise.type='button';",
    "    revise.onclick=()=>{if(active()){plan.restore();choice('manual',manualFrom)}};",
    "    box.replaceChildren(field('small','globe.translated'),btn,revise);"
  ].join('\n'));
  match('    if(!values.some((x,k)=>x!==phrases[k]))return ignore();',
    "    if(!values.some((x,k)=>x!==phrases[k]))return choice(t('translateNow'),manualFrom,false,true);");
  match('const englishPhrase=phrasebook();',pocketReader.toString()+'\nconst reader=pocketReader('+JSON.stringify(sizes)+');\nconst englishPhrase=phrasebook();');
  const start=source.indexOf('function choice(reason,detected,canDownload=false){');
  const end=source.indexOf('  function ignore()',start);
  if(start<0||end<=start)throw Error('Journal translator');
  match(source.slice(start,end),cardChoice.toString().replace('function cardChoice(','function choice(')+'\n');
  match("  if(phrases.length>48)return choice(t('notReady'));","  if(phrases.length>96)return choice(t('notReady'),manualFrom,false,true);");
  match("  if(!supported(local)){choice(t('notReady'));return}",[
    '  const hint=manualFrom||localHint(original)||selectedDefault(target);',
    "  if(hint&&same(hint,target)&&!once)return choice(t('translateNow'),hint);",
    "  if(installed||!supported(local)||!download&&reader.enabled(reader.pair(hint,target))){choice(t('notReady'),hint);return}"
  ].join('\n'));
  match("      if(same(from,target))return ignore();","      if(same(from,target))return choice(t('translateNow'),from);");
  match("    const alarm=setTimeout(()=>{if(active()){timed=true;choice(t('notReady'),from,download);ctrl.abort()}},",
    "    const alarm=setTimeout(()=>{if(active()){timed=true;choice(t('notReady'),from,download)}},");
  match("    const alarm=setTimeout", "    const nativeStop=new AbortController();\n    const alarm=setTimeout");
  match("timed=true;choice(t('notReady'),from,download)","timed=true;nativeStop.abort();choice(t('notReady'),from,download)");
  match('    const options={signal};', "    signal.addEventListener('abort',()=>nativeStop.abort(),{once:true});\n    const options={signal:nativeStop.signal};");
  match("      const settings={...pair,signal};","      const settings={...pair,signal:nativeStop.signal};");
  match("    }catch(e){if(active())choice(t('notReady'),from,download||e?.name==='NotAllowedError')}","    }catch(e){if(!timed&&active())choice(t('notReady'),from,download||e?.name==='NotAllowedError')}");
  const begin=source.indexOf('    const options={signal:nativeStop.signal};');
  const finish=source.indexOf('    }catch(e){if(!timed',begin);
  match(source.slice(begin,finish),source.slice(begin,finish).replaceAll('if(!active())return;','if(!active()||timed)return;').replaceAll("==='available'&&active()","==='available'&&!timed&&active()").replace("if(active())box.replaceChildren","if(!timed&&active())box.replaceChildren"));
  return source.replaceAll("field('small','support','r-limits')","field('small','visit.reader','r-limits')");
}
