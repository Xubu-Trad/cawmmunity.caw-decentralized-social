// A self-contained local page. No remote model, storage, sign-in or upload.
const by=id=>document.getElementById(id);
const book=draftBook(pack);
const forms=new Map(pack.languages.map(x=>[x.id,{saved:new Map(),drafts:new Map(),dirty:false}]));
const langs=by('language'),select=by('line'),editor=by('draft'),filter=by('query');
let lang='',key='',busy=false;
const current=()=>forms.get(lang);
const tell=(msg,error=false)=>{
  by('message').textContent=msg;
  by('message').dataset.error=String(error);
};
for(const {id,name,alias,direction} of pack.languages){
  const option=new Option(name+' · '+alias,id);
  option.lang=id;option.dir=direction;
  langs.add(option);
}
const order=[...new Set(['home.status','home.lead','feed.notice','privacy.public','privacy.identity',
  'globe.offlineRejected','review.adjust','globe.whoText',...book.keys])];
by('hash').textContent=pack.sourceSha256;
function update(){
  const m=current();
  by('count').textContent=m.saved.size+' of '+book.keys.length+' lines added';
  by('meter').value=m.saved.size;
  by('meter').max=book.keys.length;
  by('pending').textContent=m.drafts.size?m.drafts.size+' unfinished. Only added lines go in the file.':
    m.dirty?'Download to keep this work.':'Files stay on your device.';
  by('export').disabled=!m.saved.size || busy || m.drafts.size!==0;
  by('forget').disabled=!key||(!m.saved.has(key) && !m.drafts.has(key))||busy;
}
function show(id){
  key=id;
  const m=current();
  editor.lang=lang;
  editor.dir=pack.languages.find(l=>l.id===lang).direction;
  editor.disabled=!key || busy;
  by('add').disabled=!key || busy;
  by('reference').textContent=key?pack.source[key]:'No matching lines. Clear your search or choose a different filter.';
  by('key').textContent=key||'No match';
  by('keep').textContent=key?book.placeholders(pack.source[key])||'None':'';
  editor.value=m.drafts.get(key)??m.saved.get(key)??'';
  editor.removeAttribute('aria-invalid');
  update();
}
function refresh(preferred){
  const m=current(),q=filter.value.trim().toLowerCase(),what=by('part').value;
  const list=order.filter(k=>{
    const added=m.saved.has(k);
    return (!q||(k+' '+pack.source[k]+' '+(m.saved.get(k)||'')).toLowerCase().includes(q)) &&
      (what==='all'||(what==='open'&&!added)||(what==='done'&&added)||(what==='editing'&&m.drafts.has(k)));
  });
  const options=document.createDocumentFragment();
  for(const k of list){
    options.append(new Option((m.saved.has(k)?'✓ ':'')+k,k));
  }
  select.replaceChildren(options);
  select.disabled=!list.length || busy;
  if(preferred && list.includes(preferred))select.value=preferred;
  show(select.value);
}
function chooseLanguage(){
  lang=langs.value;
  by('part').value='all';filter.value='';
  by('locale').textContent=pack.languages.find(x=>x.id===lang).name;
  by('locale').lang=lang;
  refresh(key);
  tell('');
}
langs.onchange=chooseLanguage;
filter.oninput=by('part').onchange=()=>{refresh(key);tell('')};
select.onchange=()=>{show(select.value);tell('')};
editor.oninput=()=>{
  const m=current();
  if(editor.value===(m.saved.get(key)??''))m.drafts.delete(key);
  else m.drafts.set(key,editor.value);
  editor.removeAttribute('aria-invalid');tell('');update();
};
by('add').onclick=()=>{
  try{
    const m=current(),text=book.check(key,editor.value.trim().normalize('NFC'));
    const prior=key;
    m.saved.set(key,text);m.drafts.delete(key);m.dirty=true;
    refresh(prior);
    tell('Added '+prior+'. Review meaning, amounts and punctuation before sharing.');
  }catch(e){tell(e.message,true);editor.setAttribute('aria-invalid','true');editor.focus()}
};
by('forget').onclick=()=>{
  const m=current(),prior=key;
  if(m.drafts.delete(prior)){show(prior);tell('Unfinished edit discarded.');return}
  if(!confirm('Remove this suggestion from the current copy?'))return;
  if(m.saved.delete(prior))m.dirty=true;
  refresh(prior);tell('Removed '+prior+'. Previous downloads are unchanged.');
};
by('next').onclick=()=>{
  const m=current(),i=order.indexOf(key)+1;
  const next=[...order.slice(i),...order.slice(0,i)].find(k=>!m.saved.has(k));
  if(!next){tell('All lines have entries. A full draft still needs independent review.');return}
  by('part').value='all';filter.value='';refresh(next);tell('');editor.focus();
};
by('export').onclick=()=>{
  const m=current();
  if(busy||!m.saved.size||m.drafts.size)return;
  const raw=book.encode(lang,[...m.saved]);
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  link.href=url;link.download='caw-draft-'+lang+'-'+pack.candidate.slice(0,8)+'.json';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  m.dirty=false;
  tell('Check the file in Downloads. Nothing was sent. No translation has been approved.');
  update();
};
by('file').onchange=async()=>{
  const f=by('file').files[0];
  by('file').value='';
  if(!f||busy)return;
  const m=current();
  if(m.drafts.size){tell('Finish or discard your edits first.',true);return}
  busy=true;by('work').disabled=true;
  try{
    if(f.size>8388608)throw Error('File too large.');
    const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());
    const joined=book.combine(lang,m.saved,raw);
    if(m.saved.size && joined.size!==m.saved.size)m.dirty=true;
    m.saved=joined;
    tell('Draft checked. '+joined.size+' lines in this copy.');
  }catch(e){
    tell(e instanceof TypeError?'A UTF-8 draft is required.':e.message,true);
  }finally{busy=false;by('work').disabled=false;refresh(key)}
};
addEventListener('beforeunload',e=>{
  if([...forms.values()].some(m=>m.dirty||m.drafts.size)){
    e.preventDefault();e.returnValue=true;
  }
});
chooseLanguage();
