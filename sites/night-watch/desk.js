// A small renderer for public notes and their previews. No interpreted HTML,
// downloaded page metadata, tracking pixels, third-party scripts or iframes.
function journalDesk({say,bind,clips,preparePhoto,photoBytes}){
  const element=(name,classes,word)=>{
    const node=document.createElement(name);
    if(classes)node.className=classes;
    if(word)bind(node,word);
    return node;
  };
  const button=(key,cls)=>{
    const b=element('button',cls,key);
    b.type='button';
    return b;
  };
  function size(n){return Math.ceil(n/1024)+' KiB';}
  const ids=/^bafkrei[a-z2-7]{51}[aeimquy4]$/;
  const audio=/^(audio\/(?:mpeg|mp3|ogg|wav|wave|x-wav|mp4|aac|x-m4a|webm|flac))$/;
  async function sound(file){
    // Decode a short file only after its owner selects it. No live audio
    // context, auto playback, file name, album art, ID3 or microphone access.
    if(file.size>5242880)throw Error('Audio limit.');
    const decoder=new OfflineAudioContext(1,1,22050);
    const decoded=await decoder.decodeAudioData(await file.arrayBuffer());
    if(!decoded.length || decoded.length>441000 || decoded.sampleRate!==22050 || decoded.numberOfChannels>2)
      throw Error('Audio limit.');
    const samples=decoded.getChannelData(0);
    if(decoded.numberOfChannels===2){
      const right=decoded.getChannelData(1);
      for(let i=0;i<samples.length;i++)samples[i]=(samples[i]+right[i])*.5;
    }
    return clips.voice(samples);
  }
  async function attachment(file) {
    let kind,data;
    if(audio.test(file.type)) {
      kind='wav';
      try{data=await sound(file);}catch{throw Error('Audio limit.');}
    }else if(['video/mp4','image/gif'].includes(file.type)){
      if(file.size>clips.budget)throw Error('Media budget exceeded.');
      kind=file.type==='image/gif'?'gif':'mp4';
      data=new Uint8Array(await file.arrayBuffer());
    }else{
      const photo=await preparePhoto(file);
      const image=photoBytes(photo.data);
      if(!image)throw Error('Invalid media.');
      const raw=clips.bytes(image);
      return {data:image,alt:'',kind:'jpg',label:{version:1,kind:'jpg',bytes:raw.length,cid:await clips.cid(raw)}};
    }
    const media=await clips.prepare(kind,data);
    return {...media,kind,alt:''};
  }
  // URLs live only as long as their actual player or draft is on the page.
  // Images use the original gallery and no object URLs. All clip data is
  // checked against an exact CID before assigning it to a browser decoder.
  const playing=new Map();
  let observer;
  function drop(card) {
    const state=playing.get(card);
    if(!state)return;
    playing.delete(card);
    state.stop.abort();
    if(state.url)URL.revokeObjectURL(state.url);
    const player=card.querySelector('audio,video');
    if(player){player.pause();player.removeAttribute('src');player.load();}
    state.close();
    if(!playing.size){observer?.disconnect();observer=null;}
  }
  function stopAll(){for(const card of playing.keys())drop(card);}
  document.addEventListener('caw:forget',stopAll);
  window.addEventListener('pagehide',stopAll);
  window.addEventListener('hashchange',stopAll);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll();});
  document.addEventListener('caw:desk-close',stopAll);
  async function read(response){
    if(!response.ok || !response.body || Number(response.headers.get('content-length'))>clips.budget)
      throw Error('Media unavailable.');
    const reader=response.body.getReader(),a=new Uint8Array(clips.budget);
    let n=0;
    try {
      for (;;) {
        const {value,done}=await reader.read();
        if(done)return a.slice(0,n);
        if(n+value.length>clips.budget || !value.length)throw Error('Media budget exceeded.');
        a.set(value,n);n+=value.length;
      }
    }finally{reader.cancel().catch(()=>{});}
  }
  function player(meta,source){
    const card=element('div','folio-media');
    const kind=meta?.kind,id=meta?.cid;
    if(!ids.test(id)||!['jpg','wav','gif','mp4'].includes(kind))return bind(card,'watch.unavailable');
    card.dataset.kind=kind;
    const headline=element('div','media-name');
    const title=element('bdi');
    title.textContent=({jpg:'JPEG',wav:'♪ WAV',gif:'GIF',mp4:'MP4'})[kind];
    const info=element('bdi');
    info.dir='ltr';
    info.textContent=[meta.ms?Math.ceil(meta.ms/1000)+' s':'',meta.bytes?size(meta.bytes):''].filter(Boolean).join(' · ');
    headline.append(title,info);
    const remote=!source;
    const toggle=button(remote?'watch.ipfs':'watch.openMedia','media-load');
    const local=button('watch.archive','media-file');
    const input=element('input');
    input.type='file';input.hidden=true;
    input.accept=clips.types[kind];
    const details=element('details','media-proof');
    const summary=element('summary');
    summary.textContent='CID · SHA-256';
    const ref=element('code');ref.textContent='ipfs://'+id+'#'+kind;ref.dir='ltr';
    const download=element('a','media-save','watch.download');
    download.download=id+'.'+kind;
    download.hidden=true;
    const hint=remote?element('small','media-privacy','watch.request'):null;
    details.append(summary,ref,element('small','','watch.raw'),download);
    const content=element('div','media-content'),notice=element('span','media-alert');
    notice.setAttribute('role','status');
    const close=button('read.close','media-stop');
    close.hidden=true;
    const tools=element('div','media-tools');
    tools.append(toggle,close);
    if(remote)tools.append(local,input);
    card.append(headline);
    if(meta.alt){const caption=element('span','media-caption');caption.dir='auto';caption.translate=false;caption.textContent=meta.alt;card.append(caption);}
    if(remote)card.append(hint);
    card.append(tools,content,notice,details);
    const reset=()=>{
      toggle.disabled=local.disabled=toggle.hidden=local.hidden=false;
      close.hidden=download.hidden=true;
      download.removeAttribute('href');
      content.replaceChildren();input.value='';
      card.removeAttribute('data-loaded');
    };
    async function show(file){
      drop(card);
      const stop=new AbortController(),state={stop,close:reset};
      playing.set(card,state);
      if(!observer){
        observer=new MutationObserver(()=>{
          for(const el of playing.keys())if(!el.isConnected)drop(el);
        });
        observer.observe(document.body,{childList:true,subtree:true});
      }
      const timeout=setTimeout(()=>stop.abort(),16000);
      toggle.disabled=local.disabled=true;
      close.hidden=false;
      notice.textContent='…';delete notice.dataset.msg;
      try{
        let bytes;
        if(file){
          if(file.size>clips.budget)throw Error('Media budget exceeded.');
          bytes=new Uint8Array(await file.arrayBuffer());
        }else if(remote){
          // The only permitted remote read. The exact canonical CID goes
          // in the path. No author URL, account, query, cookies or redirects.
          bytes=await read(await fetch('https://ipfs.io/ipfs/'+id+'?format=raw',{
            credentials:'omit',mode:'cors',cache:'no-store',redirect:'error',
            referrerPolicy:'no-referrer',signal:stop.signal,headers:{Accept:'application/vnd.ipld.raw'}}));
        }else if(source.data)bytes=clips.bytes(source.data);
        else {
          bytes=await read(await fetch('/api/photo/'+source.post+'/'+source.index,{
            credentials:'omit',mode:'same-origin',cache:'no-store',redirect:'error',
            referrerPolicy:'no-referrer',signal:stop.signal}));
        }
        if((meta.bytes && meta.bytes!==bytes.length) || await clips.cid(bytes)!==id)
          throw Error('Media unavailable.');
        if(kind==='jpg'){
          const b64=clips.base64(bytes);
          if(photoBytes(b64)!==b64)throw Error('Invalid media.');
        }else{
          const clean=clips.normalize(kind,bytes).data;
          if(clean.length!==bytes.length||clean.some((b,i)=>b!==bytes[i]))throw Error('Invalid media.');
        }
        if(playing.get(card)!==state || !card.isConnected || stop.signal.aborted)throw Error('Media unavailable.');
        const url=state.url=URL.createObjectURL(new Blob([bytes],{type:clips.types[kind]}));
        const media=element(kind==='wav'?'audio':kind==='mp4'?'video':'img');
        if(media.tagName==='IMG')media.alt=meta.alt||kind;
        else {
          media.controls=true;media.preload='metadata';media.playsInline=true;
          if(meta.alt)media.setAttribute('aria-label',meta.alt);
        }
        media.onerror=()=>{if(playing.get(card)===state) bind(notice,'watch.unavailable');};
        media.src=url;
        content.append(media);
        if(!info.textContent)info.textContent=size(bytes.length);
        card.dataset.loaded='';
        download.href=url;download.hidden=false;
        toggle.hidden=local.hidden=true;
        notice.textContent='';
        if(media.tagName!=='IMG'){media.tabIndex=0;media.focus({preventScroll:true});}
        else close.focus({preventScroll:true});
      }catch{
        if(playing.get(card)===state){drop(card);bind(notice,'watch.unavailable');}
      }finally{clearTimeout(timeout);}
    }
    toggle.onclick=()=>show();
    close.onclick=()=>{drop(card);notice.textContent='';delete notice.dataset.msg;toggle.focus({preventScroll:true});};
    local.onclick=()=>input.click();
    input.onchange=()=>{if(input.files[0])show(input.files[0]);};
    return card;
  }
  function safeLink(token) {
    if(token.length>420||/[\u0000-\u0020<>\x7f\\\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(token))return null;
    try{
      const u=new URL(token);
      if(u.protocol!=='https:' || u.username || u.password || u.port ||
         !/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/.test(u.hostname))return null;
      return u;
    }catch{return null;}
  }
  function outbound(a,url){
    a.href=url.href;a.referrerPolicy='no-referrer';
    a.rel='noopener noreferrer nofollow ugc';a.target='_blank';a.dir='ltr';
  }
  function rich(target,value,preview=false) {
    const text=String(value),sections=text.split('\n'),links=new Map(),blocks=new Map();
    target.replaceChildren();
    // The source stays plain text and is counted before styles are applied.
    // This is a bounded, non-recursive grammar, never a markdown HTML pass.
    const token=/https:\/\/[^\s<>"'\\]+|ipfs:\/\/[^\s<>"'\\]+|#journal\/post\/[1-9][0-9]{0,14}\b|\*\*[^*\n]{1,420}\*\*|_[^_\n]{1,420}_|\x60[^\x60\n]{1,420}\x60|@[a-z0-9]{2,24}(?![a-z0-9_])|#[\p{L}\p{M}\p{N}_]{1,64}/gu;
    for(const [i,line] of sections.entries()){
      if(i)target.append('\n');
      const quote=line.startsWith('> '),first=i===0&&!quote&&line.length>0&&line.length<=82&&sections.length>1&&sections.slice(1).join('').trim();
      const lineBody=first?element('strong','ink-title'):quote?element('span','folio-quote'):target;
      if(lineBody!==target)target.append(lineBody);
      let pos=quote?2:0;
      for(const match of line.matchAll(token)){
        const t=match[0],start=match.index;
        if(start<pos)continue;
        const before=line[start-1];
        if(['@','#','_'].includes(t[0])&&before&&/[\p{L}\p{N}_.@]/u.test(before))continue;
        let tag,rest='';
        if(t.startsWith('https://')){
          const plain=t.replace(/[.,!?;:)\]。，！、？）」』]+$/u,''),url=safeLink(plain);
          if(!url)continue;
          rest=t.slice(plain.length);
          if(links.size<2)links.set(url.href,url);
          tag=element(preview?'bdi':'a','folio-url');
          if(!preview)outbound(tag,url);
          tag.textContent=url.href;
        }else if(t.startsWith('ipfs://')){
          const match=/^ipfs:\/\/([a-z2-7]+)#(wav|mp4|jpg|gif)$/.exec(t);
          if(!match || !ids.test(match[1]))continue;
          if(blocks.size<2)blocks.set(match[1],match[2]);
          tag=element('code','folio-cid');tag.textContent=t;tag.dir='ltr';
        }else if(t.startsWith('#journal/post/')){
          tag=element(preview?'span':'a','folio-mention');
          tag.textContent=t;if(!preview)tag.href=t;
        }else if(t[0]==='@'){
          tag=element(preview?'bdi':'a','folio-mention');
          if(!preview)tag.href='#journal/u/'+t.slice(1);
          tag.textContent=t;tag.dir='ltr';
        }else if(t[0]==='#'){
          tag=element(preview?'span':'button','folio-tag');tag.textContent=t;
          if(!preview){
            tag.type='button';
            tag.onclick=()=>{
              const container=tag.closest('.commons');
              const field=container?.querySelector('.leaf-query');
              if(!field)return;
              tag.closest('dialog')?.querySelector('.lf-close')?.click();
              field.value=t;
              field.dispatchEvent(new Event('input',{bubbles:true}));
              field.focus({preventScroll:true});
              field.scrollIntoView({block:'center'});
            };
          }
        }else{
          const b=t.startsWith('**'),mark=b?2:1;
          tag=element(b?'strong':t[0]==='_'?'em':'code');
          tag.textContent=t.slice(mark,-mark);
        }
        lineBody.append(line.slice(pos,start),tag,rest);
        pos=start+t.length;
      }
      lineBody.append(line.slice(pos));
    }
    // Show what would be opened without asking any third party to describe it.
    // Live external media is offered only for a canonical raw block, on request.
    const inline=element('div','folio-links');
    for(const url of links.values()){
      const link=element(preview?'div':'a','folio-link');
      if(!preview)outbound(link,url);
      const title=element('bdi');title.textContent=url.hostname+' ↗';
      const path=element('bdi');path.textContent=url.pathname;path.dir='ltr';
      link.append(title,path);
      inline.append(link);
    }
    if(!preview)for(const [cid,kind] of blocks)inline.append(player({cid,kind}));
    if(inline.childElementCount)target.after(inline);
  }
  function toolbar(input){
    const bar=element('div','folio-markup');
    const more=button(null,'folio-mark folio-emoji');
    more.dataset.access='watch.emoji';
    more.setAttribute('aria-label',say('watch.emoji'));
    more.title=say('watch.emoji');
    more.textContent='☽';
    const tray=element('div','folio-markup folio-tray');
    tray.id=input.id+'-signs';
    more.setAttribute('aria-controls',tray.id);
    const toggle=open=>{
      more.setAttribute('aria-expanded',String(open));
      tray.hidden=!open;
    };
    toggle(false);
    more.onclick=()=>toggle(tray.hidden);
    const add=(label,key,left,right='',where=bar)=>{
      const b=button(null,'folio-mark');
      b.textContent=label;
      if(key){b.dataset.access=key;b.setAttribute('aria-label',say(key));b.title=say(key);}
      b.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault();};
      b.onclick=()=>{
        const start=input.selectionStart,end=input.selectionEnd,part=input.value.slice(start,end);
        const prefix=left==='> '&&start&&input.value[start-1]!=='\n'?'\n'+left:left;
        if(right||left==='> '){
          const formatted=left==='> '?part.split('\n').join('\n> '):part;
          input.setRangeText(prefix+formatted+right,start,end,'end');
          input.setSelectionRange(start+prefix.length,start+prefix.length+formatted.length);
        }else input.setRangeText(left,start,end,'end');
        toggle(false);
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus({preventScroll:true});
      };
      where.append(b);
    };
    add('B','watch.bold','**','**');add('I','watch.italic','_','_');add('❝','watch.quote','> ');
    add('@','watch.mention','@');add('#','watch.tag','#');
    bar.append(more);
    for(const sign of ['🌙','✦','🪶','🏮','🖤','🕯️','🦉','🍂','🌊','🎵','🌸','⭐'])
      add(sign,null,sign,'',tray);
    input.before(bar,tray);
  }
  function trayPhotos(post){
    const row=element('div','folio-files');
    post.media?.forEach((meta,index)=>{
      if(!meta || meta.version!==1 || !ids.test(meta.cid))return;
      if(meta.kind!=='jpg'){
        row.append(player({...meta,alt:post.photos[index]},{post:post.id,index}));
      }else{
        const file=element('details','media-proof');
        const head=element('summary'),ref=element('code');
        head.textContent='JPEG '+(index+1)+' · '+size(meta.bytes)+' · CID';
        ref.textContent='ipfs://'+meta.cid+'#jpg';ref.dir='ltr';
        const save=element('a','media-save','watch.download');
        save.href='/api/photo/'+post.id+'/'+index;
        save.download=meta.cid+'.jpg';
        file.append(head,ref,element('small','','watch.raw'),save);row.append(file);
      }
    });
    return row.childElementCount?row:null;
  }
  function cite(input,article) {
    if(!input || !article)return;
    const who=article.querySelector('.by a bdi')?.textContent, id=article.dataset.note;
    const text=article.querySelector('.note-copy')?.textContent?.replace(/\s+/gu,' ').trim();
    const snippet=[...(text||'')];
    const quote='> '+who+' · #journal/post/'+id+(snippet.length?'\n> '+snippet.slice(0,110).join('')+(snippet.length>110?'…':''):'')+'\n';
    input.setRangeText((input.value?'\n':'')+quote,input.value.length,input.value.length,'end');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.focus({preventScroll:true});
  }
  // Public drafts are ephemeral and render inert text and link descriptions.
  // The separate message sketch does not use these handlers.
  document.addEventListener('caw:format-preview',e=>{
    const target=e.target,field=e.detail;
    if(!target.matches('.lf-preview .lf-body')||!field?.matches?.('#ink,#lf-draft'))return;
    target.nextElementSibling?.classList.contains('folio-links')&&target.nextElementSibling.remove();
    rich(target,field.value,true);
  });
  document.addEventListener('caw:draft-tools',e=>{
    if(e.target.matches('#lf-draft')&&!e.target.parentElement.querySelector('.folio-markup'))toolbar(e.target);
  });
  return {attachment,rich,toolbar,player,trayPhotos,cite,size,stopAll};
}
