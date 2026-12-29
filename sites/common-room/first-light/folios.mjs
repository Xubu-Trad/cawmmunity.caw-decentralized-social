// Portable projection applied to a GET only. No second request from the reader,
// HTML, new post format, schema, authority, or background media extraction.
export function quotedLine(value) {
  const found=/^> @([a-z0-9]{2,24}) · #journal\/post\/([1-9][0-9]{0,14})$/.exec(value);
  return found ? {who:found[1],id:Number(found[2])} : null;
}

// Keep the old display grammar here, including its word boundary on
// underscores. Rendering a profile name or an editor selection is unnecessary.
export function readableLine(line,excerpt=false) {
  const pieces=/https:\/\/[^\s<>"'\\]+|ipfs:\/\/[^\s<>"'\\]+|#journal\/post\/[1-9][0-9]{0,14}\b|\*\*[^*\n]{1,420}\*\*|_[^_\n]{1,420}_|\x60[^\x60\n]{1,420}\x60|@[a-z0-9]{2,24}(?![a-z0-9_])|#[\p{L}\p{M}\p{N}_]{1,64}/gu;
  return line.replace(pieces,(t,at)=>{
    if(['@','#','_'].includes(t[0]) && at && /[\p{L}\p{N}_.@]/u.test(line[at-1]))return t;
    if(t.startsWith('**'))return t.slice(2,-2);
    if(t.startsWith('_')||t.startsWith('\x60'))return t.slice(1,-1);
    if(t.startsWith('https://')){
      if(excerpt)return ' ';
      const link=t.replace(/[.,!?;:)\]。，！、？）」』]+$/u,'');
      if(link.length<=420 && !/[\u0000-\u0020<>\x7f\\\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(link))try{
        const u=new URL(link);
        if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
           /^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/.test(u.hostname))
          return u.href+t.slice(link.length);
      }catch{/* retain the literal text */}
    }
    if(excerpt&&(t.startsWith('ipfs://')||t.startsWith('#journal/post/')))return ' ';
    return t;
  });
}

export function readingCopy(text) {
  // Only fold the next line if it is the previously generated excerpt.
  // A manual quotation must not disappear just because it starts with "> ".
  const old=text.split('\n').map(line=>readableLine(line.replace(/^> /,'')))
    .join(' ').replace(/\s+/gu,' ').trim();
  const snippet=[...old];
  return snippet.length?'> '+snippet.slice(0,110).join('')+(snippet.length>110?'…':''):'';
}

