// Split the pinned flagship reader. Auxiliary tools have separate catalogs.
// Parse data literals as JSON. The release builder never evaluates source code.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export const placeNote=Object.freeze(JSON.parse(readFileSync(new URL('./place-note.json',import.meta.url))));
export const edition8=Object.freeze(JSON.parse(readFileSync(new URL('./edition8.json',import.meta.url))));
export const privateReview=Object.freeze(JSON.parse(readFileSync(new URL('./private-review.json',import.meta.url))));
export const paletteNote=Object.freeze(JSON.parse(readFileSync(new URL('./palette-note.json',import.meta.url))));
import assert from 'node:assert/strict';

const serialize=o=>JSON.stringify(o).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
function one(source,from,to) {
  assert.equal(source.split(from).length,2,'Reconcile source at '+from.slice(0,58));
  return source.replace(from,()=>to);
}
function record(lines,prefix,suffix=';'){
  const found=lines.filter(row=>row.startsWith(prefix)&&row.endsWith(suffix));
  assert.equal(found.length,1,prefix);
  return JSON.parse(found[0].slice(prefix.length,-suffix.length));
}
function unpack(source) {
  const lines=source.split('\n');
  const labels=record(lines,'const messages = ');
  const languages=record(lines,'const languageNames=');
  const names=languages.map(row=>row[0]);
  assert.equal(names.length,29);
  const parts=lines.filter(s=>s.startsWith('  for (const [lang,section] of Object.entries('));
  assert(parts.length>=2);
  for (const s of parts) {
    const add=record([s],'  for (const [lang,section] of Object.entries(',')) Object.assign(messages[lang],section);');
    for (const [id,values] of Object.entries(add))Object.assign(labels[id],values);
  }
  const extra=record(lines,'    const extra=');
  const boards=record(lines,'    const boards=');
  const lex=record(lines,'    const wordsByLanguage=');
  const more=record(lines,'      const added=','[lang];');
  const say=record(lines,'      phrases[lang]=Object.freeze([...words.map(k=>strings[k]),...pack.phrases,...','[lang]]);');
  const phrases={};
  for (const id of names) {
    const dict=labels[id], options=extra[id], lang=lex[id];
    for(const [key,value] of Object.entries(options))if(key!=='topics')dict['r.'+key]=value;
    assert.equal(boards.length,options.topics.length);
    boards.forEach((key,i)=>{dict['board.'+key]=options.topics[i]});
    dict['directory.hunt']=options.flock;
    dict['directory.succession']=options.lore;
    dict['r.support']=lang.support;
    ['gothic','tablet','wire','folio','mono'].forEach((key,i)=>{dict['r.paper.'+key]=lang.styles[i]});
    ['automatic','fallback','device','ready','unsupported','preparing'].forEach((key,i)=>{dict['r.'+key]=more[id][i]});
    phrases[id]=[options.hello,options.thanks,options.welcome,...lang.phrases,...say[id]];
  }
  for(const id of ['en','ja']) {
    const start=lines.indexOf('    Object.assign(messages.'+id+',{');
    assert(start>0);
    for(const line of lines.slice(start+1,lines.indexOf('    });',start+1))) {
      const m=/^      '([a-zA-Z.]+)':'([^']+)',?$/.exec(line);
      assert(m,'Unexpected override');
      labels[id][m[1]]=m[2];
    }
  }
  return {labels,names,boards,phrases};
}

