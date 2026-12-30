// Narrow, reproducible changes to the paired Night Gallery sites.
import {placeNote,edition8,paletteNote,privateReview} from './languages.mjs';
import assert from 'node:assert/strict';

function replace(s,a,b) {
  assert.equal(s.split(a).length,2,'Missing or ambiguous source '+a.slice(0,72));
  return s.replace(a,()=>b);
}

export function edition(s) {
  // The header and the one existing select still update the same preference.
  const a=s.indexOf("  const reading=tag('select','shortcut-mode');");
  const b=s.indexOf("  const plain=find('#plain-intro');",a);
  assert(a>0 && b>a && b-a<1024);
  s=replace(s,s.slice(a,b),'');
  s=replace(s,"    change('dark');\n    reading.focus({preventScroll:true});",
    "    view.value='dark';\n    view.dispatchEvent(new Event('change',{bubbles:true}));\n    find('#plain-toggle')?.focus({preventScroll:true});");
  s=replace(s,'  shortcuts.append(trail,mode);',[
    "  const practice=anchor('r.sim',docs?'tech.html?practice=1#explore':'#wallet');",
    "  if(docs)practice.dataset.cross='';",
    "  practice.className='door-wallet';practice.dataset.sigil='fees';",
    "  const training=tag('div','door-practice');",
    "  training.append(practice,tag('small','','r.fake'));",
    "  shortcuts.append(trail,training);"
  ].join('\n'));
  // Keep both original sources and quick explanations. Give them distinct names.
  s=replace(s,"['#welcome>div','intro','open'],['#project>div','name','manifesto']",
    "['#project>div','name','name3']");
  return replace(s,"['#sources>div','name','manifesto']","['#sources>div','name','name3']");
}

export function boardGuide(s) {
  // Keep the public Journal within reach even inside a static sample.
  // No profile check or live feed request is made for the sample pages.
  const strip='<nav class="reader-tabs door-journal" data-access="nav.journal">'+
    '<a href="#journal" data-msg="feed.today"></a>'+
    '<a href="#journal/general" data-msg="nav.general"></a>'+
    '<a href="#journal/threads" data-msg="feed.threads"></a>'+
    '<a href="#journal/samples" aria-current="page" data-msg="feed.samples"></a></nav>';
  const sample='<nav class="reader-tabs" data-access="feed.samples">';
  s=replace(s,sample,strip+'\n      '+sample);
  return replace(s, "$"+"{L('board.'+id)}</a>",
    '<span class="door-topic">$'+"{L('board.'+id)}"+'<small data-msg="door.topic.$'+'{id}"></small></span></a>');
}

const oldStamp='Reading 17.3 · Night Gallery · 54cef3a836 · 2026-12-20';
const checklist='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/release/sepolia/review/acceptance.md#public-checklist';
const review='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/new';

