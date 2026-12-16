import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {once,data} from '../reading/runtime.mjs';
import {catalogs,validate,subset,languages} from '../reading/catalog.mjs';

const url='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social';
const pin='75c13a2a298929e7d0fa0d54e4270da1c501af7d';
const examples=url+'/blob/'+pin+'/sites/';
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export const labels=JSON.parse(readFileSync(new URL('labels.json',import.meta.url)));
const ids=['en','ja','es','fa'];
export function expanded(){
  const {base}=catalogs();
  for(const [key,row] of Object.entries(labels)){
    assert.match(key,/^[a-zA-Z]+$/);
    assert.equal(row.length,4);
    for(const [i,id] of ids.entries()){
      assert(!Object.hasOwn(base[id],'gate.'+key));
      base[id]['gate.'+key]=row[i];
    }
  }
  for (const [id,values] of Object.entries(base))validate(id,base.en,values);
  return base;
}

export function messages(js){
  const mark='const messages = ';
  const raw=js.slice(js.indexOf(mark)+mark.length,js.indexOf(';\n',js.indexOf(mark)));
  assert.deepEqual(JSON.parse(raw),subset(catalogs().base,'main'));
  js=once(js,raw,data(subset(expanded(),'main')));
  // Broaden the search vocabulary. Never register an unavailable translation.
  const names=languages.map(row=>row[0]==='pt'?[row[0],row[1],row[2]+' · Brasil · pt-BR · Português do Brasil',row[3]]:row);
  return once(js,'const languageNames='+data(languages)+';','const languageNames='+data(names)+';');
}

const glossary=`<section class="field-glossary" id="words" aria-labelledby="terms">
  <h2 id="terms">Glossary</h2>
  <dl>
    <dt>Checkpoint</dt><dd>A block you use as a starting point. Choose it independently of the service you plan to check.</dd>
    <dt>Receipt</dt><dd>A record of a transaction’s outcome and the events it produced. A receipt alone cannot tell you the current balance.</dd>
    <dt>State proof</dt><dd>Evidence connecting an account value to a specific block. Its value depends on the block you trust.</dd>
    <dt>Sepolia</dt><dd>An Ethereum test network. The public CAW trial is on hold. You can still compare historical records.</dd>
  </dl>
  <a href="#verify">Check a sample file</a>
</section>`;

const languagesNote=`<section id="language-notes" tabindex="-1" aria-labelledby="language-title">
  <h3 id="language-title">Language</h3>
  <p>This edition is in English. The three translations below are drafts on GitHub. Open one to compare it with the English wording.</p>
  <div class="languages-pending" translate="no">
    <strong lang="en">English · Current</strong>
    <a href="${examples}reader-review/wording/ja.md" hreflang="ja" lang="ja">日本語</a>
    <a href="${examples}reader-review/wording/fa.md" hreflang="fa" lang="fa" dir="rtl">فارسی</a>
    <a href="${examples}reader-review/wording/es.md" hreflang="es" lang="es">Español</a>
  </div>
</section>`;

