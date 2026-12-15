// The approved translations must be reviewed against this exact, effective
// catalog. Historical PR #81/#82 builds remain byte-reproducible.
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {check, json, requireReview} from '../access/check.mjs';
import {format} from '../access/locale.mjs';

export const read = p => readFileSync(new URL(p, import.meta.url));
export const sha = data => createHash('sha256').update(data).digest('hex');
export const hash = data => sha(JSON.stringify(data));
const load = p => json(read(p));
export const languages = load('languages.json');
const directions = new Map(languages.map(([id,,,direction]) => [id,direction]));
if (languages.length !== directions.size) throw Error('Repeated language');
for (const [id,name,alias,dir] of languages) {
  if (Intl.getCanonicalLocales(id)[0] !== id || !name || !alias ||
    !['ltr','rtl'].includes(dir) || /[<>\p{Cc}\p{Bidi_Control}]/u.test(name+alias)) throw Error('Language metadata');
}
const slots = s => [...s.matchAll(/\{(\w+)\}/g)].map(x => x[1]).sort();
const safe = body => typeof body === 'string' && body && body === body.trim() &&
  body.length <= 1600 && body === body.normalize('NFC') &&
  !/[<>{}\p{Cc}\p{Bidi_Control}\u200b\ufeff]/u.test(body.replace(/\{[a-zA-Z]\w*\}/g,''));

export function validate(id, source, values) {
  if (!directions.has(id)) throw Error('Missing language metadata for '+id);
  const keys = Object.keys(source);
  if (!values || keys.length !== Object.keys(values).length) throw Error('Incomplete catalog '+id);
  for (const k of keys) {
    const s = values[k];
    if (!Object.hasOwn(values,k) || !safe(s)) throw Error('Invalid '+id+' / '+k);
    const args = slots(source[k]);
    if (JSON.stringify(slots(s)) !== JSON.stringify(args)) throw Error('Placeholders '+id+' / '+k);
    format(s, Object.fromEntries(args.map(a=>[a,'123'])));
  }
  // Reader-reported regression 81-R01-F01. Hold and active preparation are different.
  const holds = {en:'Preparation on hold',ja:'Sepoliaテストネット・公開準備は保留中',
    es:'Preparativos en pausa',fa:'فعلاً متوقف است'};
  if (holds[id] && !values['home.status'].includes(holds[id])) throw Error('Release hold lost '+id);
  if (id==='ja' && (!values['review.adjust'].includes('管理権') ||
      !values['review.adjust'].includes('金額が変わることがあります'))) throw Error('Control and value are separate');
  if (!values['home.status'].includes('Sepolia')) throw Error('Network identity');
  return values;
}

export function catalogs() {
  const {messages: input} = check();
  requireReview(input);
  const base = {en:{...input.en},ja:{...input.ja}};
  const sizes = [Object.keys(base.en).length];
  for (const [prefix,p] of [['edition','../edition/entries.json'],['ledger','../../release/sepolia/browser/pilot/labels.json']]) {
    const pairs = JSON.parse(read(p));
    sizes.push(Object.keys(pairs).length);
    for (const [key,pair] of Object.entries(pairs)) {
      if (pair.length !== 2 || Object.hasOwn(base.en,prefix+'.'+key)) throw Error('Unexpected pair '+key);
      for (const [i,id] of ['en','ja'].entries()) base[id][prefix+'.'+key]=pair[i];
    }
  }
  if (sizes.join()!=='710,70,91') throw Error('Reconcile the historical inventory');
  const originalKeys=Object.keys(base.en);
  const sourcePin=hash(base.en);
  const languagesInPatch=['en','ja','es','fa'];
  for (const f of readdirSync(new URL('locales/',import.meta.url)).sort()){
    if (!/^[-A-Za-z0-9]+\.json$/.test(f)) throw Error('Unexpected file '+f);
    const {version,lang,messages}=load('locales/'+f);
    if (version!==1 || f!==lang+'.json' || Object.hasOwn(base,lang) ||
        !directions.has(lang) || originalKeys.some(k=>!Object.hasOwn(messages,k))) throw Error('Check '+f);
    base[lang]=messages;
  }
  for (const [k,row] of Object.entries(load('wording.json'))){
    if ((!originalKeys.includes(k) && !/^globe\.[a-zA-Z0-9]+$/.test(k)) ||
        row.length!==languagesInPatch.length) throw Error('Unknown revision '+k);
    for (const [i,id] of languagesInPatch.entries()) base[id][k]=row[i];
  }
  for (const id of Object.keys(base)) validate(id,base.en,base[id]);
  const register=languages.map(([id,name,,direction])=>{
    const values=base[id], total=Object.keys(base.en).length, count=values?Object.keys(values).length:0;
    return {id,name,direction,total,count,missing:total-count,sha256:values?hash(values):null,
      status:!values?'UNTRANSLATED':id==='en'?'SOURCE':'ASSISTED_DRAFT',
      fluent:'PENDING',financialAndPrivacy:'PENDING',publication:'HOLD',physicalSafari:'NOT_RUN'};
  });
  return {base,register,sourcePin,originalKeys};
}

// Only send each entry point the messages it uses. There is one set of source IDs.
export function subset(cats,kind){
  if(!['main','questions','ledger'].includes(kind))throw Error('Unknown reading surface');
  return Object.fromEntries(Object.entries(cats).map(([lang,all])=>{
    const out={};
    for(const [key,s] of Object.entries(all)){
      if(key.startsWith('globe.')||key==='nav.lang')out[key]=s;
      if(kind==='main' && (!/^(wallet|review|ledger|decision)\./.test(key)||key==='decision.link'))out[key]=s;
      if(kind==='questions' && key.startsWith('decision.'))out[key]=s;
      if(kind==='ledger'){
        if(key.startsWith('ledger.'))out['balance.'+key.slice(7)]=s;
        if(/^(wallet|review)\./.test(key))out[key]=s;
      }
    }
    if(kind==='questions')out['nav.title']=all['decision.title']+' · CAW';
    if(kind==='ledger')out['nav.title']=all['ledger.title']+' · CAW';
    return [lang,out];
  }));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {register,sourcePin}=catalogs();
  if(process.argv[2]==='--ledger') process.stdout.write(JSON.stringify(subset(catalogs().base,'ledger')));
  else if(process.argv[2]==='--production') throw Error('BLOCKED. Native, financial and privacy review pending. No language approval inferred.');
  else console.log(JSON.stringify({sourcePin,register},null,2));
}
