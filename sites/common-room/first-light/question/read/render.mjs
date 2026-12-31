// Write a single, portable question page. No web build, credentials or account needed.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {exampleAmounts} from '../insert.mjs';

const base='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/4cf410c87dbffa1def5233d2b76cca84082c0922/sources/primary/manifesto-pinned.md?plain=1#';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n').trim();
function text(value){
  assert(typeof value==='string'&&value.length&&value===value.trim()&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(value),'label');
  return value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
const mark='<span class="key" dir="ltr"><svg aria-hidden="true" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16"/><path d="M18 26 9.7 17.5C5.8 12.5 12.4 6.2 18 12.2 23.6 6.2 30.2 12.5 26.3 17.5ZM18 22l-4-4M18 4v3M18 29v3M4 18h2M30 18h2"/></svg>Community.CAW</span>';
const parts='<i></i>'.repeat(5);
const passages={
  'L54-L55':'directly sent to the OP',
  'L118':'sent to OP',
  'L139':'paid 80/20 to account and stakepool'
};
function source(line,label){
  return '<li><a rel="noreferrer noopener" href="'+base+line+'">'+text(label)+' <bdi dir="ltr">'+line.replace('-L','–')+'</bdi></a><q lang="en" dir="ltr">'+text(passages[line])+'</q></li>';
}
function sheet(lang,locale,w,amounts){
  const [caption,total,zero,writer,pool]=amounts.map(text);
  const {name,language,status,dir,basis}=locale;
  const escape=k=>text(w[k]);
  const lead={en:'Likes in the public Journal are free. In this example, stakers are people who set aside some of their test CAW.'};
  const note={en:'You can propose a different split too. There is no vote or payment.',ja:'別の配分案も歓迎します。投票や支払いはありません。'};
  const notice=lang==='en'?'':'<span class="status">'+text(status)+'</span>';
  const row=(key,n,m)=>'<tr><th scope="row"><bdi dir="ltr">'+key+'</bdi><span aria-hidden="true" class="parts'+(key==='B'?' split':'')+'">'+parts+'</span></th><td><bdi dir="ltr">'+n+'</bdi></td><td><bdi dir="ltr">'+m+'</bdi></td></tr>';
  return [
    '<article tabindex="-1" lang="'+lang+'" dir="'+dir+'" id="'+lang+'" aria-labelledby="title-'+lang+'">',
    '<header>'+mark+'<a href="#languages" aria-label="'+text(language)+' · '+text(name)+'">'+text(name)+' <span aria-hidden="true">⌄</span></a></header>',
    '<div class="stamp">'+escape('mode')+' <bdi dir="ltr">05 / 14</bdi>'+notice+'</div>',
    '<h1 id="title-'+lang+'">'+escape('title')+'</h1>',
    '<p class="lead">'+(lead[lang]||escape('context'))+'</p>',
    '<p class="ask">'+escape('ask')+'</p>',
    '<figure><table aria-describedby="note-'+lang+'"><caption><bdi dir="ltr">'+caption+'</bdi> · '+escape('example')+'</caption>',
    '<thead><tr><th scope="col"><bdi dir="ltr">A / B</bdi></th><th scope="col">'+escape('writer')+'</th><th scope="col">'+escape('stakers')+'</th></tr></thead>',
    '<tbody>'+row('A',total,zero)+row('B',writer,pool)+'</tbody></table></figure>',
    '<h2>'+escape('why')+'</h2><p class="note" id="note-'+lang+'">'+ (note[lang]||escape('note')) +'</p>',
    '<details><summary>'+escape('read')+'</summary><p>'+text(basis)+'</p>',
    '<ul class="refs">'+source('L54-L55',w.text)+source('L118',w.source)+source('L139',w.appendix)+'</ul></details>',
    '</article>'
  ].join('\n');
}
export function build(catalog=JSON.parse(read('../words.json')),locales=JSON.parse(read('languages.json'))){
  const ids=Object.keys(catalog);
  assert(ids.includes('en')&&ids.length===29);
  assert.deepEqual(Object.keys(locales).sort(),[...ids].sort());
  for(const id of ids){
    assert(/^[a-z]{2,3}(-Ha(ns|nt))?$/.test(id));
    assert.equal(locales[id].dir,['ar','fa','he','ur'].includes(id)?'rtl':'ltr');
    assert(text(locales[id].status));
  }
  const amounts=exampleAmounts(catalog);
  const links=ids.map(id=>'<a lang="'+id+'" dir="'+locales[id].dir+'" href="#'+id+'">'+text(locales[id].name)+'</a>').join('\n');
  const pages=ids.filter(id=>id!=='en').concat('en').map(id=>sheet(id,locales[id],catalog[id],amounts[id])).join('\n');
  const style=read('leaf.css');
  assert(!/url\s*\(|@import|<\/style/i.test(style));
  const hash=createHash('sha256').update(style).digest('base64');
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'sha256-'+hash+'\'; form-action \'none\'; base-uri \'none\'">',
    '<meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>Community.CAW · 05 / 14</title><style>'+style+'</style></head>',
    '<body><main><nav id="languages" tabindex="-1" aria-label="Language"><header>'+mark+'<bdi>29</bdi></header>',
    '<div class="grid">'+links+'</div></nav>',pages,'</main></body></html>',''
  ].join('\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const output=process.argv[2];
  assert(output&&output.endsWith('.html')&&process.argv.length===3,'node render.mjs path/to/like.html');
  const html=build();
  writeFileSync(output,html,{encoding:'utf8',flag:'wx'});
  console.log(Buffer.byteLength(html),'bytes',createHash('sha256').update(html).digest('hex'));
}