export function page(s,revision,date) {
  assert(/^(?:preview|[0-9a-f]{40})$/.test(revision));
  assert(/^\d{4}-\d\d-\d\d$/.test(date) && date>='2026-12-27' && new Date(date).toISOString().slice(0,10)===date);
  const version='Reading 17.4.12 · First Light · '+revision.slice(0,10)+' · '+date;
  assert.equal(s.split(oldStamp).length,4);
  s=s.replaceAll(oldStamp,version);
  // Only the guide front page needs same-origin reads for its language files.
  // No third-party, script, media, framing or form destination is added.
  if(s.includes('data-entrance="codes"'))
    s=replace(s,'connect-src https://lodestar-sepolia.chainsafe.io',"connect-src 'self' https://lodestar-sepolia.chainsafe.io");
  s=replace(s,'</head>','  <link rel="stylesheet" href="first-light.css">\n</head>');
  const obsolete=s.match(/<p data-msg="gate\.recovery27">[^<>]+<\/p>/)?.[0];
  const reviewLabel=s.match(/<a data-msg="gate\.exercise27" href="[^"]+">([^<>]+)<\/a>/)?.[1];
  assert(obsolete && reviewLabel);
  s=replace(s,reviewLabel,edition8.en[1]);
  s=replace(s,obsolete,[
    '<p data-msg="visit.edition">'+edition8.en[2]+' '+paletteNote.en+'</p>',
    '<p data-msg="door.news">'+placeNote.en+'</p>',
    '    <p data-msg="gate.recovery27">'+edition8.en[0]+'</p>'
  ].join('\n'));
  // This native disclosure never records a choice or identifies a volunteer.
  const publicHelp=s.match(/<p data-msg="gate\.how">[^<>]+<\/p>/)?.[0];
  assert(publicHelp);
  const [title,solo,group,held,warning]=privateReview.en;
  s=replace(s,publicHelp,[
    '<details class="quiet-review">',
    '<summary data-msg="gate.reviewPrivate">'+title+'</summary>',
    '<p data-msg="gate.reviewSolo">'+solo+'</p>',
    '<p data-msg="gate.reviewGroup">'+group+'</p>',
    '<p data-msg="gate.reviewHeld">'+held+'</p>',
    '</details>',
    '<p class="public-warning" data-msg="gate.how">'+warning+'</p>'
  ].join('\n'));
  const t=s.match(/<time class="gate-context" datetime="2026-12-27" dir="ltr" translate="no">2026-12-27<\/time>/)?.[0];
  assert(t,'Apply the December 27 recovery update first');
  s=replace(s,t,t.replaceAll('2026-12-27',date));
  const detail=s.match(/<p data-msg="home.statusDetail">[^<>]+<\/p>/)?.[0];
  assert(detail);
  s=replace(s,detail,[
    '<p data-msg="home.statusDetail">The community still has 14 rules to settle, including who gets the fees. The 12 public checks can begin once the release conditions are met.</p>',
    '    <div class="door-paths"><a href="decisions.html#q01" data-msg="decision.link">Explore the 14 open questions</a>',
    '    <a href="'+checklist+'" data-msg="door.checks" rel="noreferrer">12 planned public checks (English)</a></div>'
  ].join('\n'));
  s=s.replace(/(<a data-msg="gate.report" href=")https:\/\/github\.com\/Xubu-Trad\/cawmmunity\.caw-decentralized-social\/pull\/97"/,'$1'+review+'"');
  if(s.includes('data-entrance="tech"')){
    s=s.replace(/(<(?:p data-msg="home\.lead">|meta name="description" data-meta="home\.lead" content="))Discover CAW, read the Journal and join a conversation\. You don’t need a wallet here\./g,
      '$1Read the public Journal, join a board or try the practice wallet. The balance is imaginary and stays in this browser.');
  }
  return s;
}

// The header keeps the same action at the same position. Both ways to
// select a paper dispatch through the existing reader, including its storage.
export function stableReading(s) {
  const a=s.indexOf("  const shade=document.createElement('button');");
  const b=s.indexOf("  // The frame is a screen-edge ornament.",a);
  assert(a>0 && b>a && b-a<1650);
  return replace(s,s.slice(a,b),`  if (view && plain) {
    const modal=document.querySelector('.theme-picker');
    const caption=ui.bind(document.createElement('label'),'home.look');
    const paper=view.cloneNode(true);
    caption.htmlFor=paper.id='paper-mode';
    const group=document.createElement('div');
    group.className='door-paper';
    group.append(caption,paper);
    modal?.querySelector('#preset-heading')?.before(group);
    let last='dark';
    function updateView(){
      const mode=root.dataset.reading;
      if (mode==='light'||mode==='dark') last=mode;
      paper.value=mode||'art';
      plain.setAttribute('aria-pressed',String(!!mode));
      plain.title=ui.message('seal.plain');
      // Do not exchange the control or its name on a change of state.
      ui.bind(plain,'seal.plain');
    }
    function setView(value) {
      view.value=value;
      view.dispatchEvent(new Event('change',{bubbles:true}));
      updateView();
    }
    plain.hidden=false;
    plain.addEventListener('click',()=>setView(root.hasAttribute('data-reading')?'art':last));
    paper.addEventListener('change',()=>setView(paper.value));
    new MutationObserver(updateView).observe(root,{attributes:true,attributeFilter:['data-reading']});
    document.addEventListener('caw:language',updateView);
    updateView();
  }
  document.addEventListener('caw:language',label);

`);
}

export function keepShade(s) {
  return replace(s,"swap.onclick=()=>document.querySelector('#paper-mode')?.click();",`swap.onclick=()=>{
  view.value=root.dataset.reading==='light'?'dark':'light';
  view.dispatchEvent(new Event('change',{bubbles:true}));
};`);
}
