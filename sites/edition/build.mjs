// This is an offline candidate, not a production publish operation.
// Site and read-only client are separate entry points. No script injected
// into the public reading pages can discover an Ethereum provider.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const [source,wallet,destination,...rest]=process.argv.slice(2);
if(!source||!wallet||!destination||rest.length)throw Error('usage: node sites/edition/build.mjs ACCESS_PREVIEW EXPORTED_LEDGER NEW_FOLDER');
const home=resolve(destination);
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const read=name=>readFileSync(path(name),'utf8');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const ensure=(ok,what)=>{if(!ok)throw Error(what);};
const once=(html,a,b)=>{
  const parts=html.split(a);
  ensure(parts.length===2,'Unexpected input '+a.slice(0,35));
  return parts.join(b);
};
const inventory=readFileSync(join(source,'SHA256SUMS'));
ensure(hash(inventory)==='5906b3b0db9b1998388e238e13bfbedecfc37d5c54e19c45201e9ded09469099','Review changed bilingual input');
const files=new Map(),pics=new Map();
for(const line of String(inventory).trimEnd().split('\n')){
  const [,pin,name]=/^([a-f0-9]{64})  (cawmmunity\.(?:tech|codes)\/[a-z0-9][a-z0-9.-]*)$/.exec(line);
  const bytes=readFileSync(join(source,name));
  ensure(hash(bytes)===pin&&!files.has(name),'Unexpected source '+name);
  files.set(name,bytes);
  if(/\.(webp|svg|woff2|mp3)$/.test(name))pics.set(name,pin);
}
ensure(files.size===186,'Unexpected count');
const additions=JSON.parse(read('entries.json'));
function localized(code){
  const marker='const messages = ';
  const start=code.indexOf(marker)+marker.length;
  const end=code.indexOf(';\n',start);
  const before=code.slice(start,end);
  const catalogs=JSON.parse(before);
  for(const [key,pair] of Object.entries(additions)){
    ensure(/^[A-Za-z0-9]+$/.test(key)&&Array.isArray(pair)&&pair.length===2&&pair.every(s=>
      typeof s==='string' && s===s.trim() && s && !/[{}<>]/.test(s)),'Check labels '+key);
    for(const [i,lang] of ['en','ja'].entries()){
      ensure(!Object.hasOwn(catalogs[lang],'edition.'+key),'Duplicate key');
      catalogs[lang]['edition.'+key]=pair[i];
    }
  }
  const parsed=once(code,before,JSON.stringify(catalogs));
  // Header controls are visible before a deferred script runs. Enable them
  // only after the listener and initial fragment choice are installed.
  const ready="  if (here) window.cawLanguage.switchTo(here[1], true);";
  return once(parsed,ready,ready+"\n  document.querySelectorAll('button[data-language]').forEach(button=>{button.disabled=false;});");
}
function page(raw,docs){
  const script='<script src="i-motion.js" defer></script>';
  const bar='<div class="wrap early" id="shortcuts" hidden></div>';
  let html=once(raw,script,script+'\n  <link rel="stylesheet" href="edition.css">\n  <script src="edition.js" defer></script>');
  html=once(html,'</header>','</header>\n  '+bar);
  if(!docs){
    html=once(html,'<h2 data-msg="fees.title">Where would the fees go?</h2>',
      '<h2 data-msg="edition.where">Where does the CAW go?</h2>');
    html=once(html,'<button data-msg="theme.skip"', '<button type="button" id="plain-intro" data-msg="home.dark">Plain dark</button>\n    <button data-msg="theme.skip"');
  }
  const selector='<button type="button" data-language=';
  ensure(html.split(selector).length===(docs?3:5),'Unexpected number of language buttons');
  return html.replaceAll(selector,'<button type="button" disabled data-language=');
}
function rates(js){
  // Use the same four constants as the original calculator, in its own
  // update closure. No translation or visitor-supplied rate is evaluated.
  const line='  const rates = {post: [0, 5000], like: [1600, 400], recaw: [2000, 2000], follow: [24000, 6000]};';
  return once(js,line,line+'\n  Object.values(rates).forEach(Object.freeze);\n  Object.defineProperty(fees,"breakdown",{value:Object.freeze(rates)});');
}
const js=readFileSync(join(wallet,'entry.js'));
for(const f of ['eth_sendTransaction','eth_sign','personal_sign','/submit','/rpc','/fixture','/relays','caw.flights.'])
  ensure(!js.includes(f),'Unexpected trial capability');
const ledger=readFileSync(join(wallet,'index.html'),'utf8');
ensure(!ledger.includes('id="action"')&&!ledger.includes('id="sign"'),'Trial HTML');
const preview=once(once(ledger,'./wallet.css','./ledger.css'),'./entry.js','./ledger.js');
const assets=readFileSync(join(wallet,'wallet.css'),'utf8');
ensure(!/https?:|@import/.test(assets)&&!/<iframe|<base |https?:/.test(preview),'External resource');
for(const site of ['tech','codes']){
  const dir='cawmmunity.'+site+'/';
  const get=k=>files.get(dir+k).toString('utf8');
  const put=(k,x)=>files.set(dir+k,Buffer.from(x));
  const add=(k,x)=>{ensure(!files.has(dir+k),'Collision '+k);put(k,x);};
  put('i18n.js',localized(get('i18n.js')));
  put('i-tools.js',rates(get('i-tools.js')));
  let intro=once(get('i-intro.js'),"localStorage.getItem(muteKey) === '1'","localStorage.getItem(muteKey) !== '0'");
  intro=once(intro,'muted = false, blocked = false','muted = true, blocked = false');
  intro=intro.replace('Begin with sound enabled, subject to browser autoplay.','Play sound only after a listener has opted in.');
  put('i-intro.js',intro);
  for(const [name,docs] of [['index.html',site==='codes'],[site==='codes'?'tech.html':'codes.html',site==='tech']])
    put(name,page(get(name),docs));
  add('edition.js',read('edition.js'));
  add('edition.css',read('edition.css'));
  add('ledger.html',once(preview,'<header>','<header><a id="backToSite" href="./index.html">Back to the site</a>'));
  add('ledger.js',js);
  add('ledger.css',once(assets,'url(./vale.webp)','url(./tech-vale.webp)'));
  ensure(files.has(dir+'tech-vale.webp'),'Missing original landscape');
}
mkdirSync(home);
for(const site of ['tech','codes'])mkdirSync(join(home,'cawmmunity.'+site));
const index=[];
for(const [name,bytes] of files){
  const actual=hash(bytes);
  if(pics.has(name))ensure(pics.get(name)===actual,'Unapproved media change');
  writeFileSync(join(home,name),bytes,{flag:'wx'});
  index.push(actual+'  '+name);
}
const next=index.sort().join('\n')+'\n';
writeFileSync(join(home,'SHA256SUMS'),next,{flag:'wx'});
execFileSync(process.execPath,[path('../agency/artwork.mjs'),home],{stdio:'inherit'});
console.log(JSON.stringify({files:files.size,ledger:hash(js),inventory:hash(next),
  mediaAndFontsPreserved:pics.size,source:hash(inventory),additionalLabelPairs:Object.keys(additions).length,
  published:false,permissionToSign:false,linguisticReview:'INCOMPLETE'}));
