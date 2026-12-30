// Journal read model. No data migration or changes to authentication or writes.
function change(source,before,after){
  if(!before||source.split(before).length!==2)throw Error('Review conversation integration near '+before.slice(0,55));
  return source.replace(before,()=>after);
}
const body=fn=>fn.toString().slice(fn.toString().indexOf('{')+1,-1).trimEnd();
function threadQuery(){
      const fold=q.has('fold');
      const branch=Number(q.get('branch')), edge=Number(q.get('until')), after=Number(q.get('after'));
      const rollKey=k=>fold&&['fold','until','branch','after'].includes(k);
      const invalidNumber=k=>q.has(k)&&(!positive(Number(q.get(k)))||String(Number(q.get(k)))!==q.get(k));
      if(['fold','until','branch','after'].some(k=>q.has(k)&&(!fold||q.getAll(k).length!==1)) ||
         fold&&(q.get('fold')!=='1'||['until','branch','after','post','before'].some(invalidNumber)||
           ['mine','profile','post','following','threads'].filter(k=>q.has(k)).length>1||
           ['following','threads'].some(k=>q.has(k)&&q.get(k)!=='1')||
           q.has('after')&&!branch||q.has('before')&&!edge||
           branch&&(!edge||edge<=branch||q.has('post')||q.has('before')||after&&(after<=branch||after>=edge))))
        return fail('Unknown selection.');
}

async function threadSQL(){
      let result;
      if(!fold){
        result=await sql(fields + clauses.join(' AND ') + ' ORDER BY n.id DESC LIMIT 26', ...args).all();
      }else{
        // Filter before traversing. Unavailable or cross-topic parents never
        // hide a surviving reply. Strictly increasing edges prevent cycles.
        if(edge){clauses.push('n.id<=?');args.push(edge)}
        if(branch){clauses.push('n.id>=?');args.push(branch)}
        const seed=branch?'v.id=?':parent?'v.parent=?':
          'NOT EXISTS (SELECT 1 FROM visible p WHERE p.id=v.parent AND p.board=v.board AND p.id<v.id)';
        if(branch||parent)args.push(branch||parent);
        // Reserve ?1 for the viewer even when the first filter has no viewer.
        const walk=`WITH RECURSIVE visible(id,parent,board) AS (
          SELECT n.id,n.parent,n.board FROM notes n JOIN hunters h ON h.id=n.author
          WHERE ?1 IS NOT NULL AND ${clauses.join(' AND ')}
        ), family(id,root,board,depth) AS (
          SELECT v.id,v.id,v.board,0 FROM visible v WHERE ${seed}
          UNION ALL
          SELECT v.id,f.root,f.board,f.depth+1 FROM family f JOIN visible v
          ON v.parent=f.id AND v.board=f.board AND v.id>f.id
        ) `;
        // Page the ids first. Fetch content only for the current page.
        const page=branch?
          'SELECT id,root,depth FROM family WHERE depth>0 AND id>? ORDER BY id LIMIT 26':
          'SELECT root AS id,MAX(id) AS latest,COUNT(*)-1 AS descendants FROM family GROUP BY root HAVING 1'+
          (q.has('threads')?' AND COUNT(*)>1':'')+(cursor?' AND MAX(id)<?':'')+
          ' ORDER BY latest DESC LIMIT 26';
        if(branch||cursor)args.push(branch?after:cursor);
        const extra=branch?'g.root,g.depth,':'g.latest,g.descendants,';
        const rows=fields.replace('SELECT n.id','SELECT '+extra+'n.id').slice(0,-'WHERE '.length);
        const query=walk+', chosen AS ('+page+') '+rows+'JOIN chosen g ON g.id=n.id ORDER BY '+
          (branch?'n.id':'g.latest DESC');
        result=await sql(query,...args).all();
      }
}

