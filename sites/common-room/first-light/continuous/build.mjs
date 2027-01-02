// Apply to an exact Reading 17.4.20 source tree. No remote access, project
// metadata or user records. Validate every input before changing any file.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,lstatSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const own=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const json=f=>JSON.parse(own(f));
const digest=s=>createHash('sha256').update(s).digest('hex');
const baseline=json('baseline.json'), changes=json('changes.json');
const words=json('words.json');
const old='Reading 17.4.20 · First Light · 6fea0a3dc0 · 2027-01-02';
export function version(rev){
  assert.match(rev,/^[0-9a-f]{40}$/);
  return 'Reading 17.4.21 · First Light · '+rev.slice(0,10)+' · 2027-01-02';
}
const once=(s,from,to)=>{
  assert.equal(s.split(from).length,2,'missing or ambiguous '+from.slice(0,80));
  return s.replace(from,()=>to);
};
export const tours=json('../newcomers/tours.json');
assert.equal(Object.keys(tours).length,29);
assert.deepEqual(Object.keys(words).sort(),Object.keys(tours).sort());
for(const [code,row] of Object.entries(tours)){
  const w=words[code];
  assert.equal(w.length,17);
  assert(w.every(v=>typeof v==='string'&&v.trim()&& !/[<>]/.test(v)));
  for(const i of [2,3,5,12])assert.equal(w[i].split('{n}').length,2);
  row[10]=w[16];
  row.push(w[14],w[15]);
}
Object.assign(tours.en,{
  0:'How to read, join in or practise',
  1:'Try it on a computer · Instructions in English',
  2:'The Journal collects public posts from across the site. Open Replies under a post to read the conversation. You can switch a translation back to the original.',
  3:'Boards group posts by topic. Choose a board, then a topic. Sign in only to write. Everyone can read posts and replies, including in Whispers.',
  4:'A, B and C are made-up accounts. Switch between them to see who pays and who earns. No real wallet or money is involved.',
  5:'On a computer with Node.js 24.20.0 and a browser, try a sample post. No wallet or blockchain node needed.',
  6:'In a separate folder, follow a made-up name through three owners offline. No report is needed.',
  7:'Compare the historical sample with the file you have. A match checks the file. It cannot tell you which history to trust.',
  9:'Follow a fictional name',
  11:'Open Commons in the local demo, type a post and choose Review CAW. Check the simulated 5,000 CAW total and select Cancel.'
});
Object.assign(tours.ja,{
  0:'投稿の読み方と参加のしかた',
  1:'パソコンで試してみる（手順は英語）',
  2:'「みんなの投稿」ではログインせずに読めます。投稿の下にある「返信一覧」で会話をたどれます。翻訳した文章は原文に戻せます。',
  3:'「掲示板」では話題ごとに読めます。掲示板を選び、話題を開きます。投稿や返信にはログインが必要です。「ささやき」も含め、書いた内容は誰でも読めます。',
  4:'A・B・C は練習用の口座です。切り替えて、誰が支払い、誰が受け取るかを見てみましょう。実際のお金もウォレットも使いません。',
  5:'パソコンで Node.js 24.20.0 とブラウザを使い、投稿を試します。ウォレットやブロックチェーンのノードは不要です。',
  6:'別のフォルダーで、架空の名前が3人の間を移る過程をオフラインで確認します。報告は不要です。',
  7:'過去のサンプルと手元のファイルを照合します。内容が一致しても、どの履歴を信頼できるかまでは分かりません。',
  8:'開発者がいなくても別の人が記録を復元できるか、最優先で確認したいと考えています。現在は保留中で、募集や停止の予定はありません。',
  9:'架空の名前の履歴をたどる',
  10:'長文は区切りを確認してから投稿できます。「みんなの投稿」や「掲示板」では1つの投稿として読めます。',
  11:'手元のデモで Commons に投稿文を入力し、Review CAW を選びます。練習用の合計 5,000 CAW を確認して Cancel を選びます。'
});
const badge='<bdi class="trail-en" translate="no">EN</bdi>';
const purpose=(n,tag='p')=>'<'+tag+' class="trail-purpose" data-tour-text="'+n+'">'+tours.en[n]+'</'+tag+'>';
function front(html,dev){
  // The illustrated and plain layouts expose different parts of the mast.
  // Keep the first action useful without making visitors read a setup guide.
  const lead=dev?'guide.lead':'home.lead';
  const prior=html.match(new RegExp('<p data-msg="'+lead+'">[^<]+</p>'))[0];
  html=once(html,prior,purpose(dev?13:12));
  html=once(html,'<div class="fl-opening">',purpose(dev?13:12)+'\n  <div class="fl-opening">');
  const previous=json('../newcomers/tours.json').en;
  html=html.replace(/(<span data-tour-text="(\d+)">)([^<]+)<\/span>/g,(_,tag,n,caption)=>{
    assert.equal(caption,previous[n]);
    return tag+tours.en[n]+'</span>';
  });
  if(dev){
    const jump='<a href="#question-05" class="primary"><span data-q5="title">Who earns a like?</span></a>';
    html=once(html,'<a data-msg="guide.start" href="technical.html#quickstart" hreflang="en" class="primary">Start locally</a>',jump);
    html=once(html,'<h1 data-msg="nav.guide">Developer guide</h1>','<h1 data-msg="home.what">What is CAW?</h1>');
    html=once(html,'<span data-msg="guide.start">Start locally</span><span class="fl-arrow"','<span data-msg="guide.start">Start locally</span> '+badge+'<span class="fl-arrow"');
    html=html.replaceAll('href="technical.html#quickstart">','href="technical.html#quickstart" hreflang="en">')
      .replaceAll('href="technical.html#evidence">','href="technical.html#evidence" hreflang="en">');
    const cluster=html.match(/<ul class="fl-choices" role="list">[\s\S]+?<\/ul>/)[0];
    const [journal,local,evidence]=cluster.match(/<li>[^\n]+<\/li>/g);
    const first=evidence.replace('<a href="#verify"><span data-msg="guide.verification">What has been verified?</span>',
      '<a href="#question-05"><span data-q5="title">Who earns a like?</span>')
      .replace('<a href="#question-05"><span data-q5="title">Who earns a like?</span></a>',
        '<a href="#verify"><span data-msg="guide.verification">What has been verified?</span></a>');
    assert(first!==evidence);
    html=once(html,cluster,'<ul class="fl-choices" role="list">\n    '+[first,journal,local].join('\n    ')+'\n  </ul>');
    html=once(html,'<p><span data-tour-text="11">','<p><span data-tour-text="5">'+tours.en[5]+'</span> <span data-tour-text="11">');
  }else{
    const boardLine='<li><bdi aria-hidden="true">03</bdi>';
    html=once(html,boardLine,'<li class="trail-thread"><bdi aria-hidden="true">↳</bdi><p data-tour-text="10">'+tours.en[10]+'</p></li>'+boardLine);
  }
  html=once(html,'<p class="trail-news"><span data-tour-text="10">'+tours.en[10]+'</span>',
    '<p class="trail-news"><a href="https://cawmmunity.tech/#journal" data-cross><span data-tour-text="10">'+tours.en[10]+'</span></a>');
  return html;
}
function searchLink(s){
  // Formerly “Archive recovery test” in the reader. This link opens an
  // English, fictional, single-name practice exercise on the local machine.
  const line=s.split('\n').find(line=>line.startsWith('  const words={"en":["Search loaded posts"'));
  const rows=JSON.parse(line.slice(line.indexOf('{'),-1));
  for(const [code,row] of Object.entries(rows)){
    assert(tours[code]&&typeof row[9]==='string');
    row[9]=tours[code][9]+' (EN)';
  }
  return once(s,line,'  const words='+JSON.stringify(rows)+';');
}
export function prepare(root,key,rev){
  assert(key==='tech'||key==='codes');
  const stamp=version(rev),files=new Map(),assets=new Map(),base=baseline[key];
  for(const part of ['', 'public',...(key==='tech'?['drizzle']:[])])assert(lstatSync(join(root,part)).isDirectory());
  for(const [name,pin] of Object.entries(base)){
    const file=join(root,name);
    assert(lstatSync(file).isFile());
    const data=readFileSync(file);
    assert.equal(digest(data),pin,'Unexpected base '+name);
    files.set(name,data.toString('utf8'));
  }
  const extra=(name,data)=>{
    assert(!existsSync(join(root,name)),'Already present '+name);
    assets.set(name,data);
  };
  for(const [file,input] of files){
    if(!file.endsWith('.html'))continue;
    const main=!/(technical|reference)\.html$/.test(file);
    const dev=file==='public/index.html'?key==='codes':file==='public/codes.html';
    let html=main?front(input,dev):input;
    assert.equal(html.split(old).length,main?4:3);
    html=html.replaceAll(old,stamp);
    if(main&&key==='tech'){
      html=once(html,'<script src="i-veil.js" defer></script>',
        '<script src="continuous.js" defer></script>\n  <script src="i-veil.js" defer></script>');
      html=once(html,'</head>','  <link rel="stylesheet" href="continuous.css">\n</head>');
    }
    assets.set(file,html);
  }
  assets.set('public/tours.js',once(own('../newcomers/tours.js'),'/*CATALOG*/null',JSON.stringify(tours)));
  assets.set('public/tours.css',files.get('public/tours.css')+'\n'+own('entrance.css'));
  assets.set('public/reading.js',searchLink(files.get('public/reading.js')));
  if(key==='tech'){
    const rules=own('segments.js');
    extra('drizzle/0003_thread_sizes.sql',own('0003_thread_sizes.sql'));
    extra('public/continuous.css',own('surface.css'));
    extra('public/continuous.js','(()=>{\n'+rules+'\n'+once(own('editor.js'),'/*WORDS*/null',JSON.stringify(words))+'\n})();\n');
    for(const [name,edits] of Object.entries(changes)){
      const server=name==='flock-api.mjs',target=server?name:'public/'+name;
      let data=files.get(target);
      for(const [before,after] of edits)data=once(data,before,after);
      if(server)data=rules+'\n'+data;
      assets.set(target,data);
    }
  }
  return {key,stamp,assets};
}
export function apply(root,key,rev){
  const {stamp,assets}=prepare(root,key,rev),result={};
  for(const [f,s] of assets){
    const file=join(root,f);
    writeFileSync(file,s,{flag:Object.hasOwn(baseline[key],f)?'w':'wx'});
    assert.equal(digest(readFileSync(file)),digest(s));
    result[f]=digest(s);
  }
  return {key,stamp,result};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,5,'node build.mjs SITE_ROOT tech|codes REVISION');
  console.log(JSON.stringify(apply(resolve(process.argv[2]),process.argv[3],process.argv[4])));
}
