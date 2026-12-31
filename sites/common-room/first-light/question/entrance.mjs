// A set of independent destinations, not prerequisites. The existing catalog
// translates the same controls whether this file is served on tech or codes.
const glyphs={
  quill:'M5 27 23 9M8 24C7 12 16 5 28 4c-1 8-3 12-8 15l-5 1 3 1q-4 3-10 3ZM5 29h20M11 14v4',
  coins:'M4 11c0-5 17-5 17 0s-17 5-17 0Zm0 0v9c0 2 4 4 8 4m-8-9c0 2 3 4 8 4m9-8v2M23 5v4m-2-2h4M15 22a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm7-4 2 4-2 4-2-4Z',
  script:'M3 10q7-3 13 1 6-4 13-1v17q-7-3-13 1-6-4-13-1ZM16 11v17M11 15l-4 3 4 3m10-6 4 3-4 3M16 3v4m-2-2h4',
  proof:'M5 25V9l9-5 8 5v4M5 25l8 4m2-16-1 2-3-2M17 20a6 6 0 1 1 12 0 6 6 0 0 1-12 0Zm10 5 3 4m-10-9 2 2 4-4'
};
const glyph=key=>'<svg aria-hidden="true" viewBox="0 0 34 34" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55"><path d="'+glyphs[key]+'"/></svg>';
const choices={
  journal:[
    ['quill','#journal','nav.journal','Journal','home.first','The Journal shows everyone’s public posts. Boards collect them by topic. Try General discussion for a first question or a hello.',
      [['#boards','gate.boards','Boards'],['#journal/general','nav.general','General discussion']]],
    ['coins','#wallet','r.sim','Practice wallet','practice','Try a name and see what a like would cost. No real money or signing.',
      [['#explore','nav.fees','Fee examples']]],
    ['script','codes.html','nav.guide','Developer guide','globe.guideNow','Compare the proposed rules and check the evidence. You can read without a wallet.',
      [['#status','gate.status','Status'],['#question-05','q5','Who earns a like?']]]
  ],
  guide:[
    ['quill','tech.html#journal','nav.journal','Journal','globe.hosted','Read the public Journal and Boards. Sign in to post or reply for free.',
      [['tech.html#journal/general','nav.general','General discussion']]],
    ['script','#architecture','guide.start','Start locally','guide.lead','Run the CAW social app on your own computer. Follow a practice transaction from a local Ethereum chain to its receipt.',
      [['technical.html#architecture','guide.commands','Setup and commands (English)']]],
    ['proof','#verify','guide.verification','What has been verified?','globe.guideNow','Compare the proposed rules and check the evidence. You can read without a wallet.',
      [['#sources','guide.rules','Questions still under discussion'],['#question-05','q5','Who earns a like?']]]
  ]
};
function link([href,key,title],primary=false){
  const attr=key==='q5'?'data-q5="title"':'data-msg="'+key+'"';
  const cross=/^(codes|tech)\.html/.test(href)?' data-cross':'';
  return '<a href="'+href+'"'+cross+'><span '+attr+'>'+title+'</span>'+(primary?'<span class="fl-arrow" aria-hidden="true">→</span>':'')+'</a>';
}
export function start(tech,once,original){
  const kind=tech?'journal':'guide',anchor=tech?'welcome':'quickstart';
  const heading=tech?'data-msg="home.welcome">Where to begin':'data-msg="guide.plan">How to take part';
  const help=tech?['#project','home.what','What is CAW?']:['#words','guide.keys','Words you’ll see'];
  const items=choices[kind].map(([icon,href,key,title,desc,body,more])=>
    '<li>'+glyph(icon)+'<h3>'+link([href,key,title],true)+'</h3><p '+(desc==='practice'?'data-q5':'data-msg')+'="'+desc+'">'+body+'</p><div class="fl-sub">'+
    more.map(it=>link(it)).join('')+'</div></li>').join('\n    ');
  const section='<section class="welcome" id="'+anchor+'">';
  const gate='<details class="availability" data-surface="'+kind+'">';
  const tools='<div class="wrap early" id="shortcuts" hidden></div>';
  const a=original.indexOf(section),b=original.indexOf('</section>',a);
  if(a<0||b<a||original.indexOf(gate)<0||original.indexOf(gate)>a)throw Error('unrecognized home page');
  const old=original.slice(a,b+10);
  const selector=old.indexOf('<label data-msg="home.look"');
  const last=old.indexOf('</div>',selector);
  if(selector===-1||last===-1||!old.includes('id="reading-mode"'))throw Error('missing reading view');
  const controls=once(once(old.slice(selector,last).trim(),'<select id="reading-mode">','<span class="fl-pick"><select id="reading-mode">'),'</select>','</select></span>');
  const settings='<div class="fl-settings">'+controls+'</div>';
  const hello='<section class="welcome fl-start" id="'+anchor+'" aria-labelledby="fl-begin" tabindex="-1">\n'+
    '  <div class="fl-opening"><h2 id="fl-begin" '+heading+'</h2>'+link(help)+'</div>\n'+
    '  <ul class="fl-choices" role="list">\n    '+items+'\n  </ul>\n</section>';
  // Keep the original reading selector, guest paths, settings and guest help.
  // Context and trial limits precede the allocations. No closed ancestor
  // should hide the question or intercept the existing deep link.
  let html=once(original,old,'');
  html=once(html,tools,hello);
  if(tech){
    html=once(html,'<a data-msg="home.ask" href="#journal/general">Questions &amp; ideas</a>',
      '<a data-msg="nav.guide" href="codes.html" data-cross>Developer guide</a>');
  }else{
    html=once(html,'data-msg="guide.start" href="#quickstart"','data-msg="guide.start" href="#architecture"');
    const test='<p data-msg="guide.run">';
    html=once(html,test,'<p data-msg="guide.read">The public Journal is for conversation. You can read without signing in. Testing contracts requires a separate local setup. Use disposable test accounts only.</p>'+test);
  }
  const end=tech?'<section id="privacy" class="access-pair">':'<details id="words" class="access-detail">';
  // The mobile Journal reuses this toolbar below the feed. Keep it a
  // direct child of main so a closed home disclosure cannot hide it.
  return once(html,end,settings+'\n  '+tools+'\n  '+end);
}