export function threadReads(api){
  const edit=(a,b)=>{api=change(api,a,b)};
  const section="      const section=q.get('section')||'';";
  edit(section,section+body(threadQuery));
  edit("some(k=>k!=='section'", "some(k=>!rollKey(k)&&k!=='section'");
  edit("some(key=>key!=='mine'", "some(key=>!rollKey(key)&&key!=='mine'");
  edit("clauses.push('n.parent=?','n.board=?');args.push(parent,focus.board);",
    "if(fold){clauses.push('n.board=?','n.id>?');args.push(focus.board,parent)}\n        else{clauses.push('n.parent=?','n.board=?');args.push(parent,focus.board);}");
  edit("if (cursor) { clauses.push", "if (cursor&&!fold) { clauses.push");
  edit("if (q.has('threads')) clauses.push","if (!fold&&q.has('threads')) clauses.push");
  edit("      const result = await sql(fields + clauses.join(' AND ') + ' ORDER BY n.id DESC LIMIT 26', ...args).all();",
    body(threadSQL).slice(1));
  return api;
}

function linkConversation(row,head,canWrite){
      if(!head?.descendants||head.depth)return;
      const holder=document.createElement('details');
      holder.className='thread-fold';
      holder.dataset.thread=String(head.id);
      const summary=document.createElement('summary');
      const amount=document.createElement('bdi');
      amount.dataset.number=String(head.descendants);
      amount.textContent=count(head.descendants);
      summary.append(bind(document.createElement('span'),'feed.replies'),amount);
      const title=bind(document.createElement('span'),'feed.reply');
      row.querySelector('.reply-link').replaceChildren(title);
      const list=document.createElement('div');
      list.className='thread-replies';
      const status=document.createElement('p');
      status.setAttribute('role','status');
      const more=document.createElement('button');
      more.type='button';
      holder.append(summary,list,status,more);
      more.hidden=status.hidden=true;
      row.after(holder);
      const depths=new Map([[head.id,0]]);
      let loading=false,last=0,stale=false;
      const owner=state;
      const attached=()=>current()&&owner===state&&holder.isConnected;
      const notice=key=>{status.hidden=!key;status.replaceChildren(...(key?[bind(document.createElement('span'),key)]:[]))};
      async function readReplies(){
        if(!attached()||paused||loading||!holder.open)return;
        // A removal or changed filter may invalidate the count between
        // opening the feed and reading the branch. A retry must then refresh
        // the feed, not ask for the same obsolete range indefinitely.
        if(stale){
          root.querySelector('.live-heading [data-act="refresh"]')?.click();
          return;
        }
        const move=document.activeElement===more;
        loading=true;
        more.disabled=true;
        list.setAttribute('aria-busy','true');
        notice('r.preparing');
        try{
          const search=new URLSearchParams(params);
          if(search.has('post')){search.delete('post');search.set('board',head.board)}
          search.set('fold','1');
          search.set('branch',head.id);
          search.set('until',head.latest);
          if(last)search.set('after',last);
          const page=await api(search);
          if(!attached())return;
          const refuse=()=>{stale=true;throw Error('Unknown selection.')};
          if(page.focus||page.me?.id!==state.me?.id||page.author?.id!==state.author?.id||
             !Array.isArray(page.posts)||typeof page.more!=='boolean'||!permitted(page,section)||
             !page.posts.length||page.posts.length>25||page.more&&page.posts.length!==25)refuse();
          // Require a chain to this very card, even across page boundaries.
          const add=new Map();
          let top=last||head.id;
          for(const p of page.posts){
            if(!p||p.removed||p.root!==head.id||!Number.isSafeInteger(p.id)||p.id<=top||
               p.id>head.latest||p.board!==head.board||mediaByID.has(String(p.id))||
               !Number.isSafeInteger(p.parent)||!Number.isSafeInteger(p.depth)||
               p.depth!==(add.get(p.parent)??depths.get(p.parent))+1)refuse();
            add.set(p.id,p.depth);top=p.id;
          }
          const size=depths.size-1+add.size;
          if(size>head.descendants||page.more!==(size<head.descendants)||
             !page.more&&top!==head.latest)refuse();
          const tray=document.createElement('template');
          tray.innerHTML=page.posts.map(note).join('');
          const added=Array.from(tray.content.children);
          if(added.length!==add.size||added.some((el,i)=>el.dataset.note!==String(page.posts[i].id)))refuse();
          for(const el of added)el.dataset.level=String(Math.min(3,add.get(Number(el.dataset.note))));
          list.append(tray.content);
          bindRows(added,state.me,head,canWrite);
          for(const [id,depth] of add)depths.set(id,depth);
          last=top;
          refreshShelf();
          notice('');
          bind(more,'watch.show');
          more.hidden=!page.more;
          if(move&&holder.open){
            added[0].tabIndex=-1;
            added[0].focus({preventScroll:true});
          }
        }catch{
          if(attached()){
            notice('door.earlier');
            bind(more,'feed.refresh');
            more.hidden=false;
          }
        }finally{
          loading=false;
          list.removeAttribute('aria-busy');
          more.disabled=false;
        }
      }
      holder.addEventListener('toggle',()=>{if(!last&&!stale&&holder.open)readReplies()});
      more.onclick=readReplies;
    }

