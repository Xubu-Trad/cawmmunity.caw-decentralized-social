import {languages,read,subset} from './catalog.mjs';

export function once(s,old,replacement) {
  const parts=s.split(old);
  if(parts.length!==2)throw Error('Reconcile source at '+old.slice(0,62)+' ('+(parts.length-1)+')');
  return parts.join(replacement);
}
export const data = x=>JSON.stringify(x).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
const text = path=>read(path).toString('utf8');
export const langPattern = base => '('+Object.keys(base).join('|')+')';
export function runtime(base,module=false) {
  let code = text('../access/locale.mjs');
  if(!module)code=code.replace(/^export function /gm,'function ');
  code=once(code,'document.documentElement.lang = next;',
    "document.documentElement.lang = next;\n    document.documentElement.dir = languageNames.find(row=>row[0]===next)[3];");
  code=once(code,'if (el.textContent !== text) el.textContent = text;',String.raw`if (el.textContent !== text) el.textContent = text;
      if (msg && /^(review|wallet|balance)\./.test(msg)) {
        // Keep copied identifiers exact. Isolates belong in the DOM, never
        // inside a copied address, a post or a signing envelope.
        const parts = catalogs[language][msg].split(/(\{[A-Za-z]\w*\})/g);
        if(parts.length>1){
          const runs = parts.map((p,i)=>{
            if(i%2===0)return document.createTextNode(p);
            const field=p.slice(1,-1);
            const run=document.createElement('bdi');
            run.dir=field==='body'?'auto':'ltr';run.translate=false;
            run.textContent=String(vars[field]);
            return run;
          });
          el.replaceChildren(...runs);
        }
      }`);
  code=once(code,"if (el.firstElementChild || el.matches('input,textarea,select,script,style'))",
    "if ((el.firstElementChild && ![...el.children].every(n=>n.localName==='bdi'&&n.childElementCount===0)) || el.matches('input,textarea,select,script,style'))");
  return 'const languageNames='+data(languages)+';\n'+code+'\n'+text('picker.js')+
    '\n'+(module?'export {installLanguages,languageNames};\n':'');
}
export function entrance(s,base){
  const before='const messages = ';
  const catalog=s.slice(s.indexOf(before)+before.length,s.indexOf(';\n',s.indexOf(before)));
  const original=JSON.parse(catalog);
  const active=subset(base,'main');
  for(const k of Object.keys(original.en))if(!Object.hasOwn(active.en,k))throw Error(k);
  s=once(s,catalog,data(active));
  s=once(s,text('../access/locale.mjs').replace(/^export function /gm,'function '),runtime(base));
  s=once(s,'(en|ja)',langPattern(base));
  const mark="  document.querySelectorAll('button[data-language]').forEach(button=>{button.disabled=false;});";
  s=once(s,mark,'  installLanguages(window.cawLanguage,Object.keys(messages),languageNames);');
  return s;
}

// Only called on a temporary directory made by the pinned local adapter.
// Never use translated display text to interpret an authorization.
export function wallet(folder,base,fs) {
  const p=f=>folder+'/'+f;
  const labels=subset(base,'ledger');
  const raw=text('../access/messages/en.json');
  const enWire=Object.fromEntries(Object.entries(JSON.parse(raw).messages).filter(([id])=>/^(wallet|review)\./.test(id)));
  fs.writeFileSync(p('public.mjs'),text('offline.js'));
  fs.writeFileSync(p('wallet-labels.mjs'),'export default '+data(labels)+';\n');
  fs.writeFileSync(p('locale.mjs'),runtime(base,true));
  let view=fs.readFileSync(p('ui.mjs'),'utf8');
  view=once(view,'const reviewer=messages(catalogs.en);','const reviewer=messages('+data(enWire)+');');
  view=once(view,'const i18n=startLanguage(catalogs);',
    "import {installLanguages,languageNames} from './locale.mjs';\nconst i18n=startLanguage(catalogs);");
  view=view.replaceAll('(ja|en)',langPattern(base));
  view=once(view,'const trial=!!find(',String.raw`const back=find('backToSite');
if(back){
  bind(back,'globe.back');
  const keep=()=>{back.href='./index.html#~'+i18n.language+'/';};
  document.addEventListener('caw:language',keep);keep();
}
const trial=!!find(`);
  view=once(view,"const panel=find('reviewPanel');",String.raw`const panel=find('reviewPanel');
  const questions=make('div','beforeMove');
  questions.append(slot('h3','globe.account'));
  for(const id of ['who','what','keep','vary','undo']){
    const title=slot('strong','globe.'+id);
    const answer=slot('p','globe.'+id+'Text');
    questions.append(title,answer);
  }
  questions.hidden=true;
  find('summary').before(questions);`);
  view=once(view,"find('variation').hidden=op!=='move';","find('beforeMove').hidden=op!=='move';\n  find('variation').hidden=op!=='move';");
  fs.writeFileSync(p('ui.mjs'),view+'\ninstallLanguages(i18n,Object.keys(catalogs),languageNames);\n');
  fs.appendFileSync(p('wallet.css'),'\n'+text('common.css'));
}
