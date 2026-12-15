const captions = {
  title:['Review the wording','表現を確認する','بازبینی متن','Revisar el texto'],
  intro:['Compare the draft with the English source. Start with the questions about cost, control and privacy. Feedback here is voluntary and does not approve publication.',
    '英語の原文と翻訳案を読み比べてください。まずは費用、管理権、プライバシーに関する項目から確認できます。ご意見は任意で、公開の承認にはなりません。',
    'پیش‌نویس را با متن انگلیسی مقایسه کنید. از هزینه‌ها، اختیار حساب و حریم خصوصی شروع کنید. بازخورد شما داوطلبانه است و مجوز انتشار به شمار نمی‌رود.',
    'Compara el borrador con el original en inglés. Empieza por los costos, el control de la cuenta y la privacidad. Participar es voluntario. Tus comentarios no autorizan la publicación.'],
  source:['Version and fingerprints','版とハッシュ値','نسخه و هش‌ها','Versión y huellas digitales'],
  find:['Find words or an ID','語句や ID を検索','جست‌وجوی واژه یا شناسه','Buscar texto o un identificador'],
  section:['Selection','表示する項目','بخش','Sección'],
  focus:['Start here','最初に確認する項目','از اینجا شروع کنید','Para empezar'],
  all:['All entries','全項目','همهٔ موارد','Todos los textos'],
  next:['Next','次へ','بعدی','Siguiente'],
  prev:['Previous','前へ','قبلی','Anterior'],
  change:['Proposed wording','修正案','متن پیشنهادی','Texto propuesto'],
  reason:['Reason or question','理由や質問','دلیل یا پرسش','Motivo o pregunta'],
  hint:['Keep placeholders like {amount}. You can ask a question without suggesting new wording.',
    '{amount} のような差し込み項目は残してください。修正案がなくても質問できます。',
    'عبارت‌هایی مانند {amount} را نگه دارید. می‌توانید بدون پیشنهاد متن جدید پرسش خود را بنویسید.',
    'Conserva los marcadores como {amount}. Puedes hacer una pregunta sin proponer otro texto.'],
  keep:['Save to my list','一覧に追加・更新','ذخیره در فهرست من','Guardar en mi lista'],
  empty:['No matching text.','該当する項目はありません。','متنی پیدا نشد.','No se encontraron resultados.'],
  notes:['My comments','自分のコメント','یادداشت‌های من','Mis comentarios'],
  privacy:['This page sends nothing. Save your list before closing. Only saved comments are included in the download. Omit private details, wallet information and recovery codes.',
    'このページから送信される情報はありません。閉じる前に一覧をダウンロードしてください。ファイルに含まれるのは一覧の項目だけです。個人情報、ウォレットの情報、復旧コードは書かないでください。',
    'این صفحه چیزی ارسال نمی‌کند. پیش از بستن صفحه فهرست را دانلود کنید. فقط یادداشت‌هایی که به فهرست افزوده‌اید در فایل می‌آید. اطلاعات شخصی، مشخصات کیف پول یا کد بازیابی را ننویسید.',
    'Esta página no envía datos. Descarga tu lista antes de cerrar la página. El archivo solo incluye los comentarios guardados. No escribas datos privados, datos de la billetera ni códigos de recuperación.'],
  download:['Download comments','一覧をダウンロード','دانلود یادداشت‌ها','Descargar comentarios'],
  remove:['Remove','削除','حذف','Quitar'],
  invalid:['Add a reason. If you propose wording, keep all placeholders and use plain text.',
    '理由を入力してください。修正案は差し込み項目を変えず、プレーンテキストで入力してください。',
    'دلیل را بنویسید. برای متن پیشنهادی از متن ساده استفاده کنید و جای‌نگهدارها را تغییر ندهید.',
    'Añade un motivo. Para sugerir cambios, usa texto sin formato y conserva todos los marcadores.'],
  unsaved:['Keep editing or download your list before leaving.', '閉じる前に一覧を保存できます。','پیش از خروج، فهرست را دانلود کنید.','Antes de salir puedes descargar tu lista.']
};
const $=id=>document.getElementById(id);
const languages=['en','ja','fa','es'];
const source=pack.base.en;
const keys=Object.keys(source);
const button=(label,action)=>{
  const b=document.createElement('button');
  b.type='button';b.textContent=label;b.onclick=action;
  return b;
};
const option=(value,text)=>{
  const el=document.createElement('option');
  el.value=value;el.textContent=text;
  $('scope').append(el);
};
const fields=s=>s.match(/\{[a-zA-Z]\w*\}/g)?.sort().join('|')||'';
const plain=s=>!/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u200e\u200f\u061c\u200b\ufeff]/u.test(s);
const notes=new Map(),writing=new Map();
let lang='',ids=[],position=0,changed=false;
const key=()=>ids[position];
const address=()=>lang+'/'+key();
const caption=k=>captions[k][languages.indexOf(lang)];
const human=id=>pack.names.find(x=>x.id===id);
const count=n=>new Intl.NumberFormat(lang).format(n);
const formatId=(label,digest)=>{
  const line=document.createElement('code');
  line.textContent=label+' · '+digest;
  $('source').append(line);
};
formatId('Build SHA-256',pack.candidate);
formatId('Files SHA-256',pack.inventory);
for(const item of pack.names)formatId(item.id,item.sha256);

