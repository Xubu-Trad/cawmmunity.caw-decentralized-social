// Separate, reproducible public reading build. No keys, EVM, deployment
// plan, RPC, hosted login or external translation provider required.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogs,languages,subset,sha,hash,read} from './catalog.mjs';
import {availability,checkReadingSource} from './availability.mjs';
import {once,entrance,data,runtime,langPattern} from './runtime.mjs';

const [edition,ledger,dir,...extra]=process.argv.slice(2);
if(!dir||extra.length)throw Error('Usage: node sites/reading/build.mjs EDITION LOCALIZED_READER NEW_OUTPUT');
const from=f=>readFileSync(join(edition,f));
const local=f=>read(f).toString('utf8');
const wallet=f=>readFileSync(join(ledger,f));
const {base,register,sourcePin}=catalogs();
const inventory=from('SHA256SUMS');
if(sha(inventory)!=='e54ff255586da13e1e630e7cd12579a086be93bbdc788e8ac5f5bc47af3792e7')throw Error('Review changed edition');
const files=new Map();
for(const line of String(inventory).trimEnd().split('\n')){
  const [,pin,key]=/^([0-9a-f]{64})  (cawmmunity\.(?:tech|codes)\/[\w.-]+)$/.exec(line);
  const bytes=from(key);
  if(sha(bytes)!==pin||files.has(key))throw Error('Unexpected '+key);
  files.set(key,bytes);
}
if(files.size!==196)throw Error('Missing pages');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const node=(tag,key)=>'<'+tag+' data-msg="'+key+'">'+esc(base.en[key])+'</'+tag+'>';
const p=k=>node('p',k);
function page(html,docs){
  // Update server fallback and accessibility copy before JavaScript executes.
  html=html.replace(/(<([\w-]+) data-msg="([^"]+)"[^>]*>)[^<]*(<\/\2>)/g,(_,start,tag,k,end)=>{
    if(!base.en[k]) throw Error(k);
    return start+esc(base.en[k])+end;
  }).replace(/data-meta="([^"]+)" content="[^"]*"/g,(_,k)=>'data-meta="'+k+'" content="'+esc(base.en[k])+'"');
  const end='</head>';
  html=once(html,end,'  <link rel="stylesheet" href="reading.css">\n  <script src="reading.js" defer></script>\n'+end);
  if(!docs){
    html=once(html,p('privacy.public')+' '+p('privacy.signin')+' '+p('privacy.identity'),
      p('globe.privacy')+p('privacy.public')+'<details>'+node('summary','globe.details')+p('privacy.signin')+p('privacy.identity')+'</details>');
    html=once(html,p('privacy.export'),p('globe.leave')+'<details>'+node('summary','globe.exit')+p('privacy.export'));
    html=once(html,p('privacy.disconnect'),p('privacy.disconnect')+'</details>');
  }
  const welcome='<section class="welcome"';
  html=once(html,welcome,availability(base.en,docs?'guide':'journal')+'\n  '+welcome);
  const answers=['who','what','keep','vary','undo'].map(k=>node('dt','globe.'+k)+node('dd','globe.'+k+'Text')).join('\n');
  const summary='<details class="transfer-questions">'+node('summary','globe.account')+
    '<dl>'+answers+'</dl><a data-msg="globe.proofs" href="decisions.html#q10">'+esc(base.en['globe.proofs'])+'</a></details>';
  const key=docs?'guide.transfer':'fees.owner';
  html=once(html,p(key),p(key)+summary);
  return html;
}
// The review prompt belongs to its question. Keep the existing heading,
// selectors and typography. It is not a second page-level sidebar.
function notes(html,n){
  if(html.split('<aside>').length!==n+1 || html.split('</aside>').length!==n+1)
    throw Error('Review question structure');
  return html.replaceAll('<aside>','<aside role="note">');
}
function journalNotes(code,n){
  if(code.split('<aside class="reader-aside">').length!==n+1 ||
    code.split('</aside>').length!==n+1)throw Error('Review Journal structure');
  if(n===2){
    const marker='<div class="reader-banner">';
    const end='</h1>\n      </div>';
    const pos=code.indexOf(marker);
    if(pos===-1)throw Error('Review Journal banner');
    code=code.slice(0,pos)+once(code.slice(pos),end,end+'\n      <p class="scope-line" data-msg="\${id===\'journal\' && !live ? \'globe.testNote\' : \'globe.hostedNote\'}"></p>');
  }
  return code.replaceAll('<aside class="reader-aside">','<div class="reader-aside" role="note">')
    .replaceAll('</aside>','</div>');
}
function questions(html){
  html=notes(html,14);
  // The stand-alone reader uses hash-pinned script and style blocks. Recompute
  // their hashes without relaxing the no-connect policy or editing source quotes.
  for (const tag of ['style','script']) {
    const a='<'+tag+'>', b='</'+tag+'>';
    const prior=html.split(a)[1].split(b)[0];
    const pin=x=>createHash('sha256').update(x).digest('base64');
    let code;
    if(tag==='style')code=prior+'\n'+local('common.css');
    else{
      const old=prior.slice(prior.indexOf('const pairs=')+12).split(';\n')[0];
      JSON.parse(old);
      code=once(prior,old,data(subset(base,'questions')));
      code=once(code,local('../access/locale.mjs').replace(/^export function /gm,'function '),runtime(base));
      code=once(code,'(en|ja)',langPattern(base));
      code=once(code,"  tools.prepend(text('language'));",
        "  installLanguages(lang,Object.keys(pairs),languageNames);");
    }
    if(code.includes(b))throw Error('Embedded reader boundary');
    html=once(once(html,pin(prior),pin(code)),a+prior+b,a+code+b);
  }
  return html;
}
function adaptFees(code,source,method){
  const before=source?"  const number = new Intl.NumberFormat('en-US');":"    const num=new Intl.NumberFormat('en-US');";
  const obj=source?'number':'num';
  code=once(code,before,'  const '+obj+'={format:n=>new Intl.NumberFormat(document.documentElement.lang).format(n)};');
  const mark=source?"fees.addEventListener('change', update);":"payments.addEventListener('change',calculate);";
  return once(code,mark,mark+"\n  document.addEventListener('caw:language',"+method+");");
}
const entry=wallet('entry.js');
for(const id of ['window.ethereum','eip6963:','wallet_switchEthereumChain','eth_requestAccounts','eth_sendTransaction','eth_sign','personal_sign','eth_sendRawTransaction','/submit','/rpc','/fixture','/relays','caw.flights.','rehearsal-server.mjs'])
  if(entry.includes(id))throw Error('Unexpected operation in Ledger '+id);
