import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {format} from './locale.mjs';

const utf8 = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const file = name => new URL(name,import.meta.url);
const sha = body => createHash('sha256').update(body).digest('hex');
export function json(bytes){
  const text = utf8.decode(bytes);
  const value = JSON.parse(text);
  // Round trip to reject duplicate names, invisible BOMs and ambiguous escapes.
  if (JSON.stringify(value,null,2)+'\n' !== text) throw Error('Noncanonical JSON');
  return value;
}
const load = path => json(readFileSync(file(path)));
const places = s => [...s.matchAll(/\{([a-zA-Z]\w*)\}/g)].map(m=>m[1]).sort();
const clean = s => s.replace(/\{[a-zA-Z]\w*\}/g,'');
const rules = {
  'review.loss':['lose control','管理できなくなります'],
  'review.adjust':['may change','変わることがあります','資産全体'],
  'review.amounts':['does not fix','固定されません'],
  'review.available':['includes','未精算','含みます'],
  'review.history':['Already accounted for','加えません'],
  'review.payer':['No relay fee','許可しません'],
  'review.period':['through','両端を含みます'],
  'wallet.ok':['depends on your source','依存します'],
  'wallet.offline':['Nothing is sent','何も送信しません'],
  'wallet.lost':['before any new submission','再送せず'],
  'wallet.confirmed':['No public finality','確認していません'],
  'decision.intro':['remain open','未決定','記録しません'],
  'decision.q11-trial':['leaves them out','対象外'],
  'decision.caution':['unverified authorship','確認できていません'],
  'post.warning':['Anyone can read','not an encrypted direct message','公開掲示板','誰でも読めます','ダイレクトメッセージではありません'],
  'privacy.identity':['does not guarantee anonymity','匿名性は保証されません','アクセスできません'],
  'privacy.limits':['cannot erase','unverified','ブロックチェーンの記録は消せません','確認できていません'],
  'profile.loss':['active Journal','does not sign you out','他の人の返信やコピー','消えません','行われず'],
  'guide.transfer':['may change','Never add','最終確認後','変わることがあります','加えません'],
  'guide.limit':['alone cannot prove','信頼できるとは限りません'],
  'guide.preflight':['stop','fee still applies','中止してください','かかる場合があります'],
  'fees.rule':['not been decided','まだ決まっていません'],
  'home.statusDetail':['not started','14','12','まだ始まっていません','未実施']
};
export function validate(en,ja){
  const keys = Object.keys(en);
  if(!keys.length || keys.sort().join('|')!==Object.keys(ja).sort().join('|')) throw Error('Different keys');
  for(const key of keys){
    if(!/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9-]+)+$/.test(key)) throw Error('Key '+key);
    for(const s of [en[key],ja[key]]){
      if(typeof s!=='string' || !s.isWellFormed() || s.normalize('NFC')!==s ||
        /[<>\uFFFD{}\p{Cc}\p{Cf}]/u.test(clean(s)) || !s.trim() || s.length>700)
        throw Error('Unicode, markup or placeholder '+key);
      format(s,Object.fromEntries(places(s).map(k=>[k,'試験'])));
    }
    if(places(en[key]).join()!==places(ja[key]).join()) throw Error('Placeholders '+key);
    if(en[key]===ja[key] || !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ja[key]))
      throw Error('Untranslated '+key);
  }
  for(const [key,terms] of Object.entries(rules)) {
    if(terms.some(fragment=>!(key in en) || !(en[key]+'\n'+ja[key]).includes(fragment))) throw Error('Warning '+key);
  }
}
export function check(){
  const messages = {};
  for(const lang of ['en','ja']){
    const value=load('messages/'+lang+'.json');
    if(value.version!==1 || value.lang!==lang) throw Error('Catalog identity');
    messages[lang]=value.messages;
  }
  validate(messages.en,messages.ja);
  const errors=load('messages/errors.json');
  for(const code of Object.values(errors)) if(!Object.hasOwn(messages.en,code) || !code.startsWith('error.')) throw Error('Response key');
  return {messages,errors};
}
// Hash the two strings together. An English-only edit invalidates the pair.
// The context also captures changes to backend behavior and financial logic.
export function inventory(messages){
  const sources = ['samples.mjs','locale.mjs','entrance.js','build.mjs','access.css','bindings.patch','page.mjs','messages/errors.json',
    '../flock-api.mjs','../build-worker.mjs','../agency/build.mjs','../agency/questions.mjs','../agency/reader.js',
    'decisions.js','decisions.css','wallet/labels.mjs','wallet/ui.mjs','wallet/wallet.css','wallet/run.py',
    '../../release/sepolia/continuity/decisions/README.md','../../release/sepolia/browser/adapter/manifest.json',
    '../../release/sepolia/browser/transfer/run.py','../../release/sepolia/browser/adapter/dispatch.mjs',
    '../../release/sepolia/browser/adapter/public.mjs','../../release/sepolia/browser/adapter/rehearsal.mjs',
    '../../release/sepolia/browser/adapter/index.html','../../release/sepolia/browser/adapter/pins.mjs','../../release/sepolia/browser/transfer/assets.mjs',
    '../../release/sepolia/browser/adapter/intent.mjs','../../release/sepolia/browser/adapter/wallet.mjs'];
  return {version:1,fluentReview:'PENDING',secondCriticalReview:'PENDING',
    sources:Object.fromEntries(sources.map(p=>[p,sha(readFileSync(file(p)))])),
    pairs:Object.fromEntries(Object.keys(messages.en).sort().map(k=>[k,sha(JSON.stringify([k,messages.en[k],messages.ja[k]]))]))};
}
export function changed(old,now){
  return ['sources','pairs'].flatMap(k=>[...new Set([...Object.keys(old[k]),...Object.keys(now[k])])]
    .filter(id=>old[k][id]!==now[k][id]));
}
export function requireReview(messages){
  const old=load('messages/review.json');
  if(old.version!==1 || old.fluentReview!=='PENDING'||old.secondCriticalReview!=='PENDING')
    throw Error('Only the pending preview inventory is supported');
  const diff=changed(old,inventory(messages));
  if(diff.length) throw Error('Review changed wording or behavior: '+diff.join(', '));
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const actual=inventory(check().messages);
  const mode=process.argv[2];
  if(mode==='--inventory') writeFileSync(process.argv[3],JSON.stringify(actual,null,2)+'\n',{flag:'wx'});
  else {
    requireReview(check().messages);
    if(mode==='--production') throw Error('BLOCKED. Fluent review and independent critical review are outstanding.');
    console.log(Object.keys(actual.pairs).length+' pairs. Preview only. Human reviews pending.');
  }
}
