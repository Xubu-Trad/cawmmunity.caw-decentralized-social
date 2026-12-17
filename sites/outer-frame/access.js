  // Dispatch is the sole identity authority. A browser selection is never
  // a credential. Keep the active view only in this document's closure.
  const intentKey='caw.journal.return.2', endKey='caw.journal.forget.1';
  const html=document.documentElement;
  let scope='public', generation=0, checkId=0, paused=false;
  let pending=new AbortController(), localEnd='', channel;
  let confirmation, redrawing=false;
  const maxReturnAge=5*60*1000;
  const cache = (key, value, store='sessionStorage') => {
    try {
      const area=window[store];
      if (value===undefined) return area.getItem(key);
      if (value===null) area.removeItem(key);
      else area.setItem(key,value);
      return true;
    } catch { return null; }
  };
  const lastEnd = () => cache(endKey,undefined,'localStorage') || '';
  function writeChoice(view) {
    scope=view;
    localEnd=lastEnd();
    if (view==='public') cache(intentKey,null);
  }

  // Only a one-use, non-identifying navigation marker crosses the top-level
  // host redirect. Neither a restored choice nor a copied return link can
  // enable a personal read. Remove the marker before loading any account.
  function arrival() {
    cache('caw.journal.choice.1',null);
    const url=new URL(location.href);
    const ids=url.searchParams.getAll('journal-entry');
    if (ids.length) {
      url.searchParams.delete('journal-entry');
      history.replaceState(history.state,'',url.pathname+url.search+url.hash);
    }
    const raw=cache(intentKey);
    if (!cache(intentKey,null) || !raw || ids.length!==1) return null;
    let choice;
    try { choice=JSON.parse(raw); } catch { return null; }
    if (!choice || !/^[a-f0-9-]{36}$/.test(ids[0]) || choice.marker!==ids[0] ||
        !Number.isSafeInteger(choice.at) || Date.now()<choice.at ||
        Date.now()-choice.at>=maxReturnAge || choice.end!==lastEnd() ||
        performance.getEntriesByType('navigation')[0]?.type==='back_forward') return null;
    return choice;
  }
  localEnd=lastEnd();
  const next=arrival();
  function dismiss() {
    if (!confirmation) return;
    const dialog=confirmation;
    confirmation=null;
    if(dialog.open) dialog.close();
    dialog.remove();
  }
  function askHere() {
    if (!next || next.end!==lastEnd() || Date.now()-next.at>=maxReturnAge ||
        !document.querySelector('.commons') || window.top!==window.self) return;
    const dialog=document.createElement('dialog');
    confirmation=dialog;
    dialog.dataset.localChoice='';
    dialog.setAttribute('aria-labelledby','this-tab-title');
    dialog.setAttribute('aria-describedby','this-tab-copy');
    const title=bind(document.createElement('h2'),'tab.title');
    title.id='this-tab-title';
    const copy=bind(document.createElement('p'),'tab.notice');
    copy.id='this-tab-copy';
    const actions=document.createElement('div');
    const cancel=bind(document.createElement('button'),'tab.guest');
    cancel.type='button';
    cancel.autofocus=true;
    cancel.onclick=dismiss;
    const yes=bind(document.createElement('button'),'tab.continue');
    yes.type='button';
    yes.dataset.localContinue='';
    yes.onclick=e=>{
      if (!e.isTrusted || !dialog.open || document.hidden || scope!=='public' ||
          Date.now()<next.at || Date.now()-next.at>=maxReturnAge || next.end!==lastEnd()) {
        dismiss();
        return;
      }
      dismiss();
      // Cancel any slow public read before requesting an authenticated one.
      leave({redraw:false});
      writeChoice('enter');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    actions.append(cancel,yes);
    dialog.append(title,copy,actions);
    document.body.append(dialog);
    dialog.showModal();
    setTimeout(()=>{ if (confirmation===dialog) dismiss(); },
        Math.max(1,next.at+maxReturnAge-Date.now()));
  }
  if (next) {
    if (document.readyState==='complete') requestAnimationFrame(askHere);
    else window.addEventListener('load',askHere,{once:true});
    window.addEventListener('hashchange',dismiss);
  }
  let prompt;
  function mask(on) {
    if (prompt?.open) prompt.close();
    prompt?.remove();
    paused=on;
    html.toggleAttribute('data-caw-check',on);
    for (const el of document.querySelectorAll('.commons')) el.inert=on;
  }
  function leave({announce=false,redraw=true}={}) {
    dismiss();
    generation++;
    checkId++;
    pending.abort();
    pending=new AbortController();
    if (announce) {
      const change=crypto.randomUUID();
      cache(endKey,change,'localStorage');
      channel?.postMessage(change);
    }
    writeChoice('public');
    readHere.clear();
    document.dispatchEvent(new Event('caw:forget'));
    drafts.clear();
    for (const form of document.querySelectorAll('.commons')) form.replaceChildren();
    mask(false);
    if (redraw && document.querySelector('.commons')) {
      // Replace all delegated listeners as well as their captured state.
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }
  const changeKey='caw.journal.recheck';
  function changed() {
    if (scope==='0') leave();
    else if (scope!=='public' && scope!=='enter') {
      suspend();
      if (!document.hidden) resume();
    }
  }
  try {
    channel=new BroadcastChannel(endKey);
    channel.onmessage=event=>{
      if (event.data===changeKey) changed();
      else if (event.data!==localEnd) leave();
    };
  } catch {}
  window.addEventListener('storage',event=>{
    if (event.key===changeKey) changed();
    if ((event.key===endKey || event.key===null) && lastEnd()!==localEnd) leave();
  });
  function destination(marker) {
    const target=new URL(location.href);
    target.searchParams.set('journal-entry',marker);
    return encodeURIComponent(target.pathname+target.search+target.hash);
  }
  document.addEventListener('click',event=>{
    const a=event.target.closest('a');
    if (!a || a.origin!==location.origin || event.defaultPrevented) return;
    if (a.pathname==='/signout-with-chatgpt') {
      leave({announce:true,redraw:false});
      // Do not queue another feed request during the host redirect. If it
      // stalls or is cancelled, offer a manual return in the public scope.
      for (const slot of document.querySelectorAll('.commons')) {
        const back=document.createElement('button');
        back.type='button';
        back.className='guest-return';
        back.textContent=say('feed.refresh');
        back.addEventListener('click',()=>location.reload());
        slot.append(back);
      }
    } else if (a.pathname==='/signin-with-chatgpt' && event.isTrusted &&
        !event.ctrlKey && !event.shiftKey && !event.metaKey && !event.altKey) {
      const marker=crypto.randomUUID();
      a.setAttribute('href','/signin-with-chatgpt?return_to='+destination(marker));
      if (!cache(intentKey,JSON.stringify({at:Date.now(),marker,end:lastEnd()}))) {
        event.preventDefault();
        window.alert(say('feed.offline'));
      }
    }
  },true);
  async function api(params,data,checking=false) {
    const version=generation;
    const view=scope;
    if (view!=='public' && lastEnd()!==localEnd) {
      leave();
      throw Error('Sign in first.');
    }
    if (data && (paused || view==='public'||view==='enter')) throw Error('Sign in first.');
    const tag=crypto.randomUUID();
    const headers={'X-CAW-View':view,'X-CAW-Request':tag};
    // Protocol version for retiring stale clients. Never used for identity.
    if (view!=='public') headers['X-CAW-Page']='15';
    if (data) headers['Content-Type']='application/json';
    const timeout=new AbortController();
    const timer=setTimeout(()=>timeout.abort(),checking?9000:30000);
    const revoked=pending.signal;
    const cancel=()=>timeout.abort();
    revoked.addEventListener('abort',cancel,{once:true});
    try {
      const res=await fetch('/api/flock?'+params,{
        method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,headers,
        credentials:view==='public'?'omit':'same-origin',mode:'same-origin',
        cache:'no-store',redirect:'error',referrer:location.origin+'/',referrerPolicy:'strict-origin',signal:timeout.signal
      });
      const result=await res.json();
      if (version!==generation || revoked.aborted) throw Error('Sign in first.');
      if (res.status===401 || res.headers.get('X-CAW-Reset') ||
          res.headers.get('X-CAW-Request')!==tag || lastEnd()!==localEnd) {
        if (scope!=='public') leave();
        throw Error('Sign in first.');
      }
      if (!res.ok) throw Error(result.error || 'The shared Journal is unavailable.');
      if (!data) {
        const actor=checking?result.viewer:(result.me?.id??0);
        if (!Number.isSafeInteger(actor) || actor<0 || (view==='public'?
            (result.signedIn!==false || actor!==0 || result.me!=null):
            (result.signedIn!==true || (view!=='enter' && String(actor)!==view)))) {
          if (scope!=='public') leave();
          throw Error('Refresh your profile first.');
        }
        if (view==='enter' && scope==='enter') {
          writeChoice(String(actor));
          if (!cache(changeKey,crypto.randomUUID(),'localStorage')) channel?.postMessage(changeKey);
        }
      } else if (data.action==='profile' && result.ok) {
        if (!Number.isSafeInteger(result.viewer) || result.viewer<1 ||
            (view!=='0' && String(result.viewer)!==view)) {
          leave();
          throw Error('Refresh your profile first.');
        }
        writeChoice(String(result.viewer));
      }
      return result;
    } finally {
      clearTimeout(timer);
      revoked.removeEventListener('abort',cancel);
    }
  }
  function suspend() {
    checkId++;
    if (scope!=='public') mask(true);
  }
  async function resume() {
    if (document.hidden) return;
    if (lastEnd()!==localEnd) return leave();
    if (scope==='public'||scope==='enter') return mask(false);
    const id=++checkId;
    mask(true);
    try {
      await api('presence=1',undefined,true);
      if (id===checkId && !document.hidden) mask(false);
    } catch {
      if (id!==checkId) return;
      // A dropped connection must never redisplay the last user, nor throw
      // their unsent draft away before we can check the hosted identity.
      prompt=document.createElement('dialog');
      prompt.oncancel=e=>{e.preventDefault();resume();};
      prompt.className='session-retry';
      prompt.setAttribute('role','alert');
      const retry=document.createElement('button');
      retry.textContent=say('feed.refresh');
      retry.onclick=resume;
      const end=document.createElement('a');
      end.href='/signout-with-chatgpt?return_to=%2F';
      end.target='_top';
      end.textContent=say('feed.signOut');
      prompt.append(say('feed.offline'),retry,end);
      document.body.append(prompt);
      prompt.showModal();
    }
  }
  window.addEventListener('pagehide',()=>{
    dismiss();
    if(scope==='public') return;
    // The back/forward cache can keep JS objects and form contents alive.
    // Tear down all member UI before the document can be reused.
    leave({redraw:false});
    redrawing=true;
  });
  window.addEventListener('online',()=>{ if (paused) resume(); });
  window.addEventListener('pageshow',e=>{
    if (redrawing || e.persisted) {
      redrawing=false;
      dismiss();
      leave();
    }
  });
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
  window.addEventListener('focus',()=>{ if (!document.hidden && !paused && scope!=='public' && scope!=='enter') resume(); });
  setInterval(async()=>{
    if (document.hidden || paused || scope==='public'||scope==='enter' || !document.querySelector('.commons')) return;
    try { await api('presence=1',undefined,true); }
    catch { if (scope!=='public') resume(); }
  },60000);
