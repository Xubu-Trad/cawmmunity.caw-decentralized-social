// Keep each original script separate. Cross-site links and helpers remain
// available. Never start an editor, request identity or start animation if
// the preceding language script failed or its navigation was interrupted.
import assert from 'node:assert/strict';
export const dependents=Object.freeze([
  "i-tools.js",
  "i-veil.js",
  "i-scenes.js",
  "i-social.js",
  "i-intro.js",
  "i-journal.js",
  "i-motion.js",
  "edition.js",
  "reading.js"
]);
const draft={
  "en": "This page didn’t finish loading. You’re still a guest.",
  "ja": "ページの読み込みが完了しませんでした。引き続きゲストとして閲覧しています。",
  "es": "La página no terminó de cargarse. Sigues en modo de invitado.",
  "fa": "بارگذاری صفحه کامل نشد. هنوز مهمان هستید.",
  "ar": "لم يكتمل تحميل الصفحة. ما زلت تتصفح كضيف.",
  "zh-Hans": "页面未能加载完成。您仍是访客。",
  "zh-Hant": "頁面未能載入完成。您仍是訪客。",
  "ko": "페이지를 다 불러오지 못했습니다. 아직 게스트 상태입니다.",
  "ru": "Страница загрузилась не полностью. Вы по-прежнему гость.",
  "tr": "Sayfa tam olarak yüklenemedi. Hâlâ misafir olarak geziniyorsunuz.",
  "pt": "A página não terminou de carregar. Você continua como visitante.",
  "fr": "Le chargement de la page a été interrompu. Vous êtes toujours en mode invité.",
  "de": "Die Seite wurde nicht vollständig geladen. Du bist weiterhin als Gast hier.",
  "it": "La pagina non è stata caricata del tutto. Sei ancora in modalità ospite.",
  "hi": "पेज पूरी तरह लोड नहीं हुआ। आप अभी भी अतिथि हैं।",
  "ur": "صفحہ مکمل طور پر لوڈ نہیں ہوا۔ آپ ابھی بھی مہمان ہیں۔",
  "bn": "পাতাটি পুরোপুরি লোড হয়নি। আপনি এখনও অতিথি হিসেবে আছেন।",
  "id": "Halaman belum selesai dimuat. Anda masih berstatus tamu.",
  "vi": "Trang chưa tải xong. Bạn vẫn đang xem với tư cách khách.",
  "th": "โหลดหน้าเว็บไม่สมบูรณ์ คุณยังคงเป็นผู้เยี่ยมชม",
  "fil": "Hindi natapos ang pag-load ng pahina. Bisita ka pa rin.",
  "uk": "Сторінка завантажилася не повністю. Ви й далі в гостьовому режимі.",
  "nl": "De pagina is niet volledig geladen. Je bent nog steeds te gast.",
  "pl": "Strona nie załadowała się w całości. Nadal korzystasz z niej jako gość.",
  "el": "Η φόρτωση της σελίδας δεν ολοκληρώθηκε. Παραμένετε σε λειτουργία επισκέπτη.",
  "he": "טעינת הדף לא הושלמה. מצב אורח עדיין פעיל.",
  "ro": "Pagina nu s-a încărcat complet. Navighezi în continuare ca vizitator.",
  "ms": "Halaman tidak dimuatkan sepenuhnya. Anda masih melayari sebagai tetamu.",
  "sw": "Ukurasa haukupakuliwa kikamilifu. Bado wewe ni mgeni."
};
const ready="typeof window.cawLanguage?.message==='function' && typeof window.cawLanguage?.bind==='function'";
function change(text,old,next){
  assert.equal(text.split(old).length,2,'Expected one script entry');
  return text.replace(old,()=>next);
}

// Compile the existing Refresh and Draft labels into a small backup.
// The unavailable catalog must never need to run for this view to work.
function fallback(messages) {
  const catalog=JSON.parse(messages.split('\n').find(s=>s.startsWith('const messages = ')).slice(17,-1));
  assert.deepEqual(Object.keys(catalog).sort(),Object.keys(draft).sort());
  const labels={};
  for(const [k,text] of Object.entries(draft)){
    const action=catalog[k]['feed.refresh'], marker=catalog[k]['globe.smallDraft'];
    assert(typeof action==='string'&&action.trim()&&typeof marker==='string'&&marker.trim(),k);
    labels[k]=[text,action,k==='en'?'':marker];
  }
  return `
  const words=${JSON.stringify(labels)};
  const target=new URL(location.href);
  target.searchParams.delete('journal-entry');
  let saved;
  try { saved=localStorage.getItem('caw.language.v1'); } catch {}
  const carried=/^#~([a-zA-Z-]{2,12})\\//.exec(target.hash)?.[1];
  const code=[carried,saved,'en'].find(k=>typeof k==='string'&&Object.hasOwn(words,k));
  const [text,action,marker]=words[code];
  const html=document.documentElement;
  html.lang=code;
  html.dir=['ar','fa','ur','he'].includes(code)?'rtl':'ltr';
  const root=document.createElement('main');
  root.className='load-recovery';
  const region=document.createElement('section');
  const brand=document.createElement('span');
  brand.textContent=document.body.dataset.entrance==='tech'?'CAWMMUNITY.tech':'CAWMMUNITY.codes';
  brand.dir='ltr';
  const title=document.createElement('h1');
  title.textContent=text;
  document.title=text;
  const link=document.createElement('button');
  link.textContent=action;
  link.type='button';
  link.addEventListener('click',()=>{
    if(target.href===location.href)location.reload();
    else location.replace(target.href);
  });
  region.append(brand);
  if(marker){
    const status=document.createElement('small');
    status.textContent=marker;
    region.append(status);
  }
  region.append(title,link);
  root.append(region);
  document.body.replaceChildren(root);
  link.focus({preventScroll:true});
  `;
}

const discard=`
  // A failed return cannot be resumed by reloading the same address.
  try {
    sessionStorage.removeItem('caw.journal.return.2');
    sessionStorage.removeItem('caw.journal.choice.1');
  } catch {}
  const clean=new URL(location.href);
  if(clean.searchParams.has('journal-entry')){
    clean.searchParams.delete('journal-entry');
    try { history.replaceState(null,'',clean.href); } catch {}
  }
`;

export function guard(name,text,messages){
  assert(dependents.includes(name));
  if(name==='i-tools.js'){
    return change(text,'\ngallery();\n','\nif ('+ready+') {\ngallery();\n')+'\n}\n';
  }
  if(name==='i-journal.js'){
    return change(text,"if (typeof document !== 'undefined') mountJournal",
      "if (typeof document !== 'undefined' && "+ready+") mountJournal");
  }
  const prefix=name==='reading.js'?'(()=>{\n"use strict";':
    name==='edition.js'?"(()=>{\n  'use strict';":
    name==='i-veil.js'?"(() => {\n  'use strict';":'(() => {';
  const at=text.indexOf(prefix);
  assert(at>=0&&at<450,name);
  const extra=(name==='i-social.js'||name==='reading.js'?discard:'')+
    (name==='reading.js'?fallback(messages):'');
  return text.slice(0,at+prefix.length)+'\n  if (!('+ready+')) {'+extra+'return;}'+text.slice(at+prefix.length);
}
