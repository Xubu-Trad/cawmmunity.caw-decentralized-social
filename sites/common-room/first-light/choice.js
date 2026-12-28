  // Keep the English source and at most one extra catalog. The file, length
  // and integrity pin come from this build. Never send a page, name or cookie.
  let turn=0, pending, hint, hideHint;
  function feedback(key,lang) {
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
    if (target) (target.querySelector('#preferred,.language-heading')||target.lastElementChild).after(n);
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
        // These short, new notices ship in the index. Preserve all older
        // catalog filenames, integrity pins and positions for tabs still open.
        const keys=Object.keys(catalogs.en).filter(k=>k!=='door.confirm'&&k!=='door.earlier');
        if (!Array.isArray(pack) || pack.length!==2 || pack[0]!==id || !Array.isArray(pack[1]) ||
            pack[1].length!==keys.length || pack[1].some(v=>typeof v!=='string'||!v.trim())) throw Error('Wrong catalog');
        const dict=Object.fromEntries(keys.map((k,i)=>[k,pack[1][i]]));
        dict['door.news']=catalogIndex[id].news;
        [dict['door.confirm'],dict['door.earlier']]=catalogIndex[id].hints;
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
