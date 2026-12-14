import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { questions } from './questions.mjs';

const hash = (bytes, encoding='hex') => createHash('sha256').update(bytes).digest(encoding);
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const id = i => String(i+1).padStart(2, '0');
const sources = [
  ['Manifesto','sources/primary/manifesto-pinned.md','066b14262bd29118a8f86d75bece0d5bde96c2b665b1a3b356c3867689094761'],
  ['Recovered R2','sources/primary/r2-message.txt','2a77d034354b3ee698dd0266f93dfd5627e033cb8f79ec891498b80b7eab0e52'],
  ['Trial decisions v1.1','release/sepolia/continuity/decisions/README.md','c91e32110fbbb4cf928dab9f4e04b65b9b8e20683847676370b6eca3f7273d06']
];
const [manifesto, r2, trial] = sources.map(([,path,digest])=>{
  const content=read('../../'+path);
  if(hash(content)!==digest) throw Error('Reconcile the reader with '+path+' before rebuilding');
  return content.split('\n');
});
const rows=trial.filter(line=>/^\| \d\d \| /.test(line));
if(questions.length!==14 || rows.length!==14 ||
   rows.some((row,i)=>!row.startsWith('| '+id(i)+' | ') || !row.endsWith(' | OPEN |')))
  throw Error('Review the trial questions and statuses');

