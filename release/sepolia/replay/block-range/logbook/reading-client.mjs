// Only pure, reviewed code enters the page. Archive text is data and
// remains inside text nodes. There is no server or connection to a wallet.
export function paint(journalJPEG,keccak){
  'use strict';
  const el=(name,cls,txt)=>{
    const e=document.createElement(name);
    if(cls)e.className=cls;
    if(txt!==undefined)e.textContent=txt;
    return e;
  };
  const byId=id=>document.getElementById(id);
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(
    Uint8Array.from(atob(byId('view').content.textContent),c=>c.charCodeAt(0))));
  byId('view').remove();
  let ja=false,tab='posts',query='',chosen=null;
  const openImages=new Map();
  const t=(en,jp)=>ja?jp:en;
  const past=data.schema==='caw/past-reading/1';
  const when=()=>past?t('Holder at block '+data.blocks,'ブロック'+data.blocks+'時点の保有者'):
    t('Holder at recovery','復元時の保有者');
  const id=(s,short=false)=>{
    const v=el('bdi','mono',!short?s:s.slice(0,8)+'…'+s.slice(-6));
    v.dir='ltr';
    return v;
  };
  const token=n=>{
    const x=BigInt(n).toString().padStart(19,'0');
    const y=x.slice(-18).replace(/0+$/,'');
    return BigInt(x.slice(0,-18)).toLocaleString(ja?'ja-JP':'en-US')+(y?'.'+y:'');
  };
  const point=a=>t('Block ','ブロック ')+a.height+' / '+t('index ','位置 ')+a.index;
  function period(n){return t('Period ','保有期 ')+n}
  function button(label,run,cls=''){
    const b=el('button',cls,label);b.type='button';b.addEventListener('click',run);return b;
  }
  const times=new Map(data.blockTimes??[]);
  let localTime=false,spelling='',problem=false;
  const clocks=new Map();
  const displayTime=height=>{
    const raw=times.get(height);
    if(!raw)return null;
    if(!/^[1-9][0-9]{0,11}$/.test(raw)||Number(raw)>253402300799)
      return el('small','stamp',t('Block seconds ','ブロック秒 ')+raw);
    const date=new Date(Number(raw)*1000),iso=date.toISOString();
    let value=iso.slice(0,10)+' · '+iso.slice(11,19)+' UTC';
    try{
      const key=Number(ja)*2+Number(localTime);
      if(!clocks.has(key))clocks.set(key,new Intl.DateTimeFormat(ja?'ja-JP':'en-GB',{
        year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',
        second:'2-digit',hourCycle:'h23',timeZoneName:'short',...(localTime?{}:{timeZone:'UTC'})}));
      value=clocks.get(key).format(date);
    }catch{/* ISO in UTC if this reader does not have the locale. */}
    const stamp=el('time','stamp',value);
    stamp.dateTime=iso;stamp.title=iso+' · '+raw;
    return stamp;
  };
  const stamp=(box,n)=>{
    const time=displayTime(n);
    if(time)box.append(time);
  };
  // Addresses are numbered for this page only. An address can recur in
  // more than one period. It does not identify the person operating it.
  const wallets=new Map(),arrivals=new Set(),returns=new Set();
  function remember(a){
    if(a&&!wallets.has(a))wallets.set(a,wallets.size+1);
  }
  for(const m of [...data.changes].reverse()){
    remember(m.from);remember(m.to);
    arrivals.add(m.from);
    if(arrivals.has(m.to))returns.add(m.period);
    arrivals.add(m.to);
  }
  remember(past?data.ownerAtBlock:data.owner);
  for(const item of [...data.posts,...data.actions,...data.changes]){
    for(const address of [item.originalWriter,item.currentHolder,item.ownerAtBlock,item.actorHolder,
      item.recipientAtAction,item.recipientNow,item.recipientAtBlock,item.network?.networkPayer])remember(address);
  }
  function address(a){
    remember(a);
    const node=el('span','wallet');
    node.append(el('small','badge',t('Address ','アドレス ')+wallets.get(a)),id(a));
    return node;
  }
  const identify=(parent,name)=>{
    if(spelling&&name===data.name)parent.append(el('bdi','alias','@'+spelling));
  };
  function recognition(box){
    const fragment=el('section','recognize');
    if(times.size){
      stamp(fragment,data.blocks);
      const toggle=button(localTime?t('Use UTC','UTCで表示'):t('Use device time','端末の時刻で表示'),()=>{
        localTime=!localTime;render();byId('zone').focus();
      },'link');
      toggle.id='zone';
      fragment.append(toggle,el('p','foot',t('Trial block times can differ from when you wrote a post.',
        '試行チェーンのブロック時刻は実際の投稿時刻と異なる場合があります。')));
    }
    if(typeof keccak==='function'){
      const question=el('label','prompt',t('Remember the username?','ユーザー名を覚えていますか？'));
      question.htmlFor='local-spelling';
      const input=el('input','spelling');
      input.id='local-spelling';input.type='text';input.dir='ltr';input.maxLength=65;
      input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;
      input.setAttribute('autocorrect','off');
      input.setAttribute('translate','no');
      input.setAttribute('aria-describedby','local-result');
      input.placeholder=t('Name without @','@ を除いた名前');
      const feedback=el('div','match');
      feedback.id='local-result';feedback.setAttribute('role','status');
      const show=()=>{
        feedback.className=problem?'warn match':'match';
        feedback.textContent=problem?t('No match. Use 1–64 lowercase letters a–z or digits.',
          '一致しません。半角英小文字または数字で1～64文字を入力してください。'):
          spelling?t('Matches this ID · @','このIDと一致 · @')+spelling:
          t('Checked only on this page.','このページ内でのみ照合します。');
      };
      const check=()=>{
        const s=input.value;input.value='';
        const match=/^[a-z0-9]{1,64}$/.test(s)&&
          keccak('0x'+Array.from(s,c=>c.charCodeAt(0).toString(16)).join(''))===data.name;
        spelling=match?s:'';
        problem=!match;
        if(match){render();byId('forget-name').focus()}else{show();input.focus()}
      };
      if(spelling){
        const clear=button(t('Hide name','名前を隠す'),()=>{
          spelling='';problem=false;render();byId('local-spelling').focus();
        },'link');
        clear.id='forget-name';fragment.append(feedback,clear);
      }else{
        const go=button(t('Check name','名前を照合'),check,'link');go.id='check-name';
        input.addEventListener('keydown',e=>{
          if(e.key==='Enter'&&!e.isComposing){e.preventDefault();check()}
        });
        fragment.append(question,input,go,feedback);
      }
      show();
    }
    fragment.append(el('p','foot',t('Address numbers apply to this page. A name or address can change hands.',
      'アドレス番号はこのページ内のみ有効です。名前やアドレスを使う人は変わることがあります。')));
    box.append(fragment);
  }
  function line(parent,label,value){
    const r=el('div','row');
    const k=el('dt','',label),v=el('dd');
    v.append(value);r.append(k,v);parent.append(r);return v;
  }
  function origin(list,label,who,n){
    const r=line(list,label,address(who));
    r.append(el('small','period',period(n)));
  }
  function terms(list,net){
    if(!net)return;
    line(list,t('Network payer','ガスの支払元'),address(net.networkPayer));
    line(list,t('Network cost','ガス代'),net.networkChargeWei+' wei');
    line(list,t('Gas × price','ガス量 × 単価'),net.gasUsed+' × '+net.priceWei+' wei');
    line(list,t('Transaction','取引'),id(net.hash));
  }
  const labels=()=>({like:t('Like','いいね'),recaw:'reCAW',publish:t('Post','投稿'),
    follow:t('Follow','フォロー')});
  // Files are browser-local and temporary. The inventory records no
  // name, path, URL or bytes in storage. Recheck on every explicit view.
  const photos=new Set(data.posts.map(p=>p.photo).filter(Boolean));
  const copies=new Map();
  let pending=0,preview=0;
  async function jpeg(f){
    if(!f.size||f.size>maxBytes||f.type&&f.type!=='image/jpeg')throw Error();
    const raw=new Uint8Array(await f.arrayBuffer());
    if(raw.byteLength!==f.size||!journalJPEG(raw))throw Error();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),
      n=>n.toString(16).padStart(2,'0')).join('');
    if(!photos.has(hash))throw Error();
    return {hash,raw};
  }
  // Always compare the complete tuple, regardless of the current page,
  // search text or language. Never turn a pasted reference into a URL.
  const exact=new Map(data.posts.map(p=>[p.bookmark,p]));
  const pointer=/^caw1\/[0-9a-f]{64}\/0x[0-9a-f]{64}\/0x[0-9a-f]{64}$/;
  const issues=data.posts.filter(p=>p.reference==='missing'||p.reference==='unchecked');
  const absent=h=>!copies.get('first')?.has(h)&&!copies.get('reserve')?.has(h);
  function coverage(){
    const box=byId('coverage');
    box.hidden=tab!=='posts';box.replaceChildren();
    if(box.hidden)return;
    const note=el('details','crosscheck');
    const top=el('summary'),numbers=el('span','totals');
    const report=el('div','reference-list');
    const tip=el('p','muted',t(
      'Only this local copy is checked. A missing match can mean a different history, a different selection or a lost reference.',
      '手元のデータのみを照合します。一致しない場合は、履歴や選択範囲が異なるか、参照先が失われている可能性があります。'));
    const inbox=el('textarea');inbox.id='saved-links';inbox.rows=2;
    inbox.maxLength=6656;inbox.dir='ltr';inbox.spellcheck=false;
    for(const a of ['autocomplete','autocorrect','autocapitalize'])inbox.setAttribute(a,'off');
    inbox.setAttribute('translate','no');
    const label=el('label','',t('Saved references · one per line, up to 32','保存した参照 · 1行に1件、最大32件'));
    label.htmlFor=inbox.id;
    const result=el('div','ref-state');result.id='checked-links';
    result.setAttribute('role','status');
    const matches=el('div','reference-list');
    function clear(){result.replaceChildren();matches.replaceChildren()}
    inbox.addEventListener('input',clear);
    function open(row,label){return button(label,()=>showPost(row.id),'link')}
    const compare=button(t('Check on this device','この端末で照合'),()=>{
      const text=inbox.value;
      inbox.value='';clear();
      // Invalid input, excessive counts or partial pastes invalidate the
      // batch. Results contain line numbers and post numbers only.
      const rows=text.length<6656?text.trim().split(/\r?\n/).map(s=>s.trim()):[];
      if(!rows.length||rows.length>32||!rows.every(s=>pointer.test(s))){
        result.textContent=t('Use complete caw1 references only. No lines checked.',
          '完全なcaw1参照を入力してください。照合は行われませんでした。');return;
      }
      const unique=new Set(),missing=[];
      for(const [i,row] of rows.entries()){
        if(unique.has(row))continue;
        unique.add(row);
        const hit=exact.get(row);
        if(!hit)missing.push(i+1);
        else matches.append(open(hit,t('Line '+(i+1)+' · post '+hit.sequence,
          (i+1)+'行目 · 投稿 '+hit.sequence)));
      }
      result.textContent=t((unique.size-missing.length)+' of '+unique.size+' unique references matched',
        '一致した参照 '+(unique.size-missing.length)+' / '+unique.size+'件（重複を除く）')+
        (missing.length?t(' · no match on lines ',' · 一致なし（行） ')+missing.join(', '):'')+
        (past?t(' · earlier history only',' · 過去の履歴のみ'):'');
    });
    compare.id='compare-links';
    const reset=button(t('Clear','消去'),()=>{inbox.value='';clear();inbox.focus()},'link');
    reset.id='clear-links';
    top.append(el('span','',t('Check saved references','保存した参照の照合')),numbers);
    const row=el('div','ref-actions');row.append(compare,reset);
    note.append(top,tip,report,label,inbox,row,result,matches);
    note.addEventListener('toggle',()=>{if(!note.open){inbox.value='';clear()}});
    box.append(note);
    function inventory(){
      report.replaceChildren();
      const absentCount=Array.from(photos).filter(absent).length;
      const lost=issues.filter(p=>p.reference==='missing').length;
      const other=issues.length-lost;
      numbers.textContent=past?t('Through block '+data.blocks+' only','ブロック'+data.blocks+'まで'):
        lost||other||absentCount?t('Review gaps','未確認の項目あり'):t('Through block '+data.blocks,'ブロック'+data.blocks+'まで');
      const count=el('p','muted',t(
        'Unmatched pictures in local copies '+absentCount+' / '+photos.size+
          ' · missing parents '+lost+' · unchecked replies '+other,
        '手元のコピーで未確認の画像 '+absentCount+' / '+photos.size+
          '枚 · 返信元なし '+lost+'件 · 返信先未照合 '+other+'件'));
      count.id='loss-count';report.append(count);
      const affected=data.posts.filter(p=>p.photo&&absent(p.photo)||p.reference==='missing'||p.reference==='unchecked');
      // Keep the view bounded. The full counts above include every visible
      // row, even when the user has searched for a different post.
      for(const p of affected.slice(0,12)){
        const reason=[];
        if(p.photo&&absent(p.photo))reason.push(t('picture','画像'));
        if(p.reference==='missing')reason.push(t('missing parent','返信元なし'));
        if(p.reference==='unchecked')reason.push(t('unchecked reply','返信先未照合'));
        report.append(open(p,t('Post ','投稿 ')+p.sequence+' · '+reason.join(' / ')));
      }
      if(affected.length>12)report.append(el('p','muted',t('Showing the first 12 affected posts.',
        '該当する投稿のうち最初の12件を表示しています。')));
    }
    inventory();
    return inventory;
  }
  function localCopies(){
    const refreshCoverage=coverage();
    pending++;
    const box=byId('pictures');
    box.hidden=tab!=='posts'||!photos.size;box.replaceChildren();
    if(box.hidden)return;
    const tools=el('div','copies'),details=el('details','source-photos');
    const summary=el('summary');
    const explain=el('span','muted',t(
      'Pick up to 16 JPEGs per copy, 400 KiB each. Nothing leaves this page. A match checks the file now, not when it was saved.',
      '各コピーのJPEGを16枚まで選択できます（1枚400 KiB以内）。送信はしません。現在のファイルを照合するだけで、保存時期は確認できません。'));
    const status=el('span','muted');status.id='picture-result';status.setAttribute('role','status');
    const epoch={first:0,reserve:0};
    function counts(){
      refreshCoverage();
      let first=0,reserve=0;
      for(const h of photos){
        if(copies.get('first')?.has(h))first++;
        else if(copies.get('reserve')?.has(h))reserve++;
      }
      const left=photos.size-first-reserve;
      summary.textContent=t('Local pictures · '+(first+reserve)+' of '+photos.size,
        '手元の画像 · '+(first+reserve)+' / '+photos.size);
      status.textContent=t(first+' on first copy · '+reserve+' on reserve only · '+left+' unavailable',
        '最初のコピー '+first+'枚 · 予備のみ '+reserve+'枚 · 未確認 '+left+'枚');
    }
    const reset=button(t('Clear files','選択を解除'),()=>{
      pending++;copies.clear();counts();results();
    },'clear');
    reset.id='clear-photos';
    for(const key of ['first','reserve']){
      const file=el('input');
      file.type='file';file.accept='image/jpeg';file.multiple=true;file.id='photo-'+key;
      const label=el('label','load',key==='first'?t('First copy','最初のコピー'):t('Reserve','予備'));
      label.htmlFor=file.id;
      file.addEventListener('change',async()=>{
        const list=file.files;if(!list?.length)return;
        const token=pending,round=++epoch[key];
        // Each selection replaces its own side. Never keep an earlier
        // success for a missing or unreadable replacement.
        copies.delete(key);counts();results();
        if(list.length>16){
          file.value='';
          status.textContent+=' · '+t('Select at most 16 files.','16枚以内で選んでください。');
          return;
        }
        const selection=Array.from(list);file.value='';
        const selected=new Map();
        status.textContent=t('Checking locally…','照合中…');
        for(const f of selection){
          try{
            const {hash}=await jpeg(f);
            selected.set(hash,f);
          }catch{ /* No unverified file reaches the decoder. */ }
          if(token!==pending||epoch[key]!==round||!box.isConnected)return;
        }
        copies.set(key,selected);
        counts();results();
        const skipped=selection.length-selected.size;
        if(skipped)status.textContent+=' · '+t(skipped+' skipped or repeated',skipped+'件を除外（重複など）');
      });
      tools.append(file,label);
    }
    counts();tools.append(reset);
    details.append(summary,explain,tools,status);box.append(details);
  }
  function clearMedia(){
    preview++;
    for(const url of openImages.values())URL.revokeObjectURL(url);
    openImages.clear();
  }
  // Only a manually chosen local image can enter the decoder. Never turn
  // a link, a provider's content type or the original file name into a URL.
  function image(row){
    const box=el('div','media'),file=el('input');
    file.type='file';file.accept='image/jpeg';file.id='jpeg-'+row.sequence;
    const label=el('label','load',t('Check local JPEG','手元の画像を照合'));
    label.htmlFor=file.id;
    const status=el('span','muted',t('Image absent. Text recovered.','画像はありません。本文は復元済みです。'));
    status.setAttribute('role','status');
    const summary=el('details','checksum');
    summary.append(el('summary','',t('Expected SHA-256','画像の SHA-256')),id(row.photo));
    const release=()=>{
      const url=openImages.get(file);
      if(url)URL.revokeObjectURL(url);
      openImages.delete(file);
      box.querySelector('img')?.remove();
    };
    const drop=button(t('Detach','閉じる'),()=>{
      release();drop.hidden=true;file.value='';
      status.textContent=t('Image detached.','画像を閉じました。');file.focus();
    },'load');
    drop.hidden=true;
    const saved=copies.get('first')?.get(row.photo)??copies.get('reserve')?.get(row.photo);
    const main=copies.get('first')?.has(row.photo);
    const show=button(main?t('View first copy','最初のコピーを表示'):t('View reserve','予備を表示'),
      ()=>display(saved),'load');
    show.id='open-local-'+row.sequence;
    const second=main&&copies.get('reserve')?.get(row.photo);
    const also=button(t('View reserve','予備を表示'),()=>display(second),'load');
    also.id='open-reserve-'+row.sequence;
    async function display(f){
      if(!f||file.disabled)return;
      const serial=preview;
      file.disabled=true;show.disabled=also.disabled=true;drop.hidden=true;release();
      status.textContent=t('Checking locally…','照合中…');
      try{
        const {hash,raw}=await jpeg(f);
        if(hash!==row.photo||!box.isConnected||serial!==preview)throw Error();
        const url=URL.createObjectURL(new Blob([raw],{type:'image/jpeg'}));
        openImages.set(file,url);
        const img=el('img');
        img.alt=t('Local attachment to post ','手元にある添付画像 ')+row.sequence;
        img.src=url;await img.decode();
        if(!box.isConnected||serial!==preview||openImages.get(file)!==url||
          !img.naturalWidth||!img.naturalHeight||img.naturalWidth>1800||img.naturalHeight>1800)throw Error();
        box.append(img);drop.hidden=false;
        status.textContent=t('Image matches this post.','画像が投稿と一致しました。');
      }catch{
        release();status.textContent=t('Image refused. The post is unchanged.','画像を拒否しました。投稿は変わりません。');
      }finally{file.value='';file.disabled=false;show.disabled=also.disabled=false}
    }
    file.addEventListener('change',()=>display(file.files?.[0]));
    box.append(status,file,label);
    if(saved){
      status.textContent=t('Local file matched. Choose to view it.','手元のファイルが一致しました。表示できます。');
      box.append(show);
      if(second)box.append(also);
    }
    box.append(drop,summary);return box;
  }
  const byPost=new Map(data.posts.map(p=>[p.id,p]));
  function showPost(target){
    if(!byPost.has(target))return;
    tab='posts';query='';chosen=target;render();
    const e=byId('card-'+byPost.get(target).sequence);e.focus();
  }
  function post(row){
    const card=el('article','card');card.id='card-'+row.sequence;card.tabIndex=-1;
    const meta=el('header','meta');
    meta.append(el('h3','',t('Post ','投稿 ')+String(row.sequence).padStart(2,'0')),el('small','',point(row)));
    identify(meta,row.name);stamp(meta,row.height);card.append(meta);
    if(row.reference==='linked')card.append(button(t('In reply to post ','返信先の投稿 ')+
      byPost.get(row.replyTo).sequence,()=>showPost(row.replyTo),'link'));
    if(row.reference==='unchecked'||row.reference==='missing'){
      card.append(el('p','warn',row.reference==='unchecked'?
        t('Reply link unchecked. Signed blocks are absent.','返信先を未照合。署名付きのブロックがありません。'):
        t('Earlier post unavailable. The reference is preserved.','返信元が見つかりません。参照は残っています。')));
    }
    if(row.body){
      const body=el('p','body',row.body);
      body.dir='auto';card.append(body);
    }
    if(row.photo)card.append(image(row));
    const roles=el('dl','roles');
    origin(roles,t('Original writer','投稿時の執筆者'),row.originalWriter,row.writerPeriod);
    origin(roles,when(),past?row.ownerAtBlock:row.currentHolder,past?row.periodAtBlock:row.currentPeriod);
    card.append(roles);
    const info=el('details','info');
    const list=el('dl','');
    line(list,t('Username ID','ユーザー名 ID'),id(row.name));
    line(list,t('Exact reference','正確な参照'),id(row.bookmark));
    info.append(el('summary','',t('View reference','参照を表示')),list);card.append(info);
    if(row.reactions){
      const actions=data.actions.filter(a=>a.post===row.id&&a.recipient!==null);
      if(actions.length)card.append(button(t('Show related credits','入金の内訳を見る'),()=>{
        tab='actions';chosen=row.id;query='';render();byId('heading').focus();
      },'link'));
    }
    return card;
  }
  function action(r){
    const card=el('article','card action'),meta=el('header','meta');
    meta.append(el('h3','',labels()[r.kind]),el('small','',point(r)));stamp(meta,r.height);card.append(meta);
    const list=el('dl','roles'),p=byPost.get(r.post);
    origin(list,t('Actor at action','実行時の保有者'),r.actorHolder,r.actorEpoch);
    if(p&&r.kind!=='publish')origin(list,t('Original writer','投稿時の執筆者'),p.originalWriter,p.writerPeriod);
    if(r.recipient){
      line(list,t('Name credited','入金先の名前 ID'),id(r.recipient));
      origin(list,t('Recipient at action','実行時の受取人'),r.recipientAtAction,r.recipientEpoch);
      line(list,when(),address(past?r.recipientAtBlock:r.recipientNow));
    }
    line(list,t('Trial charge','試行時の費用'),token(r.charge)+' CAW');
    line(list,t('Direct / staking pool','直接分 / プール分'),token(r.direct)+' / '+token(r.pool)+' CAW');
    terms(list,r.network);card.append(list);
    if(p)card.append(button(t('Open post ','投稿を開く ')+p.sequence,()=>showPost(p.id),'link'));
    return card;
  }
  function change(r){
    const card=el('article','card'),meta=el('header','meta');
    meta.append(el('h3','',t('Name transfer','名前の譲渡')),el('small','',point(r)));
    const list=el('dl','roles');
    stamp(meta,r.height);
    origin(list,t('From','譲渡元'),r.from,String(BigInt(r.period)-1n));
    origin(list,t('To','譲渡先'),r.to,r.period);
    if(returns.has(r.period))meta.append(el('small','return',
      t('A previous address returns in a new period.','以前のアドレスに戻りました。新しい保有期です。')));
    if(!past){
      line(list,t('Credit carried','引継残高'),token(r.credit)+' CAW');
      line(list,t('Stake carried','引継ステーク'),token(r.stake)+' CAW');
    }
    terms(list,r.network);card.append(meta,list);return card;
  }
  function ledger(){
    const side=byId('record'),amounts=el('dl','balances'),item=el('details','info');
    if(past){
      side.replaceChildren(el('small','over',t('Current account','現在の口座')),
        el('h2','unknown',t('Holder and balance unknown','保有者と残高は不明')),
        el('p','muted',when()+' · '+period(data.periodAtBlock)),address(data.ownerAtBlock),
        el('p','muted',t('Name ID','名前 ID')),id(data.name),
        el('p','foot',t('Earlier receipts only. Network payer unknown.',
          '過去の取引結果のみ。ガスの支払元は不明です。')));
      recognition(side);return;
    }
    const totals=el('dl','');
    line(amounts,t('Credit','残高'),token(data.credit));
    line(amounts,t('Staked','ステーク'),token(data.stake));
    line(totals,t('Name ID','名前 ID'),id(data.name));
    line(totals,t('Lifetime direct','累計直接分'),token(data.direct));
    line(totals,t('Lifetime rewards','累計報酬'),token(data.rewards));
    line(totals,t('Pending in credit','残高に含む未確定分'),token(data.pending));
    item.append(el('summary','',t('Inspect totals','累計を確認')),totals,
      el('p','muted',t('Pending is included in credit. Never add lifetime earnings to the balance.',
        '未確定分は残高に含まれます。累計収益は残高に加算しません。')));
    side.replaceChildren(el('small','over',t('Name account','名前の口座')),el('h2','',t('Trial CAW','試行用 CAW')),
      amounts,el('p','muted',t('Holder at recovery','復元時の保有者')+' · '+period(data.epoch)),address(data.owner),
      item,el('p','foot',data.blocks+t(' blocks · ',' ブロック · ')+data.receipts+t(' receipts · ',' 件の取引 · ')+
      data.reverted+t(' reverted across this archive',' 件が失敗（全体）')),
      el('p','foot',data.linked?t('Signed blocks matched to receipts. No execution replay.','署名付きブロックと取引結果が一致。再実行は未実施。'):
      t('Receipt history only. Network payer unknown.','取引結果のみ。ガスの支払元は不明です。')));
    recognition(side);
    if(data.checkpoints){
      const proof=el('details','info held-points');
      proof.append(el('summary','',t('Compare '+data.checkpoints.length+' storage checks',
        '保存状態を比較（'+data.checkpoints.length+' 時点）')),
        el('p','muted',t('Trial snapshots in order. Pending is included in credit. The last block is the end of this archive.',
          '試行時の記録を古い順に表示します。未確定分は残高に含まれます。最後のブロックがこの履歴の終点です。')));
      for(const row of data.checkpoints){
        const h=el('section','history-point');
        h.append(el('h3','',t('Block ','ブロック ')+row.height));
        stamp(h,row.height);
        if(row.present){
          const details=el('dl','');
          origin(details,t('Holder','保有者'),row.owner,row.epoch);
          line(details,t('Credit','残高'),token(row.credit));
          line(details,t('Staked','ステーク'),token(row.stake));
          line(details,t('Lifetime direct','累計直接分'),token(row.direct));
          line(details,t('Lifetime rewards','累計報酬'),token(row.rewards));
          line(details,t('Pending in credit','残高に含む未確定分'),token(row.pending));
          line(details,t('Posts','投稿数'),String(row.posts));
          h.append(details);
        }else h.append(el('p','muted',t('Name absent at this block.','この時点では名前がありません。')));
        proof.append(h);
      }
      side.append(proof);
    }
  }
  function results(){
    clearMedia();
    const box=byId('list'),msg=byId('found');
    box.replaceChildren();
    const all=tab==='posts'?data.posts:tab==='actions'?data.actions:data.changes;
    let list=all;
    const term=query.trim().normalize('NFKC').toLowerCase();
    const pointer=/^caw\d+\//i.test(query.trim());
    if(tab==='posts'&&term){
      list=all.filter(p=>pointer?p.bookmark===query.trim():
        p.body.normalize('NFKC').toLowerCase().includes(term));
    }else if(chosen){
      list=all.filter(r=>tab==='actions'?r.post===chosen&&r.recipient!==null:r.id===chosen);
    }
    msg.textContent=list.length+' / '+all.length;
    if(!list.length){
      box.append(el('p','card muted',pointer?
        t('Reference unavailable in this history. No other post was substituted.','この履歴には参照先がありません。別の投稿には置き換えません。'):
        t('No matching entries in this view.','該当する記録はありません。')));
    }
    if(chosen)box.append(button(t('Show all','すべて表示'),()=>{chosen=null;results();byId('heading').focus()},'link'));
    list.forEach(r=>box.append((tab==='posts'?post:tab==='actions'?action:change)(r)));
  }
  function render(){
    document.documentElement.lang=ja?'ja':'en';
    const lang=byId('locale');lang.textContent=ja?'English':'日本語';
    byId('scope').textContent=t('Private file · local trial','手元のファイル · ローカル試行');
    byId('heading').textContent=past?t('Earlier Journal','過去の記録'):t('Recovered Journal','復元した記録');
    if(past){
      const start=data.blocks+1,end=data.observedThrough;
      const range=start===end?String(end):start+'–'+end;
      byId('gap').replaceChildren(el('strong','',t('Incomplete · verified through block '+data.blocks,
        '履歴の一部のみ · ブロック'+data.blocks+'まで確認済み')),
        t((start===end?'Block ':'Blocks ')+range+
          (start===end?' has':' have')+' headers only in this view. Posts, transfers and credits may be missing.',
          'ブロック'+range+'はヘッダーのみです。投稿、譲渡、入金の一部が表示されない可能性があります。'));
    }
    byId('limit').textContent=(data.practice?t('Reconstructed practice history. ','再構成した練習用履歴です。 '):'')+
      t('Read only. No public finality, recovered keys or spending. Keep this file private.',
        '閲覧専用。公開網での確定や鍵の復元、送金はできません。ファイルは非公開で保管してください。翻訳は暫定版です。');
    if(data.jointRecovery===true&&!past){
      byId('heading').textContent=t('Joint reconstruction','共同で復元した記録');
      byId('gap').textContent=t('Two damaged copies were needed. Neither copy established the full result separately.',
        '破損した2つの資料を組み合わせて復元しました。片方だけではすべてを確認できません。');
      byId('gap').hidden=false;
    }
    if(data.reopenedComparison===true&&!past){
      byId('limit').textContent+=' '+(data.reopenedPractice?t('Practice comparison. ','練習用の照合です。 '):'')+
        t('Matches both recorded answers. Separate custody remains unverified.',
          '保存された双方の回答と一致しています。独立した保管の確認は済んでいません。');
    }
    if(data.checked){
      const [a,b]=data.checked;
      byId('limit').textContent+=' '+t('Account proofs at blocks '+a+' and '+b+'.',
        'ブロック'+a+'と'+b+'の口座情報を検証しました。')+(data.storage==='legacy-zero'?
        t(' Historical local storage rules only.',' 過去のローカル試行専用です。'):'');
    }
    ledger();
    const tabs=byId('tools');tabs.replaceChildren();
    for(const [name,label] of [['posts',t('Posts','投稿')],['actions',t('Activity','活動')],['changes',t('Transfers','譲渡')]]){
      const b=button(label,()=>{chosen=null;query='';tab=name;render();byId(name).focus()});
      b.id=name;b.setAttribute('aria-pressed',String(tab===name));tabs.append(b);
    }
    const search=byId('find');search.hidden=tab!=='posts';search.value=query;
    search.placeholder=t('Search text or paste a saved reference','本文を検索、または保存した参照を入力');
    search.setAttribute('aria-label',search.placeholder);
    localCopies();results();
  }
  byId('find').addEventListener('input',e=>{chosen=null;query=e.target.value;results()});
  byId('locale').addEventListener('click',()=>{ja=!ja;render()});
  window.addEventListener('pagehide',()=>{
    pending++;copies.clear();clearMedia();
    const input=byId('local-spelling');
    if(input)input.value='';
    spelling='';problem=false;render();
  });
  render();
}
