  // Keep the English source and at most one extra catalog. The file, length
  // and integrity pin come from this build. Never send a page, name or cookie.
  let turn=0, pending, hint, hideHint;
  // A catalog can arrive between contact and release. Leave the native
  // button where the reader pressed it. Never synthesize a click or capture
  // a pointer released outside the control.
  let press;
  function watchConfirmation(dialog) {
    const button=dialog.querySelector('.coin-primary');
    const host=dialog.ownerDocument.defaultView;
    const events=new AbortController();
    const options={capture:true,signal:events.signal};
    let id,done,timer;
    const watch={stop(){events.abort();release()}};
    function release(){
      clearTimeout(timer);
      id=undefined;
      watch.wait=null;
      done?.();
      done=null;
    }
    function begin(key){
      release();
      id=key;
      watch.wait=new Promise(resolve=>{done=resolve});
      // A release outside the window can be lost.
      timer=setTimeout(release,8000);
    }
    function end(key){
      if (id!==key) return;
      clearTimeout(timer);
      // Let a native click (including a delayed touch click) confirm first.
      // A cancelled or dragged press only resumes the uncommitted preview.
      timer=setTimeout(release,360);
    }
    button.addEventListener('pointerdown',e=>{
      if(e.isPrimary && e.button===0) begin(e.pointerId);
    },options);
    host.addEventListener('pointerup',e=>end(e.pointerId),options);
    host.addEventListener('pointercancel',e=>{if(e.pointerId===id)release()},options);
    // Some input paths deliver only mouse or touch events. A compatibility
    // event following a real pointer must not start a second wait.
    button.addEventListener('mousedown',e=>{
      if(e.button===0 && id===undefined) begin('mouse');
    },options);
    host.addEventListener('mouseup',e=>{if(e.button===0)end('mouse')},options);
    const passive={...options,passive:true};
    button.addEventListener('touchstart',e=>{
      if(id===undefined && e.touches.length===1) begin('touch');
    },passive);
    host.addEventListener('touchend',e=>{if(!e.touches.length)end('touch')},passive);
    host.addEventListener('touchcancel',()=>{if(id==='touch')release()},passive);
    host.addEventListener('blur',release,{signal:events.signal});
    return watch;
  }
  function feedback(key,lang) {
    press?.stop();
    press=null;
    clearTimeout(hideHint);
    hint?.remove();
    if (!key) return;
    const target=document.querySelector('#first-language[open],#language-sheet[open]');
    const n=hint=document.createElement('p');
    n.className='door-hint';
    n.setAttribute('role',key==='door.failed'?'alert':'status');
    const id=document.createElement('bdi');
    id.lang=lang;
    id.textContent=languageNames.find(row=>row[0]===lang)[1];
    n.append(id,' · ',message(key));
    if (target?.id==='first-language' && key==='door.loading') {
      target.querySelector('.lang-crest').after(n);
      press=watchConfirmation(target);
    } else if (target) (target.querySelector('#preferred,.language-heading')||target.lastElementChild).after(n);
    else document.body.append(n);
    if (key==='door.failed') hideHint=setTimeout(()=>n.remove(),8500);
  }
  function cancelChoice() {
    turn++;
    pending?.controller.abort();
    pending=null;
    feedback();
  }
  function getLanguage(id) {
    if (pending?.id===id) return pending.result;
    pending?.controller.abort();
    const controller=new AbortController();
    const {file,integrity,size}=catalogIndex[id];
    const timer=setTimeout(()=>controller.abort(),10000);
    const result=(async()=>{
      try {
        const response=await fetch('./'+file,{mode:'same-origin',redirect:'error',credentials:'omit',
          referrerPolicy:'no-referrer',integrity,signal:controller.signal});
        if (!response.ok || response.headers.get('content-type')?.split(';')[0]!=='application/json')
          throw Error('No catalog');
        const bytes=await response.arrayBuffer();
        if (bytes.byteLength!==size) throw Error('Incomplete catalog');
        // Check again before parsing, including on clients that ignore fetch integrity.
        const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        if (controller.signal.aborted || 'sha256-'+btoa(String.fromCharCode(...digest))!==integrity)
          throw Error('Unexpected catalog');
        const pack=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
        // The third field only arrives in the verified language a visitor chose.
        const keys=Object.keys(catalogs.en).filter(k=>k!=='door.confirm'&&k!=='door.earlier'&&k!=='folio.reshared'&&k!=='folio.saved'&&!k.startsWith('visit.')&&!k.startsWith('gate.review'));
        if (!Array.isArray(pack) || pack.length!==3 || pack[0]!==id || !Array.isArray(pack[1]) ||
            pack[1].length!==keys.length || pack[1].some(v=>typeof v!=='string'||!v.trim())) throw Error('Wrong catalog');
        const words=pack[2],validWord=v=>typeof v==='string'&&v.trim()!=='';
        if(!Array.isArray(words)||words.length!==6||!words.slice(0,4).every(validWord)||
          !Array.isArray(words[4])||words[4].length!==2||!words[4].every(validWord)||
          !words[5]||typeof words[5]!=='object'||Array.isArray(words[5]))throw Error('Wrong wording');
        const dict=Object.fromEntries(keys.map((k,i)=>[k,pack[1][i]]));
        [dict['door.news'],dict['folio.reshared'],dict['folio.saved'],dict['door.picker']]=words;
        if(id==='ja')dict['seal.plain']='簡易表示';
        [dict['door.confirm'],dict['door.earlier']]=words[4];
        const allowed=Object.keys(catalogs.en).filter(k=>k.startsWith('visit.')||k==='gate.recovery27'||k==='gate.exercise27');
        if(Object.keys(words[5]).length!==allowed.length)throw Error('Incomplete wording');
        for(const k of allowed){
          if(!Object.hasOwn(words[5],k)||!validWord(words[5][k]))throw Error('Missing wording');
          dict[k]=words[5][k];
        }
        return Object.freeze(dict);
      } finally {
        clearTimeout(timer);
      }
    })();
    pending={id,result,controller};
    return result;
  }
  async function switchTo(next,remember=false) {
    if (typeof next!=='string' || !Object.hasOwn(catalogIndex,next)) return false;
    const mine=++turn;
    if (!Object.hasOwn(catalogs,next)) {
      feedback('door.loading',next);
      try {
        const data=await getLanguage(next);
        if (mine!==turn) return false;
        // Apply translated text together, outside an in-progress layout delivery.
        // An earlier download can also be superseded while waiting for that frame.
        if (!document.hidden) {
          await new Promise(done=>requestAnimationFrame(done));
          if (mine!==turn) return false;
        }
        while (press?.wait && mine===turn) await press.wait;
        if (mine!==turn) return false;
        catalogs[next]=data;
      } catch {
        if (mine===turn) feedback('door.failed',next);
        return false;
      } finally {
        // A first-visit preview and its confirmation can share the verified
        // bytes even between decoding and paint. Only the last caller owns
        // this slot. A cancelled or superseded choice cannot clear a newer one.
        if (mine===turn) pending=null;
      }
    } else {
      pending?.controller.abort();
      pending=null;
    }
    feedback();
    const previous=language;
    applyLanguage(next,remember);
    if(previous!=='en' && previous!==language)delete catalogs[previous];
    return true;
  }
