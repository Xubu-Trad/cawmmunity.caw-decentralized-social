// Keep public pages compatible with open tabs. Only "mine" can ask for
// someone's relationship to posts. A name in a URL never grants that read.
const change=(s,old,replacement)=>{
  if(!old||s.split(old).length!==2)throw Error('Check Journal integration near '+old.slice(0,62));
  return s.replace(old,()=>replacement);
};
export function activityReads(api){
  const patch=(a,b)=>{api=change(api,a,b)};
  patch("      if (mine && (q.getAll('mine')",`      const section=q.get('section')||'';
      if(q.has('section') && (q.getAll('section').length!==1 ||
          !['posts','replies','reposts','activity'].includes(section) ||
          (section==='activity'&&!mine) || (!mine&&!q.get('profile')) ||
          [...q.keys()].some(k=>k!=='section'&&k!=='before'&&k!==(mine?'mine':'profile'))))
        return fail('Unknown selection.');
      if (mine && (q.getAll('mine')`);
  patch("key!=='mine' && key!=='before'", "key!=='mine' && key!=='before' && key!=='section'");
  patch("me:null,author:null,focus:null,posts:[],more:false", "me:null,author:null,focus:null,posts:[],more:false,...(section?{section}:{})");
  patch('      const fields = "SELECT n.id',`      // The marks table contains present state, not a reaction clock.
      // One post stays one row even if there are several reasons to show it.
      const replyToViewer='EXISTS(SELECT 1 FROM notes o WHERE o.id=n.parent AND o.author=?1 AND o.board=n.board AND o.removed=0)';
      const fields = "SELECT n.id`);
  patch('AS shared,"+',`AS shared,"+
        (section==='activity'?replyToViewer+' AS replyToViewer,':'')+`);
  patch(`      if (profile) {
        clauses.push("(h.name=?`,`      if (section==='activity') {
        clauses.push("(h.id=?1 OR "+replyToViewer+" OR EXISTS(SELECT 1 FROM marks m WHERE m.note=n.id AND m.hunter=?1 AND m.action IN ('like','recaw')))");
      } else if(section==='posts'||section==='replies'){
        clauses.push('n.author=?',section==='posts'?'n.parent IS NULL':'n.parent IS NOT NULL');
        args.push(author?.id || 0);
      } else if(section==='reposts'){
        clauses.push("EXISTS(SELECT 1 FROM marks m WHERE m.note=n.id AND m.hunter=? AND m.action='recaw')");
        args.push(author?.id || 0);
      } else if (profile) {
        clauses.push("(h.name=?`);
  patch('        if(author)for(const p of posts)if(p.author!==author.id && p.shares>0)p.resharedBy=author.id;',
    "        if(author&&(!section||section==='reposts'))for(const p of posts)if(p.author!==author.id && p.shares>0)p.resharedBy=author.id;");
  patch('author,focus:opening,posts,more});','author,focus:opening,posts,more,...(section?{section}:{})});');
  return api;
}

export function activityNav(script){
  script=change(script,"'profile', 'u', 'following', 'threads', 'general'","'profile', 'u', 'following', 'threads', 'general', 'activity'");
  script=change(script,"['profile','profile'],","['profile','profile'],['activity','profile'],");
  return change(script,"[L(part === 'general' ?", "[L(part === 'activity' ? 'visit.activity' : part === 'general' ?");
}

// Never show an unfiltered or mismatched page on a filtered route. Personal
// relations are visible only in the existing, account-bound Journal session.
export function permitted(result,section){
  if(!section)return !result.section;
  if(result.section!==section||result.focus)return false;
  const id=result.author?.id;
  if(!id)return !result.posts.length&&!result.more;
  if(section==='activity'&&result.me?.id!==id)return false;
  return result.posts.every(p=>{
    if(!p || p.removed)return false;
    if(section==='posts')return p.author===id&&p.parent===null;
    if(section==='replies')return p.author===id&&Number.isSafeInteger(p.parent)&&p.parent>0&&p.parent<p.id;
    if(section==='reposts')return p.author!==id&&p.resharedBy===id&&p.shares>0;
    return section==='activity'&&!p.resharedBy&&(p.author===id||p.liked===1||p.shared===1||
      (p.replyToViewer===1&&p.parent>0&&p.parent<p.id));
  });
}

// Include account exit in the existing keyboard loop, even after navigation.
export function activityMenu(script){
  const list="  const links = [...seal.querySelectorAll('nav a')];";
  script=change(script,list,'');
  const arrow="      const index=links.indexOf(e.target.closest('a'));";
  return change(script,arrow,'    '+list+'\n'+arrow);
}