function validGroups(result,older){
      let upper=older?state.posts.at(-1).latest:Infinity;
      const ids=new Set();
      for(const p of result.posts){
        if(!p||!Number.isSafeInteger(p.id)||p.id<=0||p.removed||
           !Number.isSafeInteger(p.latest)||p.latest<p.id||p.latest>=upper||
           !Number.isSafeInteger(p.descendants)||p.descendants<0||p.descendants>p.latest-p.id||
           (p.latest===p.id)!==(p.descendants===0)||ids.has(p.id)||
           older&&mediaByID.has(String(p.id)))return false;
        ids.add(p.id);
        upper=p.latest;
      }
      return true;
    }

export function threadClient(source){
  const edit=(a,b)=>{source=change(source,a,b)};
  const bind='    function bindRows(rows,me,focus,canWrite) {';
  edit(bind,'    function refreshShelf(){root.querySelector(".leaf-search")?.dispatchEvent(new Event("reader:rows"))}\n    '+
    linkConversation.toString()+'\n    '+validGroups.toString()+'\n'+bind);
  edit("        if(record)deskTools.attachThread(row,record,focus);",
    "        if(record)deskTools.attachThread(row,record,focus);\n        linkConversation(row,record,canWrite);");
  edit('const items = state.focus ? [state.focus,...state.posts] : state.posts;', 'const items = [...mediaByID.values()];');
  edit('for (const p of posts) if (p.author===data.id)', 'for (const p of mediaByID.values()) if (p.author===data.id)');
  edit('const row=focus?.id===data.id?focus:posts.find(p=>p.id===data.id);','const row=mediaByID.get(String(data.id));');
  const first=source.indexOf('      let upper=older ? state.posts.at(-1).id');
  const end=source.indexOf('      if (older && (result.author?.id',first);
  if(first<0||end<first)throw Error('Review Journal paging');
  edit(source.slice(first,end),'      if(!validGroups(result,older))return false;\n');
  edit('      state.posts.push(...page.posts);','      state.posts.push(...page.posts);\n      refreshShelf();');
  edit("      if (older) search.set('before',state.posts.at(-1).id);",[
    "      if(!search.has('before'))search.set('fold','1');",
    "      if(older){",
    "        search.set('before',state.posts.at(-1).latest);",
    "        search.set('until',state.posts[0].latest);",
    "      }"
  ].join('\n'));
  return source;
}

// Older pages and newly opened branches join local search and bookmarks
// without replacing any live row, translation, media player, or composer.
export function threadShelf(source){
  const edit=(a,b)=>{source=change(source,a,b)};
  edit("    if(el.matches('details'))el.open=true;",[
    "    const thread=el.closest('details.thread-fold');",
    "    if(thread)thread.open=true;",
    "    if(el.matches('details'))el.open=true;"
  ].join('\n'));
  edit('    for(const row of rows){\n      const id=Number(row.dataset.note);',
    '    function equip(batch){\n    for(const row of batch){\n      const id=Number(row.dataset.note);');
  edit("      place.append(button,feedback);\n    }",[
    '      place.append(button,feedback);',
    '    }}',
    '    equip(rows);',
    "    if(!guide)box.addEventListener('reader:rows',()=>{",
    '      const known=new Set(rows);',
    "      const batch=Array.from(scope.querySelectorAll('article.note[data-note]')).filter(row=>!known.has(row));",
    '      rows.push(...batch);equip(batch);update();',
    '    });'
  ].join('\n'));
  return source;
}
