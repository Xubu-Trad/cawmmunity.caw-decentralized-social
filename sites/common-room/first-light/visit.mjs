// Journal translation and same-tab continuity. Only the release builder runs this module.
import assert from 'node:assert/strict';

// Offline English for complete Japanese expressions often seen in feedback.
// No post IDs, names, profile lookups, remote calls or partial guesses.
// A continuation may ONLY be paired with the endings listed on its row.
export function phrasebook(){
  const pairs=new Map([
    ['テスト投稿','Test post'],['テストです','This is a test'],['投稿テスト','Posting test'],
    ['こんにちは','Hello'],['テスト','Test'],['動作確認','Checking that it works'],['返信テスト','Reply test'],['翻訳テスト','Translation test'],
    ['翻訳できますか','Can you translate this'],['日本語を英語に翻訳できますか','Can you translate Japanese into English'],
    ['英語に翻訳できません','I can’t translate this into English'],['翻訳できません','I can’t translate this'],
    ['ログイン','Sign in'],['ログアウト','Sign out'],['ログインについて','About signing in'],
    ['ログインについての質問','A question about signing in'],['ログインの問題','Trouble signing in'],['ログインできました','I was able to sign in'],
    ['ログインできません','I can’t sign in'],['ログインできない','I can’t sign in'],
    ['ログインできています','I can sign in'],['ログインできていますか','Can you sign in'],
    ['ログインのたびに','Every time I sign in'],['ログアウトされました','I was signed out'],
    ['エラーが表示されます','I get an error'],['エラーが出ます','I get an error'],
    ['問題ありません','No problems here'],['問題なく動きます','It works for me'],
    ['私もです','Me too'],['私も同じです','It’s the same for me'],['同じ問題があります','I have the same problem'],
    ['投稿できました','I was able to post'],['投稿できません','I can’t post'],['返信できません','I can’t reply'],
    ['画像が表示されません','The image isn’t showing'],['画像が見えません','I can’t see the image'],
    ['画像を投稿できません','I can’t post an image'],['修正ありがとうございます','Thank you for the fix'],
    ['対応ありがとうございます','Thank you for looking into it'],['いつもありがとうございます','Thanks for all you do'],
    ['はじめまして','Nice to meet you'],['よろしくお願いします','I look forward to joining in'],
    ['こんにちは世界','Hello world'],['皆さんこんにちは','Hello everyone'],['お疲れ様です','Thanks for your hard work'],
    ['おはようございます','Good morning'],['こんばんは','Good evening'],['ありがとうございます','Thank you'],
    ['素晴らしい','Wonderful'],['いいですね','That’s great'],['楽しみです','I’m looking forward to it'],
    ['応援しています','I’m rooting for you'],['頑張ってください','Keep it up'],
    ['確認しました','I checked it'],['見えていますか','Can you see this'],['読みやすいです','It’s easy to read'],
    ['日本語で投稿します','I’m posting in Japanese'],['よろしくお願いいたします','I look forward to joining in'],
    ['マニフェストを読みました','I read the manifesto'],['分散化について','About decentralization'],
    ['手数料について','About fees'],['復元について','About recovery'],['質問です','I have a question']
  ]);
  function add(starts,ends){
    for(const [a,b] of starts)for(const [c,d] of ends)pairs.set(a+c,b+d);
  }
  const auth=[
    ['ログアウトされます','I get signed out'],
    ['エラーが発生します','I get an error'],
    ['エラー番号が表示されます','I see an error number'],
    ['サポート問い合わせ用のエラー番号が表示されます','I see an error number to give to support']
  ];
  add([['認証操作後に、','After I authenticate, '],['認証後、','After authentication, '],
    ['ログイン後、','After I sign in, '],['しばらくすると、','After a while, '],['','']],auth);
  add([['私は','I '],['','I ']],[[ 'ログインを試しました','tried to sign in'],['ログインできませんでした','couldn’t sign in'],['再ログインしました','signed in again']]);
  add([['ログインできることもあるのですが、','Sometimes I can sign in, but '],['','']],[
    ['いつの間にかログアウトされていて、','I get signed out without noticing. '],
    ['すぐにログアウトされてしまい、','I get signed out right away. ']
  ].flatMap(([a,b])=>[
    [a+'再度ログインしようとするとエラーが発生することが頻繁にあります。',b+'I often get an error when I try to sign in again.'],
    [a+'再度ログインできません。',b+'I can’t sign back in.']
  ]));
  add([['私はYubiKeyを使用しているので、','I use a YubiKey, so '],
    ['セキュリティキーを使っているので、','I use a security key, so ']],[
    ['何度もログインするのは少し面倒に感じています','having to sign in over and over is a bit of a hassle'],
    ['何度もログインするのは大変です','repeated sign-ins are a pain']
  ]);
  add([['もっと気軽に会話に参加できるよう、','To make it easier to join the conversation, '],
    ['','']],[
    ['ログインが安定すると嬉しいです','I’d appreciate more reliable sign-in'],
    ['改善をお願いします','I’d appreciate an improvement']
  ]);
  add([['皆さんは','Is everyone else '],['皆さんも','Is everyone else ']],[
    ['問題なくログインできていますか','able to sign in without any trouble'],
    ['ログインできていますか','able to sign in'],
    ['同じですか','having the same experience']
  ]);
  return function english(text){
    text=text.normalize('NFC');
    if(!/[\u3040-\u30ff]/u.test(text))return null;
    const group=/(?:テスト投稿|TEST|[\s_*\p{Extended_Pictographic}\u200d\ufe0f])+/gu;
    if(text.match(group)?.[0]===text)return text.replaceAll('テスト投稿','Test post');
    const out=[];
    for(const line of text.match(/[^。！？!?]+[。！？!?]*|[。！？!?]+/gu)||[]){
      const part=line.trim(),body=part.replace(/[。！？!?]+$/u,'');
      const end=part.slice(body.length).replaceAll('。','.').replaceAll('！','!').replaceAll('？','?');
      const value=pairs.get(part)??(pairs.has(body)?pairs.get(body)+end:null);
      if(!value)return null;
      out.push(value);
    }
    return out.length?out.join(' '):null;
  };
}

