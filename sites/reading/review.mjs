// Write a portable, script-free side-by-side reading packet. The four
// reconstructed catalogs are also the starting point for a new contributor.
import {createHash} from 'node:crypto';
import {catalogs,hash,sha} from './catalog.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const out=process.argv[2];
if(!out||process.argv.length!==3)throw Error('Expected NEW_DIRECTORY');
mkdirSync(out);
const {base,register,sourcePin}=catalogs();
const entries=Object.keys(base.en);
const write=(name,v)=>writeFileSync(join(out,name),typeof v==='string'?v:JSON.stringify(v,null,2)+'\n',{flag:'wx'});
write('coverage.json',{sourcePin,register});
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const subset=/^(?:review|wallet|privacy|ledger|fees|decision|globe|feed|error)\.|^home\.status/;
const focus=['home.status','home.lead','review.adjust','review.amounts','review.available','review.history',
  'feed.notice','post.prompt','privacy.public','privacy.signin','privacy.identity','guide.rules',
  ...['who','what','keep','vary','undo'].map(k=>'globe.'+k+'Text')];
const ids=[...new Set([...focus,...entries.filter(k=>subset.test(k)),...entries])];
if(ids.length!==entries.length)throw Error('Stale review order');
const raw=`<!doctype html><html lang="en"><meta charset="utf-8"><title>CAW · Reading review</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';base-uri 'none';form-action 'none';style-src 'sha256-STYLEPIN'">
<style>
body{font:1rem/1.65 system-ui;color:#152331;background:#f6f6f0;max-width:95rem;margin:auto;padding:3vw;overflow-wrap:anywhere}
h1,h2{font-family:Georgia,serif}h1{font-size:clamp(2rem,5vw,4rem);margin:0;line-height:1.05}
h2{margin:0;font-size:1.2rem}header{max-width:50rem}a{color:#125754;text-underline-offset:.2em}
article{margin-top:1rem;padding:1rem;border-top:2px solid #145558;break-inside:avoid;background:#fff}
article:target{outline:3px solid #bd812a}b{color:#145558}section{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr))}
section p{white-space:pre-wrap}small{font-size:.85rem}p:lang(fa){line-height:1.9;font-size:1.1rem}code{display:block;margin-top:.5rem}
@media print{body{color:black;background:white;padding:0}section{grid-template-columns:1fr 1fr}}
</style>
<header><p>CAW · A Hunter’s Dream</p><h1>Language review</h1>
<p>Check the release hold and transfer warnings first. Use Find to jump to a phrase or identifier. Each heading links to its row. The English column is the interface reference. The original manifesto and R2 remain separate.</p>
<p>Japanese, Persian and Spanish are assisted drafts. Report the row ID, language, proposed wording and reason. Include the column digest below. Use synthetic examples. No keys, personal records or payments are needed.</p>
<details><summary>Catalog fingerprints · SHA-256</summary>`+
register.filter(r=>r.count).map(r=>'<code>'+esc(r.id)+' '+r.sha256+'</code>').join('')+
'</details></header>'+ids.map(k=>'<article id="'+esc(k)+'"><h2><a href="#'+esc(k)+'">'+esc(k)+'</a></h2><section>'+
  register.filter(r=>r.count).map(({id,name,direction})=>'<p lang="'+id+'" dir="'+direction+'"><b>'+esc(name)+'</b><br>'+esc(base[id][k])+'</p>').join('')+
  '</section></article>').join('\n')+'</html>\n';
const html=raw.replace('STYLEPIN',createHash('sha256').update(raw.split('<style>')[1].split('</style>')[0]).digest('base64'));
write('review.html',html);
for(const [lang,messages] of Object.entries(base))write(lang+'.json',{version:1,lang,messages});
console.log(JSON.stringify({entries:ids.length,assisted:register.filter(r=>r.status==='ASSISTED_DRAFT').map(r=>r.id),
  sourcePin,register:hash(register),html:sha(html)}));