export function originalWords(text) {
  // Quote from the visible prose. A nested citation or media reference
  // cannot supply text or a link to another card.
  const words=text.split(/\r?\n/).filter(line=>!line.trimStart().startsWith('>'))
    .map(line=>readableLine(line,true).replace(/(?:https?:\/\/|ipfs:\/\/|#journal\/post\/)\S+/gu,' ')
      .replace(/\s+/gu,' ').trim()).filter(Boolean).join(' ');
  if([...words].length<=142)return words;
  const lead=[...words].slice(0,141).join('');
  const breakAt=lead.lastIndexOf(' ');
  let end=breakAt>=90?breakAt:lead.length;
  // Preserve a whole grapheme if the runtime can segment the text.
  if(typeof Intl.Segmenter==='function'){
    const next=new Intl.Segmenter('und',{granularity:'grapheme'}).segment(words).containing(end);
    if(next)end=next.index;
  }
  return words.slice(0,end).trimEnd()+'…';
}

export async function showOrigins(entries,sql) {
  if(!Array.isArray(entries)||entries.length>26)return;
  const need=new Map(),seen=new Set();
  for(const p of entries){
    if(!p||p.removed||!Number.isSafeInteger(p.id)||p.id<1)continue;
    const list=[];
    // Only the recorded parent can supply the reply card. Neither
    // typed text nor a quotation makes a post into a reply.
    if(Number.isSafeInteger(p.parent)&&p.parent>0&&p.parent<p.id){
      list.push({parent:true,id:p.parent});
      seen.add(p.parent);
    }
    if(typeof p.body==='string'&&p.body.includes(' · #journal/post/')){
      let citations=0;
      const lines=p.body.split('\n');
      for(const [i,line] of lines.entries()){
        const ref=quotedLine(line);
        if(!ref||ref.id>=p.id)continue;
        list.push({i,...ref,next:lines[i+1]});
        seen.add(ref.id);
        if(++citations===3)break;
      }
    }
    if(list.length)need.set(p,list);
  }
  if(!seen.size)return;
  // At most 26 notes, 3 quotations and their parent each. Use the
  // existing 78-parameter ceiling per read. Deduplicate shared sources.
  const ids=[...seen],originals=new Map();
  if(ids.length>104)return;
  for(let i=0;i<ids.length;i+=78){
    const batch=ids.slice(i,i+78);
    try{
      const found=await sql('SELECT n.id,n.body,n.board,n.photo_labels,h.name FROM notes n '+
        'JOIN hunters h ON h.id=n.author WHERE n.removed=0 AND n.id IN ('+
        batch.map(()=>'?').join(',')+')',...batch).all();
      for(const p of found.results){
        if(p&&!p.removed&&batch.includes(p.id)&&typeof p.name==='string'&&/^[a-z0-9]{2,24}$/.test(p.name)&&
           typeof p.body==='string'&&typeof p.board==='string')originals.set(p.id,p);
      }
    }catch{
      // Keep verified cards from any other batch. Plain number links
      // still work, and no stale preview is substituted.
    }
  }
  for(const [p,list] of need){
    for(const {i,id,who,next,parent} of list){
      const origin=originals.get(id);
      if(!origin||(!parent&&origin.name!==who)||origin.board!==p.board)continue;
      const preview={id,name:origin.name,words:originalWords(origin.body)};
      if(!parent){
        preview.line=i;
        if(next&&next===readingCopy(origin.body))preview.legacy=true;
      }
      let images;
      try{images=JSON.parse(origin.photo_labels);}catch{/* text only */}
      if(Array.isArray(images)&&images.length<=4){
        const slot=images.findIndex(m=>typeof m==='string'||(m?.version===1&&m.kind==='jpg'&&typeof m.alt==='string'));
        if(slot!==-1){
          const item=images[slot];
          preview.photo={slot,alt:typeof item==='string'?item:item.alt};
        }
      }
      if(parent)p.inReplyTo=preview;
      else (p.origins??=[]).push(preview);
    }
  }
}

function replace(source,before,after){
  if(!before||source.split(before).length!==2)throw Error('Review Journal input near '+before.slice(0,68));
  return source.replace(before,()=>after);
}

export function profileReads(source) {
  const patch=(a,b)=>{source=replace(source,a,b)};
  patch("const q = url.searchParams, board = q.get('board'), profile = q.get('profile');",
    "const q = url.searchParams, board = q.get('board'), mine = q.has('mine');\n"+
    "      if (mine && (q.getAll('mine').length!==1 || q.get('mine')!=='1' ||\n"+
    "          [...q.keys()].some(key=>key!=='mine' && key!=='before'))) return fail('Unknown selection.');\n"+
    "      const profile = mine ? me?.name : q.get('profile');\n"+
    "      if (mine && !me) return reply({signedIn:Boolean(user),me:null,author:null,focus:null,posts:[],more:false});");
  patch('      const fields = "SELECT n.id,n.body,',
    "      if (mine && (author?.id!==viewer || author?.name!==me.name)) return fail('Refresh your profile first.',409);\n"+
    '      const fields = "SELECT n.id,n.body,');
  patch('      return reply({signedIn:Boolean(user),me:me || null,author,focus:focus ? entry(focus) : null,posts:result.results.slice(0,25).map(entry),more});',[
    ...[quotedLine,readableLine,readingCopy,originalWords,showOrigins].map(f=>f.toString().split('\n').map(line=>'      '+line).join('\n')),
    '      const posts=result.results.slice(0,25).map(entry),opening=focus?entry(focus):null;',
    '      if (fresh && request.headers.has("X-CAW-View")) {',
    '        // In a profile query non-authored rows can only come from its',
    '        // reCAW clause. The viewing member and the profile may differ.',
    '        if(author)for(const p of posts)if(p.author!==author.id && p.shares>0)p.resharedBy=author.id;',
    '        await showOrigins([opening,...posts],sql);',
    '      }',
    '      return reply({signedIn:Boolean(user),me:me || null,author,focus:opening,posts,more});'
  ].join('\n'));
  return source;
}

// Only the source article ID and the displayed writer go in the editor.
// A citation never copies another author's text, attachment or translation.
export function cite(input,article,draft) {
  if(!input||!article)return;
  const name=article.querySelector('.by a bdi')?.textContent;
  const id=article.dataset.note;
  if(!/^@[a-z0-9]{2,24}$/.test(name)||!/^[1-9][0-9]{0,14}$/.test(id))return;
  const quote='> '+name+' · #journal/post/'+id+'\n';
  const before=input.value;
  // Match full lines only. Do not normalize a writer's text or their old drafts.
  if(!before.split('\n').includes(quote.slice(0,-1))){
    input.setRangeText((before&&!before.endsWith('\n')?'\n':'')+quote,before.length,before.length,'end');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    if(draft && before==='' && draft.photos.length===0 && draft.body===quote)draft.autoQuote=quote;
  }
  input.focus({preventScroll:true});
}

export function cancelCitation(input,draft) {
  if(!draft?.autoQuote || draft.photos.length || draft.body!==draft.autoQuote ||
      input.value!==draft.autoQuote)return;
  delete draft.autoQuote;
  input.value='';
  input.dispatchEvent(new Event('input',{bubbles:true}));
}

// Work only from the public rows in this view. A pasted number cannot trigger
// a fetch, supply a nested quote or turn a translated version into the source.
export function draftCitations(body,shown){
  const refs=new Map();
  if(body.length>840)return refs;
  for(const line of body.split('\n')){
    const ref=quotedLine(line);
    if(!ref||refs.has(ref.id))continue;
    const post=shown.get(String(ref.id));
    if(post && !post.removed && post.id===ref.id && post.name===ref.who &&
       typeof post.body==='string')refs.set(ref.id,post);
  }
  return refs;
}

function quoteDesk(input,shown){
  if(input.id!=='ink'||!shown)return;
  const citations=element('div','quoted-draft');
  citations.hidden=true;
  input.before(citations);
  const parent=input.parentElement.querySelector('.thread-target');
  const parentID=parent?.dataset.target;
  const label=element('span','quoted-label','watch.quote');
  const base=input.getAttribute('aria-describedby')||'';
  let last='';
  function sync(){
    const refs=draftCitations(input.value,shown);
    const key=Array.from(refs.keys()).join('/');
    if(key===last)return;
    last=key;
    label.remove();
    citations.replaceChildren();
    for(const post of refs.values()){
      // A reply to the quoted post already has its own context card.
      if(String(post.id)===parentID){
        parent.querySelector('.folio-citation').append(label);
        continue;
      }
      const card=originCard({id:post.id,name:post.name,words:originalWords(post.body)},'','editor');
      card.classList.remove('thread-target');
      card.classList.add('draft-origin');
      card.querySelector('.thread-arrow').textContent='❝';
      bind(card.querySelector('.thread-count-label'),'watch.quote');
      citations.append(card);
    }
    citations.hidden=!citations.childElementCount;
    citations.id='ink-quotations';
    citations.tabIndex=citations.hidden?-1:0;
    input.setAttribute('aria-describedby',citations.hidden?base:(citations.id+' '+base).trim());
  }
  input.addEventListener('input',sync);
  sync();
}

function replyContext(){
  // Keep only the displayed root's public reference and original words.
  // When the root leaves the page no editor can retrieve its context.
  const active=new WeakMap();
  const valid=id=>Number.isSafeInteger(id)&&id>0;
  const named=s=>typeof s==='string'&&/^[a-z0-9]{2,24}$/.test(s);
  function attachThread(row,post,focus){
    if(post.removed||!valid(post.id)||row.dataset.note!==String(post.id))return;
    if(focus&&focus.id===post.id&&!focus.removed&&named(post.name)&&typeof post.body==='string'){
      const slot=Array.isArray(post.photos)?post.photos.findIndex((alt,i)=>
        i<4&&typeof alt==='string'&&(!post.media?.[i]||post.media[i].kind==='jpg')):-1;
      active.set(row,{id:post.id,name:post.name,words:post.body,
        photo:slot<0?null:{slot,alt:post.photos[slot]}});
    }
    const info=post.inReplyTo;
    const source=row.querySelector('.note-source');
    if(!source||!valid(post.parent)||post.parent>=post.id||!info||info.id!==post.parent||
       !named(info.name)||typeof info.words!=='string'||row.dataset.parent!==String(info.id))return;
    const link=source.querySelector('a[href="#journal/post/'+post.parent+'"]');
    if(!link)return;
    // If the writer quoted their own reply target, its card already
    // exists in the body. Keep an attribution but avoid a second preview.
    const duplicate=Array.from(row.querySelectorAll('.note-copy a.folio-card')).some(a=>
      a.getAttribute('href')==='#journal/post/'+post.parent);
    const context=originCard(duplicate?{id:info.id,name:info.name}:info,'','reply');
    if(duplicate){
      const label=context.querySelector('.folio-citation');
      link.replaceChildren(...label.childNodes);
      link.classList.add('thread-credit');
    }else{
      source.after(context);
      link.remove();
    }
  }
  function explain(input){
    const found=/^#journal\/post\/([1-9]\d{0,14})$/.exec(location.hash);
    if(!found||!input.matches('#ink,#lf-draft')||input.parentElement?.querySelector('.thread-target'))return;
    const row=document.querySelector('.commons .reading-column>article.note[data-note="'+found[1]+'"]');
    const info=row&&active.get(row);
    if(!info||String(info.id)!==found[1])return;
    const card=originCard(info,'','editor');
    card.id=input.id+'-context';
    card.dataset.target=String(info.id);
    card.tabIndex=0;
    card.setAttribute('aria-label',say('post.to',{name:info.name}));
    input.setAttribute('data-hint','lf.respond');
    input.placeholder=say('lf.respond');
    const described=input.getAttribute('aria-describedby');
    input.setAttribute('aria-describedby',card.id+(described?' '+described:''));
    input.before(card);
  }
  return {attachThread,explain};
}

function originCard(info,copy,mode='quote') {
  const group=element('span','folio-origin');
  const card=element(mode==='editor'?'span':'a','folio-card'),head=element('span','folio-citation');
  const who=element('bdi'),number=element('bdi');
  who.textContent='@'+info.name;
  number.textContent='#'+info.id;
  who.dir=number.dir='ltr';
  if(mode!=='quote'){
    group.classList.add('thread-piece',mode==='editor'?'thread-target':'thread-origin');
    group.translate=false;
    const arrow=element('span','thread-arrow');
    arrow.textContent='↩';
    arrow.setAttribute('aria-hidden','true');
    head.append(arrow,element('span','thread-count-label','feed.older'));
    if(mode==='editor')group.setAttribute('role','group');
  }
  head.append(who,number);
  if(mode!=='editor')card.href='#journal/post/'+info.id;
  card.append(head);
  if(typeof info.words==='string'&&info.words.trim()){
    const words=element('span','folio-words');
    words.dir='auto';
    words.textContent=info.words;
    card.append(words);
  }
  const photo=info.photo;
  if(photo&&Number.isInteger(photo.slot)&&photo.slot>=0&&photo.slot<4){
    const image=element('img','folio-still');
    image.loading='lazy';
    image.decoding='async';
    image.referrerPolicy='no-referrer';
    image.alt=typeof photo.alt==='string'?photo.alt:'';
    image.addEventListener('error',()=>{image.remove();card.classList.remove('has-still')},{once:true});
    image.src='/api/photo/'+info.id+'/'+photo.slot;
    card.classList.add('has-still');
    card.append(image);
  }
  group.append(card);
  if(copy){
    // Older clients stored an excerpt in the citing post. Keep those exact
    // original characters available without making a second chain of links.
    const saved=element('span','folio-verbatim');
    const reveal=button('folio.saved','folio-show-source');
    const raw=element('span','folio-excerpt');
    raw.textContent=copy;
    raw.dir='auto';
    raw.hidden=true;
    reveal.setAttribute('aria-expanded','false');
    reveal.onclick=()=>{
      raw.hidden=!raw.hidden;
      reveal.setAttribute('aria-expanded',String(!raw.hidden));
      bind(reveal,raw.hidden?'folio.saved':'watch.hide');
    };
    saved.append(reveal,raw);
    group.append(saved);
  }
  return group;
}

export function profileReader(source){
  const patch=(a,b)=>{source=replace(source,a,b)};
  const region=(a,b,text)=>{
    const i=source.indexOf(a),j=source.indexOf(b,i+1);
    if(i<0||j<=i)throw Error(a);
    patch(source.slice(i,j),text);
  };
  region('  function cite(input,article) {','  // Public drafts are ephemeral',
    [cite,cancelCitation,readableLine,originalWords,draftCitations,quoteDesk].map(f=>f.toString()).join('\n')+'\n');
  patch("deskTools.cite(root.querySelector('#ink'),article);","deskTools.cite(root.querySelector('#ink'),article,draft());");
  patch("if (event.target.id==='ink') draft().body=event.target.value;",
    "if (event.target.id==='ink') {delete draft().autoQuote; draft().body=event.target.value;}");
  patch('if(pen)deskTools.toolbar(pen);',[
    'if(pen){',
    '        deskTools.toolbar(pen,mediaByID);',
    "        pen.addEventListener('caw:cancel-quote',()=>{",
    '          if(current() && state.me && !busy && !preparing && !paused)',
    '            deskTools.cancelCitation(pen,drafts.get(draftKey()));',
    '        });',
    '      }'
  ].join('\n'));
  patch('  function rich(target,value,preview=false) {',
    [quotedLine,originCard].map(f=>f.toString()).join('\n')+'\n  function rich(target,value,preview=false,post=null) {');
  patch("    for(const [i,line] of sections.entries()){",[
    '    let skip=-1;',
    '    for(const [i,line] of sections.entries()){',
    '      if(i===skip)continue;',
  ].join('\n'));
  patch("      const quote=line.startsWith('> '),first=",[
    '      const ref=!preview && post && quotedLine(line);',
    '      if(ref && ref.id<post.id && Array.isArray(post.origins)){',
    '        const info=post.origins.find(o=>o?.id===ref.id && o.name===ref.who && o.line===i);',
    '        if(info){',
    "          const copy=info.legacy===true && sections[i+1]?.startsWith('> ') ? sections[i+1] : '';",
    '          if(copy)skip=i+1;',
    '          target.append(originCard(info,copy));',
    '          continue;',
    '        }',
    '      }',
    "      const quote=line.startsWith('> '),first="
  ].join('\n'));
  patch("    const edit = !board && view === 'profile';",
    "    const personal = !board && view==='profile';\n    let edit=personal;");
  patch("    if (board) params.set('board',board);",[
    "    const historyView=()=>params.has('profile')||params.has('mine');",
    "    if (personal) {",
    "      if(path==='journal/profile/edit') params.set('before','1');",
    "      else params.set('mine','1');",
    "    } else if (board) params.set('board',board);"
  ].join('\n'));
  patch('      if (edit) {\n        const h=', '      if (personal) {\n        const h=');
  patch("      const person = params.has('profile');","      const person = historyView();");
  patch("        if (params.has('profile') && author?.id===me.id","        if (historyView() && author?.id===me.id");
  patch("!params.has('profile')&&!state.focus?.removed","!historyView()&&!state.focus?.removed");
  patch('<h2 translate="no">@','<h2 translate="no" dir="ltr">@');
  patch('href="#journal/profile" data-msg="profile.edit"','href="#journal/profile/edit" class="folio-edit" data-msg="profile.edit"');
  patch("focus?'feed.replies':board?", "focus?'feed.replies':person && me && author?.id===me.id?'feed.mine':board?");
  patch("      if (older) return result.focus?.removed",[
    "      if (params.has('mine')) {",
    "        if (result.focus || (result.me ? (result.author?.id!==result.me.id || result.author?.name!==result.me.name) :",
    "             (result.author || result.posts?.length || result.more))) throw Error('Unknown selection.');",
    "        edit=!result.me;",
    "      }",
    "      if (params.has('profile') && result.author && result.author.name!==params.get('profile')) throw Error('Unknown selection.');",
    "      if (older) return result.focus?.removed"
  ].join('\n'));
  patch('      if (p.media?.some(Boolean))mediaByID.set(String(p.id),p);',[
    '      if (p.media?.some(Boolean)||p.origins?.length)mediaByID.set(String(p.id),p);',
    '      const person=state.author;',
    '      const shared=historyView() && person && person.id===p.resharedBy && person.id!==p.author &&',
    "        person.name!==p.name && /^[a-z0-9]{2,24}$/.test(person.name) && p.shares>0;",
    "      const credit=shared?'<div class=\"folio-reshare\"><span aria-hidden=\"true\">↻</span> '+",
    "        L('folio.reshared',{name:'@'+person.name})+'</div>':'';"
  ].join('\n'));
  patch('        <div class="by"><a href="', '        '+ '$' +'{credit}\n        <div class="by"><a href="');
  patch('          deskTools.rich(source,whole);','          deskTools.rich(source,whole,false,mediaByID.get(row.dataset.note));');
  patch("          if ([...whole].length>=218 || whole.split('\\n').length>=7) {",
    "          if (!source.querySelector('.folio-origin') && ([...whole].length>=218 || whole.split('\\n').length>=7)) {");
  // A reply link opens a list. The separate composer control writes a reply.
  patch('<a href="'+'$'+'{link}" class="reply-link">'+'$'+"{L('feed.reply')} ",
    '<a href="'+'$'+'{link}" class="reply-link"><span class="thread-count-label" data-msg="feed.replies"></span> ');
  patch('data-hint="post.prompt" dir="auto">','data-hint="'+'$'+"{state.focus?'lf.respond':'post.prompt'}"+'" dir="auto">');
  patch("      if (p.media?.some(Boolean)||p.origins?.length)mediaByID.set(String(p.id),p);",
    "      if (!p.removed)mediaByID.set(String(p.id),p);");
  patch('  return {attachment,rich,toolbar,player,trayPhotos,cite,size,stopAll};',
    '  return {attachment,rich,toolbar,player,trayPhotos,cite,size,stopAll,attachThread,cancelCitation};');
  patch('        const record=mediaByID.get(row.dataset.note);',
    '        const record=mediaByID.get(row.dataset.note);\n        if(record)deskTools.attachThread(row,record,focus);');
  patch('  function toolbar(input){',
    replyContext.toString()+'\n  const {attachThread,explain}=replyContext();\n  function toolbar(input,shown){\n    explain(input);\n    quoteDesk(input,shown);');
  patch("      const quote=line.startsWith('> '),first=i===0&&!quote&&line.length>0&&line.length<=82&&sections.length>1&&sections.slice(1).join('').trim();",
    "      const quote=line.startsWith('> ');");
  patch("      const lineBody=first?element('strong','ink-title'):quote?element('span','folio-quote'):target;",
    "      const lineBody=quote?element('span','folio-quote'):target;");
  // Never suggest a transient render records what a person has read.
  region('  const readHere = new Set();','\n','');
  patch('    readHere.clear();\n','');
  patch('<article class="note" data-new data-note=','<article class="note" data-note=');
  region('          <button type="button" class="ink-seen"', '          $'+'{follow(p,p.author)}','');
  region("        const marker=row.querySelector('.ink-seen');","        const source=row.querySelector('.note-copy');",'');
  patch('              seen();\n','');
  region('        if (readHere.has(key)',"        row.querySelector('.reply-link').addEventListener('click',seen);",'');
  patch("        row.querySelector('.reply-link').addEventListener('click',seen);\n",'');
  return source;
}

export function closeQuote(source){
  source=replace(source,"    rows[index].dispatchEvent(new Event('caw:seen'));\n",'');
  return replace(source,'    active = null;\n    if (sheet.open) sheet.close();',
    "    if(restore && last.kind==='compose')sheet.querySelector('#ink')?.dispatchEvent(new Event('caw:cancel-quote'));\n"+
    '    active = null;\n    if (sheet.open) sheet.close();');
}

// A translated reading changes text nodes, never attributes or markup.
// Keep links, buttons, code, quote boundaries, blank lines and image captions.
// Save references in the existing per-note WeakMap so switching languages
// always reads the source, even if a late model result arrives out of order.
export function prose(source){
  const walker=document.createTreeWalker(source,NodeFilter.SHOW_TEXT);
  const rows=[],phrases=[];
  let node;
  while((node=walker.nextNode())){
    const p=node.parentElement;
    if(!p || p.closest('button,code,bdi,.folio-verbatim,[data-msg],.folio-citation') ||
       (p.closest('a')&&!p.closest('.folio-words')))continue;
    const saved=node.data;
    const parts=saved.split(/(\r\n?|\n|(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|[@#][\p{L}\p{M}\p{N}_-]+)/giu);
    const before=phrases.length;
    for(let n=0;n<parts.length;n+=2){
      const line=parts[n];
      if(!/\p{L}/u.test(line))continue;
      const text=line.trim(),start=line.indexOf(text);
      parts[n]={i:phrases.length,head:line.slice(0,start),tail:line.slice(start+text.length)};
      phrases.push(text);
    }
    if(phrases.length>before)rows.push({node,saved,parts});
  }
  const originalLanguage=source.getAttribute('lang');
  const restore=()=>{
    for(const row of rows)if(row.node.data!==row.saved)row.node.data=row.saved;
    if(originalLanguage===null)source.removeAttribute('lang');else source.lang=originalLanguage;
    source.classList.remove('r-prose');
  };
  function apply(values,lang) {
    if(!Array.isArray(values)||values.length!==phrases.length||
       values.some(v=>typeof v!=='string'||!v.trim()||/[\r\n\u0000]/u.test(v))||
       values.join('').length>4800 || rows.some(r=>!source.contains(r.node)))return false;
    for(const row of rows)row.node.data=row.parts.map(p=>typeof p==='string'?p:p.head+values[p.i]+p.tail).join('');
    source.lang=lang;
    source.classList.add('r-prose');
    return true;
  }
  return {phrases,apply,restore};
}

export function translateProse(source){
  const patch=(a,b)=>{source=replace(source,a,b)};
  patch('// Keep the original interactive post unchanged. A translation is always isolated\n// plain text, never a new rich link or a source for copying, quoting or replying.',
    '// Only rendered prose goes to a local model. The original owns every link.\n'+prose.toString());
  patch('  const original=data.text,target=ui.language,prior=data.box;',[
    '  const plan=data.prose??=prose(source);',
    '  plan.restore();',
    "  const {phrases}=plan,original=phrases.join('\\n'),target=ui.language,prior=data.box;"
  ].join('\n'));
  const i=source.indexOf("  const result=el('p','r-output');");
  const j=source.indexOf("  function choice(reason,",i+1);
  if(i<0||j<=i)throw Error('Translation controls missing');
  patch(source.slice(i,j),[
    '  function publish(values){',
    '    if(!active())return;',
    '    if(!values.some((x,k)=>x!==phrases[k]))return ignore();',
    "    if(!plan.apply(values,target))return choice(t('notReady'));",
    "    const btn=field('button','original');",
    "    let showing=true;btn.type='button';btn.setAttribute('aria-pressed','false');",
    '    btn.onclick=()=>{',
    '      if(!active())return;',
    '      if(showing)plan.restore();else if(!plan.apply(values,target))return;',
    '      showing=!showing;',
    "      ui.bind(btn,showing?'r.original':'r.translated');",
    "      btn.setAttribute('aria-pressed',String(!showing));",
    '    };',
    "    box.replaceChildren(field('small','globe.translated'),btn);",
    '  }',
    ''
  ].join('\n'));
  patch("  if(!automatic&&!once){choice(t('translateNow'));return}",[
    '  if(!phrases.length)return ignore();',
    "  if(!automatic&&!once){choice(t('translateNow'));return}"
  ].join('\n'));
  patch("  const key=target+'\\n'+(manualFrom||'')+'\\n'+original;",
    '  const key=JSON.stringify([target,manualFrom||"",phrases]);');
  patch("  const quick=offline(original,target,manualFrom);\n  if(quick!==null){\n    if(quick===original)ignore();else publish(quick);\n    return;\n  }",[
    '  const quick=phrases.map(chunk=>offline(chunk,target,manualFrom));',
    '  if(quick.every(clean))return publish(quick);',
    "  if(phrases.length>48)return choice(t('notReady'));"
  ].join('\n'));
  patch("      const result=await translator.translate(original,options);\n      if(!active())return;\n      if(clean(result))remember(key,result);else return choice(t('notReady'),from);",[
    '      const result=[];',
    '      let total=0;',
    '      for(const chunk of phrases){',
    '        const next=await translator.translate(chunk,options);',
    '        if(!active())return;',
    "        if(!clean(next)||/[\\r\\n\\u0000]/u.test(next)||(total+=next.length)>4800)return choice(t('notReady'),from);",
    '        result.push(next.trim());',
    '      }',
    '      remember(key,result);'
  ].join('\n'));
  return source;
}