// Each visible action uses the chosen source directly in the tap event.
// Never wait on language detection before starting a requested download.
function chooseReading(reason,detected,canDownload=false){
  if(!active())return;
  const from=detected||manualFrom||localHint(original)||selectedDefault(target);
  const supportedHere=supported(window.Translator);
  const controls=el('div','passage-controls');
  const action=(key,act)=>{
    const b=field('button',key,'passage-action');
    b.type='button';
    b.onclick=act;
    return b;
  };
  if(canDownload&&from&&supportedHere){
    const dl=action('download',()=>translate(source,from,true,true));
    dl.dataset.fetchPack='';
    dl.append(document.createTextNode(' · '+from+' → '+target));
    controls.append(dl);
    if(download&&reason===t('notReady'))controls.append(field('small','notReady','r-limits'));
  }
  const more=el('details','r-translator');
  more.append(field('summary',canDownload?'globe.from':'translateNow'));
  if(!canDownload&&reason!==t('translateNow'))more.append(el('small','r-reason',reason));
  if(supportedHere){
    const l=el('label'),pick=optionList(from&&names.some(([id])=>from===id)?from:(target==='en'?'ja':'en'));
    for(const n of [...pick.options])if(n.value===target)n.remove();
    if(!pick.value)pick.selectedIndex=0;
    l.append(field('span','globe.from'),pick);
    const go=action('translateNow',()=>translate(source,pick.value,false,true));
    more.append(l,go,field('small','localOnly'));
  }else more.append(field('small','support','r-limits'));
  const select=action('visit.select',()=>{
    if(!source.isConnected||data.box!==box||ui.language!==target)return;
    const selection=window.getSelection();
    if(!selection)return;
    const range=document.createRange();
    range.selectNodeContents(source);
    selection.removeAllRanges();selection.addRange(range);
  });
  more.append(select,field('small','visit.selection','r-limits'));
  controls.append(more);box.replaceChildren(controls);
  if(once&&!canDownload)more.open=true;
}