const ledgerHTML=String(wallet('index.html'));
if(ledgerHTML.includes('id="action"')||ledgerHTML.includes('id="sign"'))throw Error('Local transaction interface');
let landscape=once(once(ledgerHTML,'./wallet.css','./ledger.css'),'./entry.js','./ledger.js');
landscape=once(landscape,'<header>','<header><a id="backToSite" href="./index.html">Back to the site</a>');
if(!landscape.includes("connect-src 'none'")||/id="(?:provider|connect|switch)"/.test(landscape))throw Error('Expected offline reader');
const walletCSS=once(String(wallet('wallet.css')),'url(./vale.webp)','url(./tech-vale.webp)');
const targets=['tech','codes'];
const locales=local('amounts.mjs').replace(/^export function /gm,'function ');
const extraJS='(()=>{\n"use strict";\nconst names='+data(languages)+';\n'+local('journal.js').replace('window.cawReadingNames','names')+'\n'+locales+'\n'+local('tools.js')+'\n})();\n';
for(const site of targets){
  const path='cawmmunity.'+site+'/';
  const get=k=>files.get(path+k).toString('utf8');
  const set=(k,bytes)=>files.set(path+k,Buffer.from(bytes));
  const media=files.get(path+'tech-vale.webp');
  if(!media.equals(wallet('vale.webp')))throw Error('Reconcile landscape');
  for(const [name,docs] of [['index.html',site==='codes'],[site==='tech'?'codes.html':'tech.html',site==='tech']])set(name,page(get(name),docs));
  set('i18n.js',entrance(get('i18n.js'),base));
  set('decisions.html',questions(get('decisions.html')));
  set('i-journal.js',once(journalNotes(get('i-journal.js'),2),
    '<nav class="reader-end" data-access="nav.main">','<nav class="reader-end" data-access="directory.more">'));
  set('i-social.js',journalNotes(get('i-social.js'),1));
  set('i-tools.js',adaptFees(get('i-tools.js'),true,'update'));
  set('edition.js',adaptFees(get('edition.js'),false,'calculate'));
  set('reading.css',local('common.css')+'\n'+local('site.css')+'\n'+local('availability.css'));
  set('reading.js',extraJS);
  set('ledger.js',entry);set('ledger.css',walletCSS);set('ledger.html',landscape);
}
const destination=resolve(dir);
mkdirSync(destination);
for(const domain of targets)mkdirSync(join(destination,'cawmmunity.'+domain));
const lines=[];
for(const [key,bytes] of files){
  checkReadingSource(key,bytes);
  if(/\.(?:webp|svg|mp3|woff2)$/.test(key)&&!from(key).equals(bytes))throw Error('Original changed '+key);
  writeFileSync(join(destination,key),bytes,{flag:'wx'});
  lines.push(sha(bytes)+'  '+key);
}
const list=lines.sort().join('\n')+'\n';
writeFileSync(join(destination,'SHA256SUMS'),list,{flag:'wx'});
execFileSync(process.execPath,[fileURLToPath(new URL('../agency/artwork.mjs',import.meta.url)),destination],{stdio:'inherit'});
console.log(JSON.stringify({inventory:sha(list),sourcePin,entries:files.size,review:hash(register),
  languages:register.filter(row=>!row.missing).map(row=>row.id),publicFinancialActions:false,publication:'HOLD'}));
