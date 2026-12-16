// Public review pages. The input is exactly the same as the offline reader.
// No login, outside service, executable attachments or data from the Journal.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {catalogs,hash,read,sha} from '../reading/catalog.mjs';
import {pinned} from './priority.mjs';

const [directory,...extra]=process.argv.slice(2);
assert.ok(directory&&extra.length===0,'Expected a new directory');
const raw=read('candidate.json'), candidate=JSON.parse(raw);
const {base,register}=catalogs();
assert.equal(hash(register),candidate.catalogRegister);
assert.equal(candidate.release,'HOLD');
assert.equal(candidate.publicSigning,false);
assert.equal(candidate.deploy,false);
assert.equal(new Set(pinned).size,66);
assert.equal(pinned.length,66);
const names={en:'English',ja:'日本語',fa:'فارسی',es:'Español'};
const labels={
  en:[
    'Which parts of CAW can I use?',
    'Preview for review. The two public sites still have their own release decisions. The transfer text refers to a local trial. No wallet is needed.',
    'Send a public correction',
    'Include the short label above the sentence and your replacement text. Leave out addresses, account details, keys and private messages. Please flag anything that implies a payment is live or a board is private.',
    'Getting started and staying private','What can I use today?','What does the Ledger show?',
    'What changes when a name moves?','Fourteen open questions','Screenshots','English source'],
  ja:[
    'CAWで今できること',
    '確認用の日本語案です。両サイトでの公開はそれぞれ審査待ちです。譲渡の説明はローカル環境での試験を指します。ウォレットは不要です。',
    '公開の場で修正を提案する',
    '文の上にある識別子と修正案をお知らせください。アドレス、アカウント情報、秘密鍵、私信は記載しないでください。支払いが可能だと読める箇所や、掲示板が非公開だと思える箇所は特にご指摘ください。',
    '初めて使う方へ・プライバシー','今使える機能','台帳で確認できること',
    'ユーザー名を譲渡するとどうなる？','検討中の14項目','画面例','英語の原文'],
  fa:[
    'کدام بخش‌های CAW قابل استفاده‌اند؟',
    'این ترجمهٔ پیشنهادی برای بازبینی است. انتشار در هر یک از دو وب‌سایت به تأیید جداگانه نیاز دارد. توضیحات انتقال مربوط به آزمایش محلی است. برای خواندن به کیف پول نیازی ندارید.',
    'پیشنهاد اصلاح در گفت‌وگوی عمومی',
    'شناسهٔ بالای جمله و متن پیشنهادی را بنویسید. نشانی، اطلاعات حساب، کلید یا پیام خصوصی را نفرستید. اگر عبارتی این تصور را ایجاد می‌کند که پرداخت فعال است یا تابلویی خصوصی است، لطفاً آن را مشخص کنید.',
    'شروع کار و حریم خصوصی','امکانات فعلی','دفتر حساب چه چیزی را نشان می‌دهد؟',
    'با انتقال نام کاربری چه چیزی تغییر می‌کند؟','۱۴ پرسش باز','تصاویر','متن انگلیسی'],
  es:[
    '¿Qué partes de CAW puedo usar?',
    'Borrador para revisión. Cada sitio requiere su propia aprobación antes de publicarse. Las transferencias descritas corresponden a una prueba local. No necesitas una cartera.',
    'Proponer una corrección en público',
    'Indica el identificador que aparece sobre la frase y el texto que propones. Omite las direcciones, los datos de tu cuenta, las claves y los mensajes privados. Avísanos si parece que hay pagos activos o que algún tablón es privado.',
    'Primeros pasos y privacidad','¿Qué puedo usar hoy?','¿Qué muestra el libro de cuentas?',
    '¿Qué cambia cuando se transfiere un nombre?','Catorce preguntas abiertas','Capturas de pantalla','Original en inglés']
};
const bins=[[0,8],[10,31],[31,47],[9,10,47,52],[8,9,52,66]];
const order=bins.map(parts=>parts.length===2?pinned.slice(...parts):
  [...pinned.slice(...parts.slice(0,2)),...pinned.slice(...parts.slice(2))]);
assert.deepEqual(order.flat().sort(),[...pinned].sort());

const discussion='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/97';
const links=Object.entries(names).map(([id,title])=>'['+title+']('+id+'.md)').join(' · ');
function escape(s){
  assert.ok(typeof s==='string'&&s.length>0);
  assert.ok(!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s));
  // Keep the rendered sentence intact without making arbitrary links or mentions.
  return s.replace(/[&<>*_#@!\[\]`~|:\\]/g,c=>'&#'+c.charCodeAt(0)+';');
}
function text(lang,id){
  const dir=lang==='fa'?'rtl':'ltr';
  return '<p lang="'+lang+'" dir="'+dir+'">'+escape(base[lang][id])+'</p>';
}
mkdirSync(directory);
for(const [lang,l] of Object.entries(labels)){
  const result=['# '+l[0], links+' · ['+l[9]+'](../gallery/README.md)', '**'+l[1]+'**',
    '['+l[2]+']('+discussion+')',l[3],
    order.map((_,n)=>'['+l[n+4]+'](#part-'+(n+1)+')').join(' · ')];
  for(const [n,section] of order.entries()){
    result.push('<a name="part-'+(n+1)+'"></a>','## '+l[n+4]);
    for(const id of section){
      assert.match(id,/^[a-zA-Z0-9.-]+$/);
      result.push('`'+id+'`',text(lang,id));
      if(lang!=='en')result.push('<details><summary>'+l[10]+'</summary>\n\n'+text('en',id)+'\n\n</details>');
    }
    result.push('['+l[2]+']('+discussion+') · ['+l[9]+'](../gallery/README.md)');
  }
  result.push(links,'[SHA-256](../../reading/candidate.json) · `'+sha(raw)+'`');
  writeFileSync(join(directory,lang+'.md'),result.join('\n\n')+'\n',{flag:'wx'});
}
console.log(JSON.stringify({pages:Object.keys(labels),keys:pinned.length,candidate:sha(raw)}));