export function quickReading(source){
  let code=source;
  function patch(a,b){
    assert.equal(code.split(a).length,2,a.slice(0,64));
    code=code.replace(a,()=>b);
  }
  const marker='function translate(source,manualFrom,download=false,once=false){';
  patch(marker,phrasebook.toString()+'\nconst englishPhrase=phrasebook();\n'+marker);
  const from=code.indexOf('  function choice(reason,detected,canDownload=false){');
  const to=code.indexOf('  function ignore()',from);
  assert(from>0&&to>from);
  patch(code.slice(from,to),chooseReading.toString().replace('chooseReading','choice')+'\n');
  patch("  if(!automatic&&!once){choice(t('translateNow'));return}",[
    "  if(!automatic&&!once){",
    "    const btn=field('button','translateNow','passage-action');btn.type='button';",
    "    btn.onclick=()=>translate(source,localHint(original)||undefined,false,true);",
    "    box.replaceChildren(btn);return;",
    "  }"
  ].join('\n'));
  patch("  const quick=phrases.map(chunk=>offline(chunk,target,manualFrom));",[
    "  const quick=phrases.map(chunk=>offline(chunk,target,manualFrom)??(",
    "    target==='en'&&(!manualFrom||base(manualFrom)==='ja')?",
    "    (chunk==='TEST'?chunk:englishPhrase(chunk)):null));"
  ].join('\n'));
  patch("    let detector,translator,from=manualFrom;",[
    "    let detector,translator,from=manualFrom||(localHint(original)==='ja'?'ja':'');",
    "    let timed=false;",
    "    const alarm=setTimeout(()=>{if(active()){timed=true;choice(t('notReady'),from,download);ctrl.abort()}},download?120000:25000);",
    "    const progress=()=>{if(active()&&!timed){",
    "      const label=field('small','preparing');label.setAttribute('role','status');",
    "      const bar=el('progress','passage-load');bar.max=1;bar.setAttribute('aria-label',t('preparing'));",
    "      box.replaceChildren(label,bar);return bar;",
    "    }};"
  ].join('\n'));
  patch("from,status==='downloadable'", "from,status==='downloadable'||status==='downloading'");
  patch("      translator=await local.create({...pair,signal});",[
    "      const bar=download?progress():null;",
    "      const settings={...pair,signal};",
    "      if(bar)settings.monitor=m=>m?.addEventListener?.('downloadprogress',e=>{",
    "        if(active()&&Number.isFinite(e.loaded))bar.value=Math.min(1,Math.max(0,e.loaded));",
    "      });",
    "      translator=await local.create(settings);",
    "      if(active())box.replaceChildren(field('small','globe.busy'));"
  ].join('\n'));
  patch("    }catch{if(active())choice(t('notReady'),from)}\n    finally{try{detector?.destroy()}catch{}try{translator?.destroy()}catch{}}",
    "    }catch(e){if(active())choice(t('notReady'),from,download||e?.name==='NotAllowedError')}\n    finally{clearTimeout(alarm);try{detector?.destroy()}catch{}try{translator?.destroy()}catch{}}");
  return code;
}