function draw(focus=false){
  $('row').hidden=!key();
  $('empty').hidden=!!key();
  $('prev').disabled=position===0;
  $('next').disabled=position+1>=ids.length;
  $('position').textContent=(key()?count(position+1):count(0))+' / '+count(ids.length);
  $('issue').textContent='';
  if(!key())return;
  $('key').textContent=key();
  $('original').textContent=source[key()];
  $('translation').hidden=lang==='en';
  $('native').textContent=human(lang).name;
  $('target').textContent=pack.base[lang][key()];
  const draft=writing.get(address())||notes.get(address());
  $('reason').value=draft?.reason||'';
  $('change').value=draft?.proposed||'';
  if(focus)$('key').focus();
}
function select(focus=false){
  const term=$('query').value.trim().normalize('NFC').toLowerCase();
  const section=$('scope').value;
  ids=(section==='focus'?pack.pinned:keys).filter(k=>
    (section==='all'||section==='focus'||k.startsWith(section+'.'))&&
    [k,source[k],pack.base[lang][k]].some(s=>s.toLowerCase().includes(term)));
  position=0;
  draw(focus);
}
function displayList(){
  $('list').replaceChildren();
  for(const [id,note] of notes){
    const li=document.createElement('li');
    const link=button(id,()=>{
      $('language').value=note.lang;
      localize();
      $('scope').value='all';$('query').value='';
      select();
      position=ids.indexOf(note.id);draw(true);
    });
    link.dir='ltr';
    const remove=button(caption('remove'),()=>{
      notes.delete(id);changed=true;
      displayList();draw();
      ($('list').querySelector('button')||$('language')).focus();
    });
    remove.setAttribute('aria-label',caption('remove')+' '+id);
    li.append(link,remove);
    $('list').append(li);
  }
  $('save').disabled=notes.size===0;
  $('status').textContent=caption('notes')+' · '+count(notes.size);
}
function localize(){
  const id=key(),selection=$('scope').value||'focus';
  lang=$('language').value;
  document.documentElement.lang=lang;
  document.documentElement.dir=human(lang).direction;
  document.title='CAW · '+caption('title');
  for(const item of document.querySelectorAll('[data-label]'))item.textContent=caption(item.dataset.label);
  document.querySelector('nav').setAttribute('aria-label',caption('section'));
  $('scope').replaceChildren();
  option('focus',caption('focus'));option('all',caption('all'));
  for(const prefix of new Set(keys.map(s=>s.split('.')[0])))option(prefix,prefix+' · '+count(keys.filter(k=>k.startsWith(prefix+'.')).length));
  $('scope').value=selection;
  select();
  if(id&&ids.includes(id)){position=ids.indexOf(id);draw();}
  displayList();
}
$('language').onchange=localize;
$('query').oninput=e=>{if(!e.isComposing)select();};
$('query').oncompositionend=()=>select();
$('scope').onchange=()=>select();
$('prev').onclick=()=>{if(position>0){position--;draw(true);}};
$('next').onclick=()=>{if(position+1<ids.length){position++;draw(true);}};
const form=()=>({proposed:$('change').value,reason:$('reason').value});
$('change').oninput=$('reason').oninput=()=>{
  const pair=form();
  writing.set(address(),pair);
  $('issue').textContent='';
};
$('keep').onclick=()=>{
  if(!key())return;
  const item=form(),text=pack.base[lang][key()];
  const proposed=item.proposed.trim(),reason=item.reason.trim();
  if(!reason||!plain(reason.replace(/[\r\n]/g,''))||
     (proposed&&(!plain(proposed)||fields(proposed)!==fields(text)||
       /[{}]/.test(proposed.replace(/\{[a-zA-Z]\w*\}/g,''))))){
    $('issue').textContent=caption('invalid');
    (reason?$('change'):$('reason')).focus();
    return;
  }
  notes.set(address(),{lang,id:key(),fingerprint:human(lang).sha256,
    original:source[key()],draft:text,proposed,reason});
  writing.delete(address());
  changed=true;displayList();
  if(position+1<ids.length)position++;
  draw(true);
};
$('save').onclick=()=>{
  if(!notes.size)return;
  const file=new Blob([JSON.stringify({schema:'caw-reading-feedback/1',
    candidate:pack.candidate,approval:false,items:[...notes.values()]},null,2)+'\n'],
    {type:'application/json'});
  const href=URL.createObjectURL(file);
  const a=document.createElement('a');
  a.href=href;a.download='caw-feedback-'+pack.candidate.slice(0,10)+'.json';
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
  changed=false;
};
window.addEventListener('beforeunload',e=>{
  if(changed||writing.size){e.preventDefault();e.returnValue=caption('unsaved');}
});
localize();
