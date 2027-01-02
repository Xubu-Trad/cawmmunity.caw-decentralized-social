// Apply one deterministic, guide-only revision to both ordinary Reading 17.4.19
// project trees. Run the existing worker builder separately inside each tree.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,lstatSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const asset=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const pins=JSON.parse(asset('reading-19.json'));
const words=JSON.parse(asset('tours.json'));
const base='Reading 17.4.19 · First Light · 41c42b34b2 · 2026-12-31';
export const date='2027-01-02';
export function version(rev){
  assert(/^[0-9a-f]{40}$/.test(rev),'full source revision required');
  return 'Reading 17.4.20 · First Light · '+rev.slice(0,10)+' · '+date;
}
function once(s,old,value){
  assert.equal(s.split(old).length,2,'unexpected guide source near '+old.slice(0,48));
  return s.replace(old,()=>value);
}
const digest=b=>createHash('sha256').update(b).digest('hex');
const copy=n=>'<span data-tour-text="'+n+'">'+words.en[n]+'</span>';
const label=(key,fallback)=>'<span data-msg="'+key+'">'+fallback+'</span>';
function tour(dev){
  const paths=dev?[
    ['technical.html#quickstart',label('guide.start','Start locally'),11],
    ['technical.html#one-name',copy(9),6],
    ['technical.html#verify',label('guide.receipt','Check a receipt'),7]
  ]:[
    ['#journal',label('nav.journal','Journal'),2],
    ['#boards',label('gate.boards','Boards'),3],
    ['#wallet',label('r.sim','Practice wallet'),4]
  ];
  const items=paths.map(([url,title,n],i)=>
    '<li><bdi aria-hidden="true">0'+(i+1)+'</bdi><div><a href="'+url+'"'+(dev?' hreflang="en"':'')+'>'+
    title+(dev?' <bdi class="trail-en" translate="no">EN</bdi>':'')+
    '<span aria-hidden="true" class="trail-arrow">↗</span></a><p>'+copy(n)+'</p></div></li>');
  return '<details class="trail" id="first-steps"><summary>'+
    '<svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" stroke="currentColor" fill="none">'+
    '<circle cx="16" cy="16" r="11"/><path d="M16 0v7m0 18v7M0 16h7m18 0h7M23 9l-4 10-10 4 4-10zM9 23l10-4-6-6Z"/></svg>'+
    copy(dev?1:0)+'</summary><ol>'+items.join('')+'</ol><p class="trail-limit">'+copy(8)+'</p></details>';
}
function home(raw,dev){
  let html=once(raw,'<script src="reading.js" defer></script>',
    '<script src="reading.js" defer></script>\n  <script src="tours.js" defer></script>');
  assert(html.includes('data-entrance="'+(dev?'codes':'tech')+'"'));
  const begin=html.indexOf('<section class="welcome fl-start"');
  const end=html.indexOf('</section>',begin);
  assert(begin>=0&&end>begin);
  html=html.slice(0,end)+'  '+tour(dev)+'\n'+html.slice(end);
  if(dev){
    assert.equal(html.split('technical.html#architecture').length,3);
    html=html.replaceAll('technical.html#architecture','technical.html#quickstart');
    // The two domains have different landing filenames. A visitor should
    // always reach the same Journal, including from a saved companion page.
    html=html.replaceAll('href="#architecture"','href="technical.html#quickstart" hreflang="en"')
      .replaceAll('href="tech.html?practice=1#explore"','href="https://cawmmunity.tech/#wallet"')
      .replace(/href="(?:tech|index)\.html(#(?:journal(?:\/[\w-]+)?|top|welcome|explore|privacy|boards))"/g,
        (_,hash)=>'href="https://cawmmunity.tech/'+hash+'"')
      .replaceAll('/tree/research/deployment-bound-sepolia','/tree/'+demo);
    html=once(html,'<p data-msg="guide.run">The local social app uses Linux, Node.js 24.20.0 and Anvil on chain 1337. Follow the pinned setup and dependency versions before starting it. Do not send real funds.</p>','<p><code>node server.mjs</code> · <code>http://127.0.0.1:4173/</code></p>');
    html=once(html,'<p data-msg="guide.lead">Run the CAW social app on your own computer. Follow a practice transaction from a local Ethereum chain to its receipt.</p>','<p>'+copy(5)+'</p>');
    html=once(html,'<a data-msg="guide.receipt" href="#verify">Check a receipt</a>',
      '<a href="technical.html#verify" hreflang="en">'+label('guide.receipt','Check a receipt')+' <bdi class="trail-en" translate="no">EN</bdi></a>');
  }else{
    html=html.replace(/href="(?:codes|index)\.html(#[\w-]+)?"/g,
      (_,hash)=>'href="https://cawmmunity.codes/'+(hash||'')+'"');
  }
  html=once(html,'<p data-fl-news>','<p class="trail-news">'+copy(10)+' '+copy(8)+'</p>\n    <p data-fl-news>');
  return once(html,'datetime="2026-12-31" dir="ltr" translate="no">2026-12-31</time>',
    'datetime="'+date+'" dir="ltr" translate="no">'+date+'</time>');
}
const repo='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social';
const old='8e00a687ed3d9e5116eaa01de0e3aec54cb39a55',demo='d42ece9e26c0e17ff4953194ad45f9a35e60af0c';
const archive=repo+'/archive/'+old+'.zip';
const lab='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/60d2b10dd7174b0657cc4a19d89bda7f4aa01c12/release/sepolia/replay/block-range/logbook/return-lab/ONE-NAME.md';
const src=p=>repo+'/blob/'+old+'/'+p;
const history='integration/local-console/registration/';
const link=(url,title)=>'<a href="'+url+'">'+title+'</a>';
function technical(raw,stamp){
  let html=raw.replaceAll('research/deployment-bound-sepolia',old);
  const change=(a,b)=>{html=once(html,a,b)};
  const between=(from,to,copy)=>{
    const start=html.indexOf(from),end=html.indexOf(to,start+from.length);
    assert(start>=0&&end>start,from);
    html=html.slice(0,start)+copy+html.slice(end);
  };
  change('/tree/'+old+'">GitHub','/tree/'+demo+'">GitHub');
  change('Run the community.CAW simulation, inspect receipt evidence and reproduce the static sites. Sepolia preparation branch.',
    'Try a local post, read a fictional account history and check a sample file. Independent recovery remains priority 1 and on hold.');
  change('Run the simulation, compare receipts and check which questions remain open before a public Sepolia trial.',
    'Try a sample post on your computer. Then follow one name through a transfer or check a file. No account, wallet or payment needed.');
  change('<a href="#account-proof">Verify account state</a>',link('#one-name','Follow one name'));
  between('<section id="quickstart">','<section id="architecture">',asset('first-run.html').trim()+'\n\n        ');
  change('href="'+src('public/deployment.json')+'"','href="'+repo+'/blob/'+demo+'/public/deployment.json"');
  change('The root server serves <code>public/</code>. The browser models social actions using fixtures. Its configuration disables wallet access.',
    'The demo reads sample data from <code>public/</code>. It has no wallet access. The public Journal and Boards use a different, hosted system.');
  change('For the '+link(src(history+'SOCIAL.md'),'local social app')+', use Linux, Node.js 24.20.0, the two locked dependency installs and Anvil. Run <code>npm run social</code> from the checkout root.',
    'Advanced, optional. For the '+link(src(history+'SOCIAL.md'),'local social app')+', extract the '+link(archive,'historical research ZIP')+' in its own folder (<code>'+old+'</code>). Follow the linked operator instructions for Linux, Node.js 24.20.0, both locked installs and Anvil before running <code>npm run social</code> there. This command is absent from the demo.');
  between('<p>Choose <a href="'+src(history+'samples/peer-check/located.json')+'"','<div id="checker"',
    '<p>Use only the published sample. Download the '+link(archive,'historical research ZIP')+' at <code>'+old.slice(0,10)+'</code> and extract it in a separate folder. In that folder, find this file.</p>\n'+
    '            <pre><code>'+history+'samples/peer-check/located.json</code></pre>\n'+
    '            <p>Choose '+link(src(history+'samples/peer-check/located.json'),'located.json')+' below. Your browser checks whether its bytes match the saved fingerprint (SHA-256). The file stays on this device. Never select a personal archive or a key file.</p>\n            ');
  change('Or run this check from the checkout root on Linux. Expect','Or run these three lines from the historical research folder on Linux. Expect');
  change('<h3>Verify a finalized account</h3>','<h3>Optional · Check a Sepolia state proof</h3>');
  change('Use a recent finalized Sepolia beacon root from your own consensus client or a source you trust independently.',
    'Skip this tool if you do not already have a recent finalized Sepolia beacon root from a separately verified source. A root supplied with an archive cannot authenticate that archive.');
  change('No public CAW deployment has been approved. For a separately reviewed deployment, choose its JSON record and enter the name. Results apply only to that contract. Never select a wallet or key file.',
    'No public CAW deployment is approved. Leave these fields empty. Never enter a private recovery name or select a personal file. A provider can see lookup keys.');
  change('Only the button contacts the selected pair. Both can see your IP address. If a provider is unavailable, choose another pair and check again.',
    'This optional network check sends requests to both services. Both can see your IP address. If one fails or the answers differ, keep the result as incomplete. Do not discard a mismatch by switching services.');
  change('Open the Sepolia section on cawmmunity.codes to run this check, or use the command below.',
    'The browser check needs JavaScript. The command below uses the historical research folder and contacts public services.');
  between('<dt><a href="'+repo+'/issues/73"','<dt><a href="'+src('release/sepolia/README.md')+'"',
    '<dt>'+link('#one-name','Follow a fictional name offline')+' <span class="tag">Practice</span></dt>\n'+
    '            <dd>Priority 1 remains on hold. The '+link(lab,'solo example')+' needs no outside records. One operator cannot prove independent recovery.</dd>\n            ');
  between('<dd><code>'+old+'</code> is a working branch.', '</dd>',
    '<dd>The '+link(src(history+'sepolia/TestCaw.sol'),'test token')+' belongs to a disposable experiment. There is no public CAW testnet or real payment flow. All 14 trial decisions remain open.');
  change('Use Node.js 24.20.0 from the checkout root to check the preparation record offline.',
    'Use Node.js 24.20.0 in the historical research folder to check its preparation record offline.');
  between('<p>Pick an <a href=','</p>',
    '<p>Pick one step. Can a newcomer repeat it? Try the public example with made-up data, then compare what you expected with what happened. Include the command, public revision, result and any failure if you choose to '+link(repo+'/issues','comment on an issue')+'.</p>'+
    '<p>GitHub is public. A private check needs no report. Never share personal archives, usernames used for recovery, receipts from private checks, contact details, logs or screenshots that could identify someone. For recovery questions, '+link(repo+'/issues/103','check the single status thread')+' first.');
  between('<p>Use the reviewed checkout at the recorded commit.', '<a class="more"',
    '<p>The commands below reproduce an <strong>older static example</strong>. They cannot restore today’s hosted Journal, accounts, authentication or backups. To review the current website, see the '+link(repo+'/tree/'+stamp+'/sites/common-room/first-light/newcomers','guide changes and release checks')+'.</p>\n'+
    '          <p>Optional. Use the '+link(archive,'historical research ZIP')+' at <code>'+old+'</code> on Linux with Node.js 24.20.0 and npm. Review the '+link(src('release/sepolia/browser/package-lock.json'),'dependency lock')+'. The first command downloads dependencies if needed. Run each command from the extracted root, in order.</p>\n'+
    '          <pre><code>npm ci --prefix release/sepolia/browser --ignore-scripts --no-audit --no-fund\nnode sites/build.mjs\nnode sites/build.mjs --check</code></pre>\n'+
    '          <p>Expect 151 verified files and manifest SHA-256 <code>22390cc24760673a5b89c6c139c2768caed5d1ec060369af33f308948c5a93d9</code>. If the result differs, stop and keep the original error. Do not rewrite the expected hashes.</p>\n          ');
  return html;
}
function reference(raw){
  const tech='https://cawmmunity.tech/',codes='https://cawmmunity.codes/';
  let html=raw.replaceAll('research/deployment-bound-sepolia',old);
  const change=(a,b)=>{html=once(html,a,b)};
  const guide=html.includes('codes.html#review')?'codes.html':'index.html';
  const map={'#quickstart':'technical.html#quickstart','#review':'technical.html#review','#evidence':'technical.html#evidence',
    '#rehearsal':'technical.html#rehearsal','#architecture':'technical.html#architecture','#sources':'#sources','':''};
  for(const [from,to] of Object.entries(map))html=html.replaceAll('href="'+guide+from+'"','href="'+codes+to+'"');
  html=html.replace(/href="(#(?:journal(?:\/[\w-]+)?|boards|wallet))"/g,(_,target)=>'href="'+tech+target+'"');
  change('Developers can <a href="'+codes+'technical.html#architecture">run the local app</a> to try NFT transfers and staking with test tokens.',
    'New developers can '+link(codes+'technical.html#quickstart','try a local post')+' or '+link(codes+'technical.html#one-name','follow one fictional name through three holders')+'. Neither step requires a wallet.');
  change('/tree/'+old+'">Source on GitHub','/tree/'+demo+'">Source on GitHub');
  change('The public testnet is still in preparation. Mainnet release and community acceptance remain open.',
    '<strong>Priority 1 · Independent recovery is on hold.</strong> Two separate archives, a recent outside reference and an independent witness are still needed. No collection or outage is scheduled. All 14 trial decisions remain open.');
  change('There’s no launch date yet. The planned address is <strong>testnet.cawmmunity.tech</strong>. Before public testing, the contracts and test token need review, deployment and independent checks.',
    'There is no public CAW testnet or launch date. The '+link(tech+'#wallet','practice wallet')+' uses fictional balances. Never send funds or enter a recovery phrase.');
  change('Test a receipt, improve a setup step or compare a proposed rule with the manifesto. Include the version you used, what you expected and what actually happened.',
    'Try the '+link(codes+'technical.html#one-name','fictional example')+' privately. If you share feedback, describe one step, what you expected and what you saw. GitHub comments are public. Leave out names, contact details, private records and logs.');
  return html;
}