export function lightReader(source,strings,descriptions,loader,coverNotice=null) {
  const {labels,names,boards,phrases}=unpack(source);
  const keys=['out','in','react','picker','budget','full','retry','own','checks','failed','loading','news','help'];
  const closed=value=>typeof value==='string'&&value.trim().length&&!/[<>{}\u0000-\u001f]/.test(value);
  for(const [file,dict] of Object.entries({strings,descriptions})){
    assert.deepEqual(Object.keys(dict).sort(),names.slice().sort(),file);
    for(const [id,items] of Object.entries(dict)){
      assert.equal(items.length,file==='strings'?keys.length:boards.length,id);
      assert(items.every(closed),id);
    }
  }
  // Split the release notice from the frozen language pack. An already
  // open 17.4.1 page must be able to fetch an as-yet unused language
  // by its original filename, size, key order and integrity check.
  assert.deepEqual(Object.keys(placeNote).sort(),names.slice().sort());
  assert(Object.values(placeNote).every(line=>closed(line)&&line.includes('reCAW')));
  const hints=JSON.parse(readFileSync(new URL('./place-hints.json',import.meta.url)));
  assert.deepEqual(Object.keys(hints).sort(),names.slice().sort());
  for (const messages of Object.values(hints)) {
    assert(Array.isArray(messages) && messages.length===2 && messages.every(closed));
  }
  const picker=JSON.parse(readFileSync(new URL('./picker-help.json',import.meta.url)));
  assert.deepEqual(Object.keys(picker).sort(),names.slice().sort());
  for(const line of Object.values(picker))assert(closed(line)&&line.includes('chatgpt_account_missing')&&line.includes('×'));
  const saved=JSON.parse(readFileSync(new URL('./saved-excerpt.json',import.meta.url)));
  assert.deepEqual(Object.keys(saved).sort(),names.slice().sort());
  assert(Object.values(saved).every(closed));
  const reshared=JSON.parse(readFileSync(new URL('./reshared.json',import.meta.url)));
  assert.deepEqual(Object.keys(reshared).sort(),names.slice().sort());
  for(const line of Object.values(reshared)) {
    assert(typeof line==='string' && line.includes('reCAW') && line.includes('{name}') && closed(line.replace('{name}','')));
  }
  const visits=JSON.parse(readFileSync(new URL('./visit.json',import.meta.url)));
  assert.deepEqual(Object.keys(visits).sort(),names.slice().sort());
  const social=JSON.parse(readFileSync(new URL('./journal-labels.json',import.meta.url)));
  assert.deepEqual(Object.keys(social).sort(),names.slice().sort());
  assert.deepEqual(Object.keys(edition8).sort(),names.slice().sort());
  const socialKeys=['load','storage','retry','none','reader','activity','posts','all','inbox','personal'];
  const visit=id=>{
    const row=visits[id];
    assert(row.length===8&&row.every(closed));
    assert(social[id].length===socialKeys.length&&social[id].every(closed),id);
    const keys=['guest','allow','resume','same','failed','support','select','selection',...socialKeys];
    const values=[...row,...social[id]];
    const stats=id==='en'?'Followers {followers} · Following {following}':labels[id]['profile.summary'].replace(/(?: · |・)[^·・]*$/u,'');
    assert(stats.includes('{followers}')&&stats.includes('{following}'),id);
    const update=edition8[id];
    assert(update.length===4 && update.every(closed) && update[0].includes('Sepolia') &&
      update[2].includes('Roseglass') && update[2].includes('Northlight') && update[3].includes('GitHub'),id);
    return {...Object.fromEntries(keys.map((key,i)=>['visit.'+key,values[i]])),'visit.stats':stats,
      'gate.recovery27':update[0],'gate.exercise27':update[1],'visit.edition':update[2],'visit.gallery':update[3]};
  };
  const sections={};
  for(const id of names){
    const dict=labels[id];
    for(const [i,key] of keys.entries())dict['door.'+key]=strings[id][i];
    for(const [i,key] of boards.entries()){
      dict['door.topic.'+key]=descriptions[id][i];
      dict['about.'+key]=descriptions[id][i]+' · '+dict['globe.hostedNote'];
    }
    dict['lf.signPrompt']=dict['door.help'];
    sections[id]=dict;
  }
  sections.en['home.lead']='Read the public Journal, join a board or try the practice wallet. The balance is imaginary and stays in this browser.';
  sections.ja['home.lead']='公開ジャーナルを読んだり、掲示板で話したり、練習用ウォレットを試したりできます。架空の残高はこのブラウザ内だけで使えます。';
  sections.en['home.statusDetail']='The community still has 14 rules to settle, including who gets the fees. The 12 public checks can begin once the release conditions are met.';
  sections.ja['home.statusDetail']='手数料の受取先をはじめ、14項目のルールが未決定です。12項目の公開検証は、公開の条件が整ってから始めます。';
  const boardTerms=Object.fromEntries(boards.map(topic=>['board.'+topic,names.map(id=>sections[id]['board.'+topic])]));
  const assets={},prior={},index={en:null};
  for(const [id,dict] of Object.entries(sections)) {
    assert(/^[a-z]{2,3}(?:-Han[st])?$/.test(id));
    assert.deepEqual(Object.keys(dict).sort(),Object.keys(sections.en).sort(),id);
    for(const [key,v] of Object.entries(dict)){
      assert.equal(typeof v,'string');
      const marks=s=>[...s.matchAll(/\{[a-zA-Z]\w*\}/g)].map(x=>x[0]).sort();
      assert.deepEqual(marks(v),marks(sections.en[key]),key+' in '+id);
    }
    if (id==='en')continue;
    // One order from the embedded source avoids 28 repetitions of every key.
    const rows=Object.keys(sections.en).map(k=>dict[k]);
    // Previous tabs know precisely the first two fields. Keep that file
    // available by digest. Only the selected language carries newer strings.
    const old=JSON.stringify([id,rows])+'\n';
    const oldDigest=createHash('sha256').update(old).digest('hex');
    const priorName='words-'+id.toLowerCase()+'-'+oldDigest.slice(0,16)+'.json';
    prior[priorName]=old;
    const extra=[placeNote[id],reshared[id],saved[id],picker[id],hints[id],visit(id)];
    const body=JSON.stringify([id,rows,extra])+'\n', hash=createHash('sha256').update(body).digest();
    const file='words-'+id.toLowerCase()+'-'+hash.toString('hex').slice(0,16)+'.json';
    assets[file]=body;
    index[id]={file,integrity:'sha256-'+hash.toString('base64'),size:Buffer.byteLength(body)};
  }
  Object.assign(sections.en,visit('en'));
  // Keep the existing file digests for open tabs. Add this sentence only
  // after the previous language payload has passed its integrity checks.
  assert.deepEqual(Object.keys(paletteNote).sort(),names.slice().sort());
  for(const line of Object.values(paletteNote))
    assert(closed(line)&&line.length<=210&&line.includes('#'),'Theme colour note');
  sections.en['visit.edition']+=' '+paletteNote.en;
  const {en:english,...otherNotes}=paletteNote;
  loader=one(loader,'        return Object.freeze(dict);',
    "        dict['visit.edition']+=' '+"+serialize(otherNotes)+"[id];\n        return Object.freeze(dict);");
  // Keep every issued language file byte-for-byte. Only add the notice
  // after checking the selected language. No participation data is read.
  assert.deepEqual(Object.keys(privateReview).sort(),names.slice().sort());
  const helpKeys=['gate.reviewPrivate','gate.reviewSolo','gate.reviewGroup','gate.reviewHeld','gate.how'];
  for(const row of Object.values(privateReview)){
    assert(Array.isArray(row)&&row.length===helpKeys.length&&row.every(t=>closed(t)&&t.length<=340&&!t.includes('&')));
    assert(row[4].includes('GitHub'));
  }
  const {en:englishHelp,...translatedHelp}=privateReview;
  helpKeys.forEach((key,i)=>{sections.en[key]=englishHelp[i]});
  loader=one(loader,'        return Object.freeze(dict);',
    "        const helpText="+serialize(translatedHelp)+"[id];\n"+
    "        "+serialize(helpKeys)+".forEach((key,i)=>{dict[key]=helpText[i]});\n        return Object.freeze(dict);");
  // Only a build using optional covers needs a different outage disclosure.
  // Keep all three published language generations intact for already open tabs.
  if(coverNotice!==null){
    assert.deepEqual(Object.keys(coverNotice).sort(),names.slice().sort());
    for(const line of Object.values(coverNotice))
      assert(closed(line)&&line.length<=300&&line.includes('GitHub')&&line.includes('Moonlit Vale'),'Cover disclosure');
    const {en,...other}=coverNotice;
    sections.en['visit.gallery']=en;
    loader=one(loader,'        return Object.freeze(dict);',
      "        dict['visit.gallery']="+serialize(other)+"[id];\n        return Object.freeze(dict);");
  }
  sections.en['door.news']=placeNote.en;
  sections.en['folio.reshared']=reshared.en;
  sections.en['folio.saved']=saved.en;
  sections.en['door.picker']=picker.en;
  [sections.en['door.confirm'],sections.en['door.earlier']]=hints.en;
  let runtime=source;
  function patch(a,b) {runtime=one(runtime,a,b)}
  const region=(a,b,replacement)=>{
    const i=runtime.indexOf(a),j=runtime.indexOf(b,i+a.length);
    assert(i>=0 && j>i,a);
    patch(runtime.slice(i,j),replacement);
  };
  region('const messages = ','// Draft parallel readings',[
    'const messages = '+serialize({en:sections.en})+';',
    'const catalogIndex='+serialize(index)+';',
    'const boardTerms='+serialize(boardTerms)+';',
    ''
  ].join('\n'));
  region('  for (const [lang,section] of Object.entries(', '  window.cawLanguage = startLanguage(messages);',[
    '  const phrases='+serialize(phrases)+';',
    '  for (const v of Object.values(phrases)) Object.freeze(v);',
    '  Object.defineProperties(window,{',
    '    cawLocales:{value:Object.freeze(languageNames.map(row=>Object.freeze([...row])))},',
    '    cawPhrases:{value:Object.freeze(phrases)},',
    '    cawCarriedLanguage:{value:Boolean(here)}',
    '  });',''
  ].join('\n'));
  patch('if (msg && /^(review|wallet|balance)', 'if (msg && /^(review|wallet|balance|folio)');
  patch('function startLanguage(catalogs) {','function startLanguage(catalogs,carried) {');
  patch('  let language = selectLanguage(choice, catalogs);',"  let language = 'en';");
  patch('  function switchTo(next, remember = false) {',loader+'\n  function applyLanguage(next, remember = false) {');
  patch('  switchTo(language);',[
    "  applyLanguage('en');",
    "  const wanted=carried || selectLanguage(choice,catalogIndex);",
    "  if (wanted!=='en'||carried) switchTo(wanted,!!carried);"
  ].join('\n'));
  patch('  window.cawLanguage = startLanguage(messages);', '  window.cawLanguage = startLanguage(messages,here?.[1]);');
  patch('  if (here) window.cawLanguage.switchTo(here[1], true);','');
  patch('installLanguages(window.cawLanguage,Object.keys(messages),languageNames);','installLanguages(window.cawLanguage,Object.keys(catalogIndex),languageNames);');
  patch('return Object.freeze({switchTo, search,','return Object.freeze({switchTo, cancelChoice, search,');
  patch('    return [code,...Object.values(catalogs).map(c => c[id])].some(text =>',
    "    return [code,...(boardTerms[id]||[catalogs[language][id]]),catalogs[language][id.replace(/^board[.]/,'door.topic.')]].filter(Boolean).some(text =>");
  patch('      btn.onclick=()=>{\n        ui.switchTo(id,true);\n        dismiss();',
    '      btn.onclick=async()=>{\n        if (await ui.switchTo(id,true)) dismiss();');
  patch('  function dismiss(){\n    if(!dialog.open)return;',
    '  function dismiss(){\n    if(!dialog.open)return;\n    ui.cancelChoice();');
  patch("  dialog.addEventListener('close',returnFocus);",
    "  dialog.addEventListener('close',()=>{if (!dialog.open) {ui.cancelChoice();returnFocus()}});");
  return {runtime,assets,prior,index,boardTerms};
}

export function firstChoice(source) {
  const safe=one(source,
    '  dialog.oncancel=e=>{e.preventDefault();accept()};',
    '  dialog.oncancel=e=>{e.preventDefault();ui.cancelChoice();sel.value=ui.language;accept()};');
  return one(safe,
    '  function accept(){\n    if(!dialog.open)return;\n    ui.switchTo(sel.value,true);',
    '  async function accept(){\n    if(!dialog.open || !await ui.switchTo(sel.value,true) || !dialog.open)return;');
}
