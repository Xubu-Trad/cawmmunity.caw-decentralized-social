    // A vote or follow should not replace the open conversation with page one.
    // Read only the current counters. before=1 excludes every child/feed row
    // because note IDs start at one. The ordinary viewer and reset checks
    // still apply. Never use a local increment or replay a write on failure.
    const markKinds = new Set(['like','recaw','follow']);
    const bit = x => x===0 || x===1 || x===false || x===true;
    const tally = x => Number.isSafeInteger(x) && x>=0;
    function markQuery(data) {
      const items = state.focus ? [state.focus,...state.posts] : state.posts;
      if (data.action==='follow') {
        const who = state.author?.id===data.id ? state.author : items.find(p=>p.author===data.id);
        if (!who || !/^[a-z0-9]{2,24}$/.test(who.name)) return null;
        return {profile:who.name,before:'1'};
      }
      const row = items.find(p=>p.id===data.id);
      if (!row || row.removed) return null;
      return {board:row.board,post:String(row.id),before:'1'};
    }
    function showMarkFailure(button,data) {
      if (!current() || !button.isConnected) return;
      const area=button.parentElement;
      if (!area || area.querySelector('.place-check')) return;
      const uncertain=area.querySelectorAll('button[data-act="like"],button[data-act="recaw"],button[data-act="follow"]');
      for (const item of uncertain) item.setAttribute('aria-disabled','true');
      const hint=document.createElement('span');
      hint.className='place-check';
      hint.setAttribute('role','status');
      const retry=bind(document.createElement('button'),'feed.refresh');
      retry.type='button';
      retry.addEventListener('click',async()=>{
        if (!current() || paused || busy || preparing) return;
        busy=true;
        syncComposer();
        retry.disabled=true;
        try {
          await readMark(data);
          for (const item of uncertain) item.removeAttribute('aria-disabled');
          hint.remove();
          if (button.isConnected && (!document.activeElement || document.activeElement===document.body ||
              document.activeElement===retry)) button.focus({preventScroll:true});
        } catch { if (current()) message('error.unknown'); }
        finally { busy=false; retry.disabled=false; syncComposer(); }
      });
      hint.append(bind(document.createElement('span'),'door.confirm'),' ',retry);
      area.append(hint);
      if (document.activeElement===button) retry.focus({preventScroll:true});
    }
    async function readMark(data) {
      const query=markQuery(data);
      if (!query) throw Error('Unknown selection.');
      const result=await api(new URLSearchParams(query));
      if (!current()) return;
      const {me,posts,focus,author}=state;
      const refuse=()=>{throw Error('Unknown selection.')};
      if (!me || result.me?.id!==me.id || !Array.isArray(result.posts) ||
          result.posts.length || result.more!==false) refuse();
      const controls=(kind,id)=>root.querySelectorAll('button[data-act="'+kind+'"][data-key="'+id+'"]');
      if (data.action==='follow') {
        const person=result.author;
        if (result.focus || !person || person.id!==data.id || person.name!==query.profile ||
            !bit(person.followed) || !tally(person.followers) || !tally(person.following)) refuse();
        // Following is a filter. Unfollowing may remove many items, including shares.
        if (params.has('following') && !person.followed) return load();
        const on=!!person.followed;
        if (focus?.author===data.id) focus.followed=on;
        for (const p of posts) if (p.author===data.id) p.followed=on;
        if (author?.id===data.id) {
          const {followers,following}=person;
          Object.assign(author,{followed:on,followers,following});
          const summary=root.querySelector('.person small');
          if (summary) summary.replaceChildren(bind(document.createElement('span'),'profile.summary',
            {followers:count(followers),following:count(following)}));
        }
        for (const item of controls('follow',data.id)) {
          item.setAttribute('aria-pressed',String(on));
          item.replaceChildren(bind(document.createElement('span'),on?'feed.followed':'feed.follow'));
        }
      } else {
        const row=focus?.id===data.id?focus:posts.find(p=>p.id===data.id);
        const fresh=result.focus;
        if (!row || !fresh || fresh.id!==row.id || fresh.board!==row.board ||
            fresh.parent!==row.parent || fresh.stamp!==row.stamp || fresh.author!==row.author ||
            !bit(fresh.removed)) refuse();
        if (fresh.removed) return load();
        if (!bit(fresh.liked) || !bit(fresh.shared) || !tally(fresh.likes) || !tally(fresh.shares) ||
            fresh.likes<Number(fresh.liked) || fresh.shares<Number(fresh.shared)) refuse();
        // An undone reCAW leaves the reader's own profile history.
        if (params.has('profile') && author?.id===me.id && row.author!==me.id && !fresh.shared) return load();
        const {liked,likes,shared,shares}=fresh;
        Object.assign(row,{liked,likes,shared,shares});
        for (const [kind,on,icon,key,n] of [['like',liked,'♡ ','feed.like',likes],
                                           ['recaw',shared,'↻ ','feed.share',shares]]) {
          for (const item of controls(kind,data.id)) {
            item.setAttribute('aria-pressed',String(!!on));
            item.replaceChildren(icon,bind(document.createElement('span'),key),' · '+count(n));
          }
        }
      }
    }
    function showEarlierFailure(button) {
      if (!current() || !button.isConnected) return;
      const old=root.querySelector('.place-earlier');
      const status=old || document.createElement('p');
      if (!old) {
        status.id='place-earlier';
        status.className='place-earlier';
        status.setAttribute('role','status');
        button.setAttribute('aria-describedby',status.id);
        button.before(status);
      }
      bind(status,'door.earlier');
    }
    function validPage(result,older) {
      if (!Array.isArray(result.posts) || typeof result.more!=='boolean' ||
          result.posts.length>25 || (result.more && result.posts.length!==25)) return false;
      let upper=older ? state.posts.at(-1).id : Infinity;
      for(const p of result.posts){
        if (!p || !Number.isSafeInteger(p.id) || p.id<=0 || p.id>=upper) return false;
        upper=p.id;
      }
      if (older && (result.author?.id!==state.author?.id ||
                    result.focus?.id!==state.focus?.id || result.me?.id!==state.me?.id)) return false;
      return true;
    }
    // Keep the live editor, translations, playing media and expanded cards
    // when requesting older entries. Only the existing escaped note renderer
    // creates markup. A foreground dialog can wait for an explicit new read.
    function appendPage(page) {
      const feed=root.querySelector('.reading-column > .notes');
      const more=root.querySelector('[data-act="older"]');
      if (!feed || !more || root.querySelector('dialog[open]')) return;
      const move=document.activeElement===more;
      const tray=document.createElement('template');
      tray.innerHTML=page.posts.map(note).join('');
      const added=Array.from(tray.content.children);
      if (added.length!==page.posts.length ||
          added.some((el,i)=>el.dataset.note!==String(page.posts[i].id))) throw Error('Unknown selection.');
      root.querySelector('.place-earlier')?.remove();
      more.removeAttribute('aria-describedby');
      feed.append(tray.content);
      bindRows(added,state.me,state.focus,!params.has('profile')&&!state.focus?.removed);
      state.posts.push(...page.posts);
      state.more=page.more;
      if (!state.more) more.remove();
      if (move) {
        const target=added[0] || feed.lastElementChild;
        if (!target) return;
        target.tabIndex=-1;
        target.focus({preventScroll:true});
        const rect=target.getBoundingClientRect();
        if (rect.top<0 || rect.bottom>innerHeight)
          target.scrollIntoView({block:rect.height>innerHeight?'start':'nearest',behavior:'instant'});
      }
    }