// Validate every destination and every protected input before the first write.
// Never ingest provider metadata or copy a hosting manifest from another site.
export function prepare(root,key,rev){
  const stamp=version(rev);
  assert(['codes','tech'].includes(key));
  assert(lstatSync(root).isDirectory()&&lstatSync(join(root,'public')).isDirectory());
  const assets=new Map(),site=p=>join(root,'public',p);
  for(const [name,sha] of Object.entries(pins[key])){
    const path=join(root,name);
    assert(lstatSync(path,{throwIfNoEntry:false})?.isFile()&&digest(readFileSync(path))===sha,'unexpected base '+name);
  }
  for(const [name,kind] of [['index.html',key],[(key==='tech'?'codes':'tech')+'.html',key==='tech'?'codes':'tech'],
    ['technical.html','developer'],['reference.html','reader']]){
    const raw=readFileSync(site(name),'utf8');
    const main=['tech','codes'].includes(kind);
    let html=main?home(raw,kind==='codes'):kind==='developer'?technical(raw,rev):reference(raw);
    if(main){
      assert.equal(html.split(base).length,4);
      html=html.replaceAll(base,stamp);
    }else{
      html=once(html,'</head>','  <meta name="caw-version" content="'+stamp+'">\n</head>');
      html=once(html,'<body id="top"','<body data-trail-guide id="top"');
      const tag='<footer class="wrap">';
      html=once(html,tag,'<p class="wrap trail-stamp" translate="no">'+stamp+'</p>\n  '+tag);
    }
    html=once(html,'</head>','  <link rel="stylesheet" href="tours.css">\n</head>');
    assert(!html.includes(base)&&!html.includes('testnet.cawmmunity.tech'));
    assets.set(name,html);
  }
  assets.set('edition.js',once(readFileSync(site('edition.js'),'utf8'),
    "docs?'tech.html?practice=1#explore':'#wallet'","docs?'https://cawmmunity.tech/#wallet':'#wallet'"));
  // Keep the search shortcut on the current fictional exercise.
  const obsolete='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1c72bd6c43b20b41db8c33223814076bd7c45b94/release/sepolia/replay/block-range/parts/README.md';
  assets.set('reading.js',once(readFileSync(site('reading.js'),'utf8'),
    "link.href='"+obsolete+"';","link.href='technical.html#one-name';link.hreflang='en';"));
  for(const f of ['tours.css','tours.js'])assert(!existsSync(site(f)),'refuse to overwrite '+f);
  assets.set('tours.css',asset('tours.css'));
  assets.set('tours.js',once(asset('tours.js'),'/*CATALOG*/null',JSON.stringify(words)));
  return {key,stamp,assets};
}
export function apply(root,key,rev){
  const {stamp,assets}=prepare(root,key,rev),result={};
  for(const [f,s] of assets){
    const file=join(root,'public',f);
    writeFileSync(file,s,{flag:f.startsWith('tours.')?'wx':'w'});
    assert.equal(digest(readFileSync(file)),digest(s));
    result[f]=digest(s);
  }
  return {key,stamp,result};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,5,'node build.mjs SITE_ROOT tech|codes REVISION');
  console.log(JSON.stringify(apply(resolve(process.argv[2]),process.argv[3],process.argv[4])));
}
