// Original scenes, overlays and the hosted Journal come from the pinned Focus build.
// Only trusted local keys and static anchors are accepted by these templates.
const repo = 'https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social';
const manifesto = 'https://github.com/cawdevelopment/manifesto/blob/main/README.md';
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

export function page(original, docs, home, guide, catalogs) {
  const en = k => escape(catalogs.en[k]);
  const node = (tag, k, attrs='') => `<${tag} data-msg="${k}"${attrs}>${en(k)}</${tag}>`;
  const link = (url, k, cls='') => node('a', k, ` href="${url}"${/^(tech|codes|index)\.html/.test(url)?' data-cross':''}${cls ? ' class="'+cls+'"' : ''}`);
  const text = k => node('p', k);
  const title = k => node('h2', k);
  const label = k => node('span', k);
  const tag = k => node('div', k, ' class="eyebrow"');
  const top = docs ? guide : home;
  const address = url => (url.startsWith(top+'#') ? url.slice(top.length) : url);
  const route = (path,k,cls) => link(address(home+'#'+path),k,cls);
  const journal = route('journal','nav.journal');
  const discussion = route('journal/general','nav.general');
  const boards = route('boards','nav.boards');
  const exit = route('privacy','nav.privacy');
  const first = route('welcome','nav.first');
  const next = docs ? route('top','nav.home','switch') : link(guide,'nav.guide','switch');
  const hero = docs ? 'guide.lead' : 'home.lead';
  const mast = docs ? 'nav.guideTitle' : 'nav.title';
  const header = original.split('</head>')[0]
    .replace(/<meta name="description".+>/, `<meta name="description" data-meta="${hero}" content="${en(hero)}">`)
    .replace(/<title>.+<\/title>/, `<title>${en(mast)}</title>`)
    .replace(/<script src="(\w+)\.js" defer><\/script>/g, '<script src="i-$1.js" defer></script>')
    .replace('<script src="i-tools.js"', `<link rel="stylesheet" href="access.css">
  <script src="i18n.js" defer></script>
  <script src="i-tools.js"`)
    .replace('<script src="i-motion.js"', (docs ? '<script src="i-social.js" defer></script>\n  ' : '')+'<script src="i-motion.js"');
  const languages = `<div class="language" role="group" data-access="nav.lang" aria-label="Language" translate="no">
    <button type="button" data-language="en" lang="en" aria-pressed="true">English</button>
    <button type="button" data-language="ja" lang="ja" aria-pressed="false">日本語</button>
  </div>`;
  const scene = `<figure class="scene">
    <img data-scene-art src="${docs?'codes':'tech'}-vale.webp" fetchpriority="high" alt="${en(docs?'theme.guide':'theme.vale')}">
    <figcaption translate="no" lang="en">The Moonlit Vale</figcaption>
  </figure>`;
  const reading = `<div>
    ${node('label','home.look',' for="reading-mode"')}
    <select id="reading-mode">${['art','light','dark'].map(k=>node('option','home.'+k,' value="'+k+'"')).join('')}</select>
    ${text('home.mode')} ${exit}
  </div>`;
  const caution = `<div id="status" class="access-card">
    ${tag('home.status')} ${text('home.statusDetail')}
  </div>`;
  const amounts = [['post','fees.post','5,000'],['like','feed.like','2,000'],['recaw','fees.recaw','4,000'],['follow','feed.follow','30,000']];
  const fees = `<section id="explore" class="access-pair">
    <div>${title('fees.title')}${text('fees.example')}${text('fees.rule')}${link('decisions.html#q05','decision.link')}</div>
    <fieldset class="receipt fees" aria-describedby="fee-hint">
      ${node('legend','fees.actions',' class="sr-only"')}
      <div class="between">${node('strong','fees.actions')}${node('span','fees.test',' class="tag"')}</div>
      ${node('p','fees.hint',' id="fee-hint"')}
      <div class="choices">
      ${amounts.map(([name,key,exact],i)=>`<label><input type="checkbox" name="${name}"${i<2?' checked':''}> ${label(key)} <b translate="no">${exact}</b></label>`).join('\n      ')}
      </div>
      <output aria-live="polite">
        ${[['direct','creators'],['pool','stakers'],['total','total']].map(([id,k])=>`<span class="between">${label('fees.'+k)} <b id="${id}" translate="no"></b></span>`).join('\n        ')}
      </output>
    </fieldset>
  </section>`;
  const privacy = `<section id="privacy" class="access-pair">
    <div>${tag('nav.privacy')} ${title('privacy.heading')}
      ${text('privacy.public')} ${text('privacy.signin')} ${text('privacy.identity')} ${link('#journal','privacy.browse')}</div>
    <div>${title('privacy.exit')} ${text('privacy.export')} ${text('privacy.delete')}
      ${text('privacy.limits')} ${text('privacy.disconnect')} ${link('#journal/profile','privacy.profile')}</div>
  </section>`;
  const tech = `<section class="hero" aria-labelledby="title">
    <div>
      ${node('div','home.kicker',' class="kicker"')}
      <h1 id="title" lang="en" translate="no"><span>CAW</span> A Hunter’s Dream</h1>
      ${text('home.lead')}
      <div class="actions">${link('#journal','home.enter','primary')}${link('#journal/general','home.ask')}</div>
      <div class="hero-meta">${label('home.guest')} ${node('button','nav.intro',' id="replay-intro" type="button" hidden')}</div>
    </div>${scene}
  </section>
  <section class="welcome" id="welcome">
    <div>${tag('nav.first')}${title('home.welcome')}${text('home.first')}${discussion}</div>${reading}
  </section>
  <section id="project" class="access-pair">
    <div>${title('home.what')}${text('home.goal')}${link(manifesto,'nav.source')}</div>${caution}
  </section>
  <details class="access-detail">
    ${node('summary','home.more')}
    ${fees}
    <section id="receipts" class="access-pair">
      <div>${title('fees.name')}${text('fees.owner')}${link(guide+'#account-proof','guide.money')}</div>
      <div>${title('fees.receipt')}${text('fees.chain')}${link('reference.html#receipts','fees.original')}</div>
    </section>
  </details>
  ${privacy}
  <section id="contribute" class="access-pair">
    <div>${text('nav.preview')}${link('#journal/general','nav.report')}</div>
    <div>${link('reference.html','home.technical')}</div>
  </section>`;
  const dictionary = Object.keys(catalogs.en).filter(key=>key.startsWith('term.')).map(key=>
    `<div translate="no"><dt lang="en">${en(key)}</dt><dd lang="ja">${escape(catalogs.ja[key])}</dd></div>`).join('\n');
  const codes = `<div class="mast">
    ${node('div','guide.tag',' class="kicker"')}${node('h1','nav.guide')}${text('guide.lead')}
    <div class="actions">${link('#quickstart','guide.start','primary')}${link('#verify','guide.receipt')}${link('#words','guide.keys')}</div>
    ${scene}
  </div>
  <section class="welcome" id="quickstart">
    <div>${title('guide.plan')}${text('guide.read')}${discussion}</div>${reading}
  </section>
  <section class="access-pair" id="architecture">
    <div>${title('guide.start')}${text('guide.run')}${link('technical.html#architecture','guide.commands')}</div>
    <div id="release">${caution}</div>
  </section>
  <section id="evidence" class="access-pair">
    <div id="account-proof">${title('guide.money')}${text('guide.preflight')}${text('guide.transfer')}${route('explore','nav.fees')}</div>
    <div id="verify">${title('guide.verification')}${text('guide.limit')}${text('guide.sample')}
      ${link('technical.html#evidence','guide.source')}</div>
  </section>
  <section id="sources" class="access-pair">
    <div>${title('guide.rules')}${text('guide.rulesBody')}${link('decisions.html#q01','decision.link')}</div>
    <div id="review">${title('guide.review')}${text('guide.reviewBody')}${discussion}</div>
  </section>
  <details id="words" class="access-detail">${node('summary','guide.keys')}
    <dl class="access-dictionary">${dictionary}</dl>
  </details>
  <section id="rehearsal" class="access-pair">
    <div>${title('guide.tools')} ${text('guide.host')} ${link('technical.html','home.technical')}</div>
    <div>${text('nav.preview')} ${route('journal/general','nav.report')}</div>
  </section>`;
  return `${header}</head>
<body id="top" data-entrance="${docs?'codes':'tech'}"${docs?' class="docs"':''}>
  ${link('#main','nav.skip','skip')}
  <header class="wrap">
    <a class="brand" href="#top" translate="no">cawmmunity<span>.${docs?'codes':'tech'}</span></a>
    <nav data-access="nav.main" aria-label="Main">
      ${journal} ${boards} ${docs?link('#words','guide.keys'):route('privacy','nav.policy')} ${next}
    </nav>
    ${languages}
    ${node('button','nav.theme',' hidden id="theme-toggle" aria-haspopup="dialog"')}
  </header>
  <main id="main" class="wrap">
    ${docs ? codes : tech}
    <a class="passage" href="${docs?home+'#journal':guide}">
      <img alt="" src="${docs?'tech':'codes'}-vale.webp">
      ${node('span',docs?'nav.journal':'nav.guide',' class="eyebrow"')}
      ${label(docs?'guide.home':'home.explore')} <span aria-hidden="true">→</span>
    </a>
  </main>
  <footer class="wrap">
    ${first} ${exit} ${link(repo,'guide.repo')} ${link('#top','guide.top')}
  </footer>
  ${docs?'':`<dialog id="caw-intro" data-access="theme.opening" aria-label="CAW opening sequence">
    <canvas aria-hidden="true"></canvas>
    ${languages}
    <button id="intro-audio" type="button" aria-pressed="false">${en('theme.unmute')}</button>
    ${node('button','theme.skip',' id="skip-intro" type="button" autofocus')}
  </dialog>`}
</body>
</html>\n`;
}