export function decorate(html,{revision,guide,reading}){
  assert.match(revision,/^[a-f0-9]{40}$/);
  const home=guide?(html.includes('href="index.html#journal"')?'index.html':'tech.html'):'';
  const target=guide?'':html.includes('href="index.html"')?'index.html':'codes.html';
  const entry=reading?'Reading 7':'UI 1.1';
  const navKeys={journal:'Journal',guide:'Developer guide'};
  const tag=(t,k,attrs='')=>'<'+t+(reading?' data-msg="'+(Object.hasOwn(navKeys,k)?'nav.':'gate.')+k+'"':'')+attrs+'>'+esc(navKeys[k]??labels[k][0])+'</'+t+'>';
  const link=(key,href,extra='')=>tag('a',key,' href="'+href+'"'+extra);
  const rows=guide?
    [['project',reading?home+'#top':home],['journal',home+'#journal'],['boards',home+'#boards'],['release','#release'],
     ['glossary','#words'],['proof','#account-proof'],['source',url+'/tree/research/deployment-bound-sepolia']]:
    [['journal','#journal'],['boards','#boards'],['fees','#explore'],['status','#status'],['privacy','#privacy'],['guide',target]];
  const nav=rows.map(([name,href])=>link(name,href,' data-sigil="'+name+'"'+(href.startsWith('#')?' data-place="'+href.slice(1)+'"':/^(index|tech|codes)\.html/.test(href)?' data-cross':'')+
    (['project','guide'].includes(name)?' class="switch"':'')));
  const old=html.match(/<header class="wrap">[\s\S]*?<\/header>/)?.[0];
  assert(old && old.includes('id="theme-toggle"') && old.includes('href="#top"'));
  const theme=old.match(/<button [^>]*id="theme-toggle"[^>]*>[^<]+<\/button>/)[0];
  const brand=old.match(/<a class="brand".*?<\/a>/)[0];
  const language=reading?old.match(/<div class="language"[^>]*>[\s\S]*?<\/div>/)[0]:
    '<a class="language-link" data-sigil="globe" lang="en" href="#language-notes" aria-label="English · Languages and translation drafts">English</a>';
  const header=`<header id="gate" class="wrap" data-dismiss="Close">
    ${brand}
    <div class="preferences">${language}${theme}</div>
    <nav class="gate-links" ${reading?'data-access="nav.main" ':''}aria-label="Main">
      ${nav.slice(0,4).join('\n      ')}
      ${tag('button','more',' id="gate-more" type="button" aria-expanded="false" aria-controls="gate-extra" data-sigil="more" hidden')}
      <div id="gate-extra">${nav.slice(4).join('\n        ')}</div>
    </nav>
  </header>`;
  const notice=`<div class="edition-row">
      ${tag('span','phase',' data-sigil="lock"')}
      ${link('changes','#changes',' data-sigil="changes"')}
    </div>`;
  const stamp=entry+' · '+revision.slice(0,10)+' · 2026-12-15';
  const about=`<section class="wrap" id="changes" aria-labelledby="change-heading">
    ${tag('h2','news',' id="change-heading"')}
    <div class="stamp" translate="no"><bdi dir="ltr">${stamp}</bdi></div>
    ${tag('p',guide?'newsGuide':'newsTech')}
    ${reading?'':languagesNote}
    ${tag('p','how')}
    <div class="field-links">
      ${link('gallery',examples+'reader-review/gallery/README.md')}
      ${link('help',examples+'reading/TRANSLATING.md')}
      ${link('report',url+'/pull/97')}
      ${link('back','#top')}
    </div>
  </section>`;
  html=once(html,old,header);
  const kicker=html.match(/<div [^>]*class="kicker"[^>]*>.*?<\/div>/)?.[0];
  assert(kicker,'hero label missing');
  html=once(html,kicker,notice);
  if(reading){
    const row='<div class="wrap early" id="shortcuts" hidden></div>';
    html=once(html,row,'');
    const marker=guide?'</figure>':'</section>';
    const start=html.indexOf(notice);
    const end=html.indexOf(marker,start);
    assert(end>start);
    const after=guide?html.indexOf('</div>',end)+6:end+marker.length;
    assert(after>end);
    html=html.slice(0,after)+'\n  '+row+html.slice(after);
  }
  html=once(html,'</main>',(guide&&!reading?glossary+'\n':'')+'</main>\n  '+about);
  // The Journal and read-only guide are distinct origins. A label appears in
  // the page source as well as visibly in the release panel.
  html=once(html,'</head>','  <meta name="caw-version" content="'+stamp+'">\n</head>');
  html=once(html,'width=device-width, initial-scale=1','width=device-width, initial-scale=1, viewport-fit=cover');
  if(!guide){
    const legend=html.match(/<fieldset [^>]*class="[^"]*fees[^"]*"[^>]*>\s*<legend[^>]*>[\s\S]*?<\/legend>/)?.[0];
    assert(legend,'fee fieldset not found');
    html=once(html,legend,legend+'\n        '+tag('p','practice',' class="practice"'));
    const marker=reading?'<div id="status" class="access-card">':'<h2 id="status-title">Road to Sepolia</h2>';
    html=once(html,marker,marker+'<p class="gate-context">'+tag('span','version')+' <bdi dir="ltr" translate="no">'+stamp+'</bdi></p>');
  }else{
    const release=reading?'<div id="release">':'<h2>Releases</h2>';
    html=once(html,release,release+'<p class="gate-context">'+tag('span','version')+' <bdi dir="ltr" translate="no">'+stamp+'</bdi></p>');
  }
  return html;
}