// Optional same-tab refresh. Dispatch alone decides who is signed in.
// A challenge is just a public random salt. The client stores neither the
// user's identity nor the server's session/context. An answer to this
// comparison is never accepted as proof of membership by the server.
export async function comparisonFor(principal,origin,salt,tag){
  const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest(
    'SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
  const proof=await digest('CAW.Journal.view.1/'+origin+'/'+salt+'/'+principal);
  const check=await digest('CAW.Journal.reload.1/'+salt+'.'+proof);
  return digest('CAW.Journal.answer.1/'+tag+'/'+check);
}
export function refreshReader(source){
  const start="    const me = principal && await first(";
  const insert=[
    "    if (request.headers.has('X-CAW-Recheck')) {",
    "      const priorSalt=request.headers.get('X-CAW-Recheck');",
    "      if (!principal || intent!=='enter' || request.method!=='GET' || url.search!=='?presence=1' ||",
    "          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(priorSalt))",
    "        return fail('Refresh your profile first.',409);",
    "      const answer=await comparisonFor(principal,url.origin,priorSalt,visit);",
    "      headers['X-CAW-Rechecked']=answer;",
    "    }",
    ""
  ].join('\n');
  assert.equal(source.split(start).length,2);
  assert(source.indexOf(start)>source.indexOf("if (intent !== 'public' && !user)"));
  const vary="X-CAW-Page, X-CAW-Context'";
  assert.equal(source.split(vary).length,2);
  const made=comparisonFor.toString()+'\n'+source
    .replace(vary,"X-CAW-Page, X-CAW-Context, X-CAW-Recheck'")
    .replace(start,()=>insert+start);
  assert.equal(made.slice(made.indexOf(start)),source.slice(source.indexOf(start)));
  return made;
}

// One short-lived comparison across a real reload. Default off. The
// optional hint is consumed on arrival, before drawing the guest page.
// A restore or shared link cannot ask the server about an account.
function refreshOnce(){
  const key='caw.journal.reload.1';
  const limit=5*60*1000;
  let serial=0,armed=false,prepared=null,running=false,notice=false;
  const remove=()=>cache(key,null);
  const validSalt=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
  const validHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
  function take(){
    const raw=cache(key);
    if(!remove()||!raw||raw.length>300||next||retryTime||window.self!==window.top||
       performance.getEntriesByType('navigation')[0]?.type!=='reload')return null;
    try{
      const m=JSON.parse(raw);
      if(!m||typeof m!=='object'||!validSalt(m.salt)||!validHash(m.check)||
         m.end!==lastEnd()||!Number.isSafeInteger(m.at)||m.at<=0)return null;
      const age=readTime(false)-m.at;
      if(!Number.isFinite(age)||age<0||age>=limit)return null;
      return {...m,age,seen:performance.now()};
    }catch{return null}
  }
  let offer=take();
  function current(item){
    if(!item||item.end!==lastEnd())return false;
    const age=readTime(false)-item.at,elapsed=performance.now()-item.seen;
    return age>=item.age&&age<limit&&elapsed>=0&&item.age+elapsed<limit;
  }
  function stop(){
    serial++;armed=false;prepared=null;offer=null;running=false;notice=false;
    remove();
    for(const box of document.querySelectorAll('[data-recheck-slot]'))box.remove();
  }
  async function prepare(context){
    if(!armed||!context)return;
    const cycle=serial;
    const salt=context.split('.')[0];
    try{
      const bytes=new TextEncoder().encode('CAW.Journal.reload.1/'+context);
      const sum=await crypto.subtle.digest('SHA-256',bytes);
      const check=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
      if(cycle===serial&&context===accountContext&&armed&&scope!=='public'&&scope!=='enter')
        prepared={salt,check};
    }catch{if(cycle===serial)prepared=null}
  }
  function store(event){
    const at=readTime(true);
    const entry=armed&&prepared&&!event.persisted&&localEnd===lastEnd()&&
      Number.isSafeInteger(at)&&scope!=='public'&&scope!=='enter'&&accountContext&&
      !prompt?.open&&!running? JSON.stringify({...prepared,at,end:localEnd}):null;
    stop();
    if(entry)cache(key,entry);
  }
  function consent(){
    const label=document.createElement('label');
    label.className='journal-refresh-choice';
    const box=document.createElement('input');
    box.type='checkbox';box.autocomplete='off';box.checked=false;
    label.append(box,bind(document.createElement('span'),'visit.allow'));
    return {label,enable:()=>{armed=box.checked}};
  }
  function eligible(req){
    return running&&req.serial===serial&&scope==='public'&&window.top===window.self&&
      !document.hidden&&req.route===location.href&&current(req.item);
  }
  async function matches(req,tag,answer){
    if(!eligible(req)||!validHash(answer))return false;
    const bytes=new TextEncoder().encode('CAW.Journal.answer.1/'+tag+'/'+req.item.check);
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    const expected=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    return eligible(req)&&expected===answer;
  }
  async function check(event){
    if(!event.isTrusted||document.hidden||scope!=='public'||running||window.top!==window.self)return;
    const item=offer;
    if(!current(item)){
      stop();notice=true;window.dispatchEvent(new HashChangeEvent('hashchange'));return;
    }
    dismiss();
    const dialog=document.createElement('dialog');
    confirmation=dialog;dialog.dataset.localChoice='';
    dialog.setAttribute('aria-describedby','recheck-body');
    dialog.setAttribute('aria-labelledby','recheck-title');
    const title=bind(document.createElement('h2'),'visit.resume');
    title.id='recheck-title';
    const copy=bind(document.createElement('p'),'visit.same');
    copy.id='recheck-body';
    const no=bind(document.createElement('button'),'tab.guest');
    no.type='button';no.autofocus=true;
    const cancel=()=>{dismiss();stop()};
    no.onclick=cancel;
    dialog.addEventListener('cancel',e=>{e.preventDefault();cancel()});
    const yes=bind(document.createElement('button'),'tab.continue');
    yes.type='button';yes.dataset.recheckHere='';
    yes.onclick=async e=>{
      if(!e.isTrusted||document.hidden||!dialog.open||confirmation!==dialog||
          offer!==item||scope!=='public'||running||window.top!==window.self)return;
      dismiss();
      leave({redraw:false});
      running=true;
      const req={serial,item,route:location.href};
      try{
        if(!eligible(req))throw Error('Expired.');
        await api('presence=1',undefined,true,req);
        if(req.serial!==serial)return;
        armed=true;prepare(accountContext);
      }catch{
        if(req.serial!==serial)return;
        notice=true;
      }finally{
        if(req.serial===serial){
          running=false;
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
      }
    };
    const choices=document.createElement('div');choices.append(no,yes);
    dialog.append(title,copy,choices);document.body.append(dialog);dialog.showModal();
  }
  function controls(root){
    const bar=root.querySelector('.door-bar[data-member="guest"]');
    if(!bar)return;
    if(offer&&!current(offer)){offer=null;notice=true}
    if(!offer&&!notice)return;
    const box=document.createElement('div');
    box.dataset.recheckSlot='';
    if(notice){
      box.setAttribute('role','status');
      box.append(bind(document.createElement('span'),'visit.failed'));
    }else{
      const resume=bind(document.createElement('button'),'visit.resume');
      resume.type='button';resume.dataset.recheck='';resume.onclick=check;
      box.append(resume);
    }
    bar.after(box);
  }
  function interrupt(){
    if(running)leave({redraw:true});
    if(confirmation?.querySelector('[data-recheck-here]'))dismiss();
  }
  window.addEventListener('hashchange',interrupt);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
  return {prepare,consent,store,controls,stop,eligible,matches};
}

export function refreshControls(source){
  let code=source;
  function patch(a,b){
    assert.equal(code.split(a).length,2,a.slice(0,75));
    code=code.replace(a,()=>b);
  }
  patch("    sessionStorage.removeItem('caw.journal.choice.1');","    sessionStorage.removeItem('caw.journal.choice.1');\n    sessionStorage.removeItem('caw.journal.reload.1');");
  // Any copied URL, invalid arrival or navigation back must stay a guest.
  patch('  const next=arrival();',"  const hasReturn=new URL(location.href).searchParams.has('journal-entry');\n  const next=arrival();\n"+refreshOnce.toString()+"\n  const refreshTab=refreshOnce();");
  patch('raw.length>300||next||retryTime','raw.length>300||hasReturn||next||retryTime');
  patch('  function leave({announce=false,redraw=true}={}) {',
    '  function leave({announce=false,redraw=true,leavingTab=false}={}) {\n    if(!leavingTab)refreshTab.stop();');
  patch("    const copy=bind(document.createElement('p'),'tab.notice');",
    "    const repeat=refreshTab.consent();\n    const copy=bind(document.createElement('p'),'tab.notice');");
  patch("      writeChoice('enter');","      repeat.enable();\n      writeChoice('enter');");
  patch('    dialog.append(title,copy,actions);','    dialog.append(title,copy,repeat.label,actions);');
  patch('  async function api(params,data,checking=false) {',
    '  async function api(params,data,checking=false,recheck=null) {');
  patch('    const view=scope;',"    if(recheck&&(!checking||data||params!=='presence=1'||!refreshTab.eligible(recheck)))throw Error('Sign in first.');\n    const view=recheck?'enter':scope;");
  patch("      headers['X-CAW-Page']='16';","      headers['X-CAW-Page']='16';\n      if(recheck)headers['X-CAW-Recheck']=recheck.item.salt;");
  patch("          if(scope!=='enter')throw Error('Refresh your profile first.');",
    "          if(recheck){\n"+
    "            if(!await refreshTab.matches(recheck,tag,res.headers.get('X-CAW-Rechecked')))\n"+
    "              throw Error('Refresh your profile first.');\n"+
    "          }else if(scope!=='enter')throw Error('Refresh your profile first.');");
  patch("          writeChoice(String(actor));",
    "          writeChoice(String(actor));\n          if(!recheck)refreshTab.prepare(received);");
  patch("  window.addEventListener('pagehide',()=>{\n    dismiss();\n    if(scope==='public') return;",
    "  window.addEventListener('pagehide',event=>{\n    dismiss();\n    refreshTab.store(event);\n    if(scope==='public') return;");
  patch('    leave({redraw:false});\n    redrawing=true;', '    leave({redraw:false,leavingTab:true});\n    redrawing=true;');
  patch("      const description=root.querySelector('.about-journal');",
    "      refreshTab.controls(root);\n      const description=root.querySelector('.about-journal');");
  assert.equal(code.split("L('door.out')+signIn").length,3);
  code=code.replaceAll("L('door.out')+signIn","L('visit.guest')+signIn");
  const help='<span class="door-picker" data-msg="door.picker"></span>';
  assert.equal(code.split(help).length,3);
  code=code.replaceAll(help,help+' <span class="support-route"><span data-msg="visit.support"></span> <a target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" href="https://help.openai.com/">OpenAI Support ↗</a></span>');
  return code;
}
