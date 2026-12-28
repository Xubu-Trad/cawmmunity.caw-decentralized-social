import {readFileSync} from 'node:fs';
// Add the reader-facing cues without changing the login handler or its return token.
export function updateSocial(source) {
  const once=(old,replacement)=>{
    if (!old || source.split(old).length!==2) throw Error('Reconcile social source near '+old.slice(0,67));
    source=source.replace(old,()=>replacement);
  };
  const region=(a,b,next)=>{
    const i=source.indexOf(a),j=source.indexOf(b,i+a.length);
    if (i<0||j<=i)throw Error('Missing '+a);
    once(source.slice(i,j),next);
  };
  // Set a static, public fallback for a copied link or a new tab. Only the
  // existing trusted click handler can add a fresh, one-use return marker.
  once('    const returnTo = destination();',`    const publicTab=['journal','journal/general','journal/threads','journal/profile','journal/following'].includes(path);
    const returnTo=encodeURIComponent('/#'+(publicTab?path:'journal'));`);
  once("${board?'<a class=\"return-to-boards\" href=\"#boards\" data-msg=\"feed.boardLink\"></a>':tabs()}",
       "${!board || path==='journal/general'?tabs():''}\n        ${board?'<a class=\"return-to-boards\" href=\"#boards\" data-msg=\"feed.boardLink\"></a>':''}");
  once('  function issue(text) {',`  function issue(text) {
    if (text==='Profile media budget exceeded.') return 'door.full';
    if (text==='Post changed. Refresh and try again.') return 'door.retry';
    if (text==='You cannot react to your own post.') return 'door.own';`);
  once('      if (!state.signedIn) return guest();',`      if (!state.signedIn) {
        // The profile route has no feed action bar. Name its guest state here
        // and keep a single explicit sign-in action above the explanation.
        return '<div class="guest"><div class="session-member door-bar" data-member="guest">'+
          L('door.out')+signIn+'</div><p>'+L('feed.intro')+' '+L('feed.provider')+
          ' <a href="#privacy" data-msg="feed.data"></a> <span class="door-picker" data-msg="door.picker"></span></p></div>';
      }`);
  once('    const mediaByID=new Map();',`    // Guest buttons disclose the next step. Only the existing trusted sign-in
    // link enters the provider flow. No action is saved, queued or replayed.
    function reactions(p) {
      const like='♡ '+L('feed.like')+' · '+count(p.likes);
      const share='↻ '+L('feed.share')+' · '+count(p.shares);
      if (state.me?.id===p.author) return '<span class="ink-numbers"><span>'+L('feed.like')+' '+count(p.likes)+'</span><span>'+L('feed.share')+' '+count(p.shares)+'</span></span>';
      if (state.me) return action('like',p.id,like,p.liked)+action('recaw',p.id,share,p.shared);
      const cue=label=>'<button type="button" class="door-react" aria-expanded="false" aria-controls="door-'+p.id+'">'+label+'</button>';
      return cue(like)+cue(share);
    }
    function invitation(p) {
      if (state.me) return '';
      return '<div class="door-next" id="door-'+p.id+'" hidden><div>'+
        L(state.signedIn?'feed.new':'door.react')+'</div>'+
        (state.signedIn?'<a class="primary" href="#journal/profile" data-msg="profile.create"></a>':signIn)+'</div>';
    }
    const mediaByID=new Map();`);
  region("          ${state.me ? action('like',p.id", "          ${state.me?.id===p.author ?", "          ${reactions(p)}\n");
  once("          ${state.me?.id===p.author ? action('remove',p.id,L('feed.remove')) : ''}\n        </div>",
       "          ${state.me?.id===p.author ? action('remove',p.id,L('feed.remove')) : ''}\n        </div>\n        ${invitation(p)}");
  once("        <small id=\"photo-help\" data-msg=\"watch.media\"></small>",
       "        <small id=\"photo-help\" data-msg=\"watch.media\"></small>\n        <small class=\"door-limit\" data-msg=\"door.budget\"></small>");
  once("${L('feed.intro')} ${L('feed.provider')} <a href=\"#privacy\" data-msg=\"feed.data\"></a>",
       "${L('feed.intro')} ${L('feed.provider')} <a href=\"#privacy\" data-msg=\"feed.data\"></a> <span class=\"door-picker\" data-msg=\"door.picker\"></span>");
  region('      const actionBar=me?', '      const help=board===', `      const exit='<a target="_top" href="/signout-with-chatgpt?return_to=%2F" data-msg="feed.signOut"></a>';
      const actionBar='<div class="session-member door-bar" data-member="'+(me?'member':state.signedIn?'new':'guest')+'">'+
        (me?'<a href="#journal/u/'+me.name+'" translate="no"><bdi>@'+escape(me.name)+'</bdi></a>'+
          (board?'<a href="#journal/profile" data-msg="feed.profile"></a>':'')+exit:
          state.signedIn?L('door.in')+exit:L('door.out')+signIn)+'</div>';
`);
  once("        const marker=row.querySelector('.ink-seen');",`        const invite=row.querySelector('.door-next');
        if (invite) {
          const controls=row.querySelectorAll('.door-react');
          let opener;
          const toggle=next=>{
            invite.hidden=!next;
            for (const btn of controls) btn.setAttribute('aria-expanded',String(!!next));
          };
          for (const btn of controls) btn.addEventListener('click',()=>{
            opener=btn;
            toggle(invite.hidden);
            if (!invite.hidden) invite.querySelector('a').focus();
          });
          invite.addEventListener('keydown',e=>{
            if (e.key==='Escape' && !e.isComposing) {
              e.preventDefault();
              e.stopPropagation();
              toggle(false);
              opener?.focus({preventScroll:true});
            }
          });
        }
        const marker=row.querySelector('.ink-seen');`);
  // Use exactly the same note bindings for a first visit and the next page.
  const start="      for (const row of root.querySelectorAll('.note[data-note]')) {";
  const stop="      const pen=root.querySelector('#ink');";
  const i=source.indexOf(start),j=source.indexOf(stop,i);
  if(i<0 || j<=i)throw Error('Missing Journal card renderer');
  const wire="    function bindRows(rows,me,focus,canWrite) {\n      for (const row of rows) {"+
    source.slice(i+start.length,j)+"    }\n";
  once(source.slice(i,j),"      bindRows(root.querySelectorAll('.note[data-note]'),me,focus,canWrite);\n");
  once('    function render() {',wire+'    function render() {');
  once('      if (!Array.isArray(result.posts) || (selected &&',
    '      if (!validPage(result,older) || (selected &&');
  once('      if (older) result.posts = state.posts.concat(result.posts);',
    '      if (older) return result.focus?.removed && !state.focus?.removed ? load() : appendPage(result);');
  const place=readFileSync(new URL('./reading-place.js',import.meta.url),'utf8');
  once('    async function load(older = false) {',place+'    async function load(older = false) {');
  once('      busy=true;\n      button.disabled=true;',`      busy=true;
      const mark=markKinds.has(action);
      if (mark || action==='older') {
        if (mark && button.parentElement?.querySelector('.place-check')) { busy=false; return; }
        button.setAttribute('aria-busy','true');
      } else button.disabled=true;`);
  once('        if (data) await api(params,data);',`        if (mark) {
          const ack=await api(params,data);
          if (!current()) return;
          if (ack?.ok!==true) throw Error('Unknown selection.');
          await readMark(data);
          return;
        }
        if (data) await api(params,data);`);
  once('      } catch(error) { message(issue(error.message)); }\n      finally {\n        button.disabled=false;',`      } catch(error) {
        if (mark) showMarkFailure(button,data);
        else if (action==='older') showEarlierFailure(button);
        else if (current()) message(issue(error.message));
      } finally {
        button.removeAttribute('aria-busy');
        button.disabled=false;`);
  return source;
}