export function activityClient(script){
  const patch=(a,b)=>{script=change(script,a,b)};
  patch("  function writeChoice(view) {",`  // Never persist a member label or infer an account from a cookie.
  // A suspended tab and a visitor awaiting confirmation have no exit link.
  function memberExit(){
    const nav=document.querySelector('#seal .destinations');
    if(!nav)return;
    const previous=nav.querySelector('[data-member-exit]');
    if(paused||scope==='public'||scope==='enter'||!accountContext){
      previous?.remove();
    }else if(!previous){
      const end=bind(document.createElement('a'),'feed.signOut');
      end.href='/signout-with-chatgpt?return_to=%2F';
      end.target='_top';
      end.dataset.memberExit='';
      nav.append(end);
    }
  }
  function writeChoice(view) {`);
  patch("    scope=view;","    scope=view;\n    memberExit();");
  patch("    paused=on;","    paused=on;\n    memberExit();");
  patch("    const personal = !board && view==='profile';",`    ${permitted.toString()}
    const personal = !board && view==='profile';
    const activity=!board&&view==='activity';
    const subview=personal?detail:view==='u'?path.split('/')[3]:null;
    const section=activity?'activity':(personal||view==='u')&&!board&&path!=='journal/profile/edit'
      ? (['replies','reposts'].includes(subview)?subview:'posts') : '';`);
  patch("    const historyView=()=>params.has('profile')||params.has('mine');",
    "    const historyView=()=>!activity&&(params.has('profile')||params.has('mine'));");
  patch("    } else if (board) params.set('board',board);",
    "    } else if (activity)params.set('mine','1');\n    else if (board) params.set('board',board);");
  patch("    const activeGeneration=generation;","    if(section)params.set('section',section);\n    const activeGeneration=generation;");
  patch("const buttons = [['journal','feed.today'],","const buttons = [['journal','visit.all'],['journal/activity','visit.activity'],");
  patch("!['journal/profile','journal/following'].includes(id)","!['journal/profile','journal/following','journal/activity'].includes(id)");
  patch("path===id?'aria-current=\"page\"':''","(path===id||personal&&id==='journal/profile')?'aria-current=\"page\"':''");
  patch("    const label = id =>",`    function byAuthor(){
      const root=personal?'#journal/profile':'#journal/u/'+state.author.name;
      return '<nav class="by-author" data-access="feed.profile">'+
        [['posts','visit.posts'],['replies','feed.replies'],['reposts','feed.share']].map(([slug,key])=>
          '<a data-section="'+slug+'" href="'+root+(slug==='posts'?'':'/'+slug)+'" '+
          (section===slug?'aria-current="page" ':'')+'data-msg="'+key+'"></a>').join('')+'</nav>';
    }
    const label = id =>`);
  patch('        \${credit}',`        \${credit}
        \${activity&&p.replyToViewer?'<div class="your-reply" data-msg="visit.inbox"></div>':''}`);
  patch('class="note-source">\${p.parent ?',`class="note-source"><a class="post-room" href="\${room}" data-msg="\${label(p.board)}"></a>\${p.parent ?`);
  patch('          <a href="${room}" data-msg="${label(p.board)}"></a><a class="folio-number"', '          <a class="folio-number"');
  patch("        <h2>\${p ? '@'+escape(p.name) : L('profile.choose')}</h2>",`        <div class="editor-user"><h2>\${p ? '@'+escape(p.name) : L('profile.choose')}</h2>
          <a target="_top" href="/signout-with-chatgpt?return_to=%2F" data-msg="feed.signOut"></a></div>`);
  patch(`        <a target="_top" href="/signout-with-chatgpt?return_to=%2F" data-msg="feed.signOut"></a></div>
        <p><a href="#privacy"`,`        </div>
        <p><a href="#privacy"`);
  patch("      const center = params.has('post')",`      const legend=activity&&me?'<p class="activity-key" data-msg="visit.personal"></p>':
        person&&author?byAuthor():'';
      const center = params.has('post')`);
  patch('        ${center}\n        <div class="live-heading">','        ${center}${legend}\n        <div class="live-heading">');
  patch("focus?'feed.replies':person && me && author?.id===me.id?'feed.mine':board?",`focus?'feed.replies':activity?'visit.activity':section==='reposts'?'feed.share':section==='replies'?'feed.replies':person?'visit.posts':board?`);
  patch("view==='threads'?'feed.threads':'feed.posts'","view==='threads'?'feed.threads':'visit.all'");
  patch("focus ? 'feed.noReplies' : person ? 'feed.noPosts'", "focus ? 'feed.noReplies' : person||activity ? 'feed.noPosts'");
  patch("      const canWrite=hasTarget && !person;", "      const canWrite=hasTarget && !person && !activity;");
  patch("!historyView()&&!state.focus?.removed", "!activity&&!historyView()&&!state.focus?.removed");
  patch("        if (historyView() && author?.id===me.id", "        if (activity&&row.author!==me.id&&!row.replyToViewer&&!fresh.liked&&!fresh.shared)return load();\n        if (historyView() && author?.id===me.id");
  patch("      if (!validPage(result,older) ||", "      if (!validPage(result,older) || !permitted(result,section) ||");
  patch("        edit=!result.me;", "        edit=personal&&!result.me;");
  patch("L('profile.summary',{followers:", "L('visit.stats',{followers:");
  patch("document.createElement('span'),'profile.summary',", "document.createElement('span'),'visit.stats',");
  return script;
}

// A reply can have a board link, an inline parent card, both, or an
// unavailable original. Only the server-supplied relationship identifies
// the thread. Never infer it from link order, excerpts or a self-link.
export function activityThread(ui) {
  const reply='.note-source a[href^="#journal/post/"]:first-child';
  ui=change(ui,`row.querySelector('${reply}')?`,`row.hasAttribute('data-parent')?`);
  ui=change(ui,`row.querySelector('${reply},.reader-byline > span')`,
    "row.hasAttribute('data-parent') || row.querySelector('.reader-byline > span')");
  return change(ui,"row.querySelector('.note-source a')?.getAttribute('href')===location.hash",
    "row.dataset.parent===head.dataset.note");
}