const excerpt=(lines,start,end,title)=>{
  const text=lines.slice(start-1,end).join('\n').trim();
  if (!text || end>lines.length) throw Error('Missing source lines');
  return `<figure><figcaption>${title} · L${start}${end===start?'':'–'+end}</figcaption><blockquote>${esc(text)}</blockquote></figure>`;
};
const format=n=>n.toLocaleString('en-US');
function comparison(i){
  if(i===0||i===1){
    const prices=manifesto.slice(127,135).map(l=>l.match(/BURN ([\d,]+) /)[1]);
    return `<section class="compare" data-mint>
      <h3>Trial mint payment</h3>
      <label hidden>Name length <select>${prices.map((p,j)=>`<option value="${p}"${j===7?' selected':''}>${j===7?'8+':j+1} character${j===0?'':'s'}</option>`).join('')}</select></label>
      <p data-static>Example for eight characters</p>
      <p aria-live="polite"><strong data-amount>1,000,000</strong> tCAW from the payer</p>
      <dl><dt>Manifesto · zero address</dt><dd><code>0x0000000000000000000000000000000000000000</code></dd>
      <dt>Trial · recipient of the payment</dt><dd><code>${rows[0].match(/0x[0-9a-fA-F]{40}/)[0]}</code></dd></dl>
      <p>Trial supply change <strong>0 tCAW</strong>. The recipient’s balance rises by the full payment.</p>
    </section>`;
  }
  if (i!==4&&i!==5) return '';
  const [,gross,direct,pool]=rows[i].match(/([\d,]+) gross, ([\d,]+) to the author's name, ([\d,]+) to stakes/).map(s=>Number(s.replaceAll(',','')));
  if (gross!==direct+pool) throw Error('Unbalanced trial rate');
  const action=i===4?'like':'reCAW';
  const amount=n=>`<span data-rate="${n}">${format(n)}</span>`;
  return `<section class="compare" data-split>
    <h3>Compare the two readings</h3>
    <label hidden>Example <select>${[1,5,10,100].map(n=>`<option value="${n}">${n} ${action}${n===1?'':'s'}</option>`).join('')}</select></label>
    <p data-static>Example for one ${action}</p>
    <div aria-live="polite" aria-atomic="true">
      <table><caption>Total paid · ${amount(gross)} tCAW</caption>
      <thead><tr><th scope="col">Reading</th><th scope="col">Author</th><th scope="col">Stakers</th></tr></thead>
      <tbody><tr><th scope="row">All to author</th><td>${amount(gross)}</td><td>0</td></tr>
      <tr><th scope="row">Trial split</th><td>${amount(direct)}</td><td>${amount(pool)}</td></tr></tbody></table>
      <p>The split gives <strong>${amount(pool)} tCAW</strong> to eligible stakers that would otherwise go to the author.</p>
    </div>
    <small>Same price in both examples. Each action is eligible and distinct. Network fees are separate.</small>
  </section>`;
}
const matchLabel=i=>i===0?' · F03':i===4||i===5?' · F04':'';
function article([question,reading,prompt,ranges],i){
  const [,source,proposal,challenge]=rows[i].split(' | ');
  const adjacent=(j,label)=>`<a href="#q${id(j)}">${label} ${id(j)}</a>`;
  return `<article id="q${id(i)}" tabindex="-1" aria-labelledby="title${i}">
    <div class="tag">Open ${id(i)} / 14${matchLabel(i)}</div>
    <h2 id="title${i}">${esc(question)}</h2>
    <p>${esc(reading)}</p>
    ${comparison(i)}
    <aside><h3>For your review</h3><p>${esc(prompt)}</p></aside>
    <details><summary>Read the original wording</summary>
      ${ranges.map(([a,b])=>excerpt(manifesto,a,b,'Manifesto')).join('')}
      ${i===13?excerpt(r2,3,13,'Recovered R2'):''}
    </details>
    <details><summary>Check trial decision ${id(i)}</summary>
      <p class="note">From the open register · v1.1 · 13 December 2026</p>
      ${[source,proposal,challenge].map((s,j)=>`<h3>${['Source reading','What the trial proposes','Alternative or missing evidence'][j]}</h3><p>${esc(s.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[\x60*]/g,''))}</p>`).join('')}
    </details>
    <nav aria-label="Adjacent questions">${adjacent((i+13)%14,'← Previous')}${adjacent((i+1)%14,'Next →')}</nav>
  </article>`;
}
function page(load){
  const css=read('reader.css').replace('@VALE@',load('tech-vale.webp')).replace('@FONT@',load('cinzel.woff2'));
  const js=read('reader.js');
  const policy=`default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; img-src data:; font-src data:; style-src 'sha256-${hash(css,'base64')}'; script-src 'sha256-${hash(js,'base64')}'`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open questions · CAW</title>
<link rel="icon" href="data:image/svg+xml;base64,${load('mark.svg')}">
<style>${css}</style></head>
<body>
<header><div>
  <div class="tag"><img alt="" width="24" height="24" src="data:image/svg+xml;base64,${load('mark.svg')}">CAW &nbsp; / &nbsp; Community review</div>
  <h1>Open questions</h1>
  <p>Compare the manifesto with the trial. All 14 decisions remain open. This page works offline and records no votes.</p>
</div></header>
<main>
  <nav id="index" aria-label="All questions">${questions.map(([title],i)=>`<a href="#q${id(i)}"><span>${id(i)}</span>${esc(title)}</a>`).join('')}</nav>
  <label id="choose" hidden>Jump to a question<select>${questions.map(([title],i)=>`<option value="q${id(i)}">${id(i)} · ${esc(title)}</option>`).join('')}</select></label>
  <div class="topics">${questions.map(article).join('')}</div>
</main>
<footer>
  <h3>How to contribute</h3>
  <p>Take the question number, quote the passage and describe a case where the choice matters. Include what you observed and what you would change. Share it yourself after checking for private details.</p>
  <details><summary>About the sources</summary>
    <p>Test tokens are shown as tCAW. The proposed rules are under review. The recovered R2 text has unverified authorship. Neither a reviewer nor this page can approve a release on your behalf.</p>
    ${excerpt(manifesto,22,28,'Manifesto')}${excerpt(r2,5,7,'Recovered R2')}
    <p>Source files and SHA-256 digests in the community.CAW checkout, with LF line endings</p>
    ${sources.map(([name,path,digest])=>`<p>${name}<br><code>${path}<br>${digest}</code></p>`).join('')}
  </details>
  <details><summary>Cinzel font licence</summary><pre>${esc(read('../cinzel-license.txt'))}</pre></details>
</footer>
<script>${js}</script></body></html>`;
}

if(process.argv.length!==3) throw Error('Usage: node sites/agency/build.mjs NEW_DIRECTORY');
const root=resolve(process.argv[2]);
mkdirSync(root);
const previous=join(root,'lantern');
execFileSync(process.execPath,[fileURLToPath(new URL('../lantern/build.mjs',import.meta.url)),previous],{stdio:'inherit'});
const files=new Map();
for(const line of readFileSync(join(previous,'preview','SHA256SUMS'),'utf8').trim().split('\n')){
  const [,digest,path]=line.match(/^([a-f0-9]{64})  (cawmmunity\.(?:tech|codes)\/[a-z0-9][a-z0-9.-]*)$/);
  const bytes=readFileSync(join(previous,'preview',path));
  if(hash(bytes)!==digest || files.has(path)) throw Error('Changed preview file '+path);
  files.set(path,bytes);
}
const reader=Buffer.from(page(name=>files.get('cawmmunity.tech/'+name).toString('base64')));
const preview=join(root,'preview');
mkdirSync(preview);
for(const site of ['cawmmunity.tech','cawmmunity.codes']){
  mkdirSync(join(preview,site));
  const tech=site==='cawmmunity.tech';
  const index=site+'/index.html';
  const body=files.get(index).toString();
  const boundary=tech?'This example uses the manifesto’s proposed appendix rates.</p>':'<h2>Manifesto &amp; R2</h2>';
  if(body.split(boundary).length!==2||files.has(site+'/questions.html')) throw Error('Review the source page');
  const link=tech?'<a href="questions.html#q05">Compare fee splits and open questions →</a>':'<a href="questions.html#q01">Review all 14 open questions →</a>';
  files.set(index,Buffer.from(body.replace(boundary,()=>boundary+'\n          <p>'+link+'</p>')));
  files.set(site+'/questions.html',reader);
}
const inventory=[];
for(const [name,bytes] of files){
  writeFileSync(join(preview,name),bytes,{flag:'wx'});
  inventory.push(hash(bytes)+'  '+name);
}
writeFileSync(join(preview,'SHA256SUMS'),inventory.sort().join('\n')+'\n',{flag:'wx'});
console.log(files.size+' files in '+preview+', questions.html SHA-256 '+hash(reader));
