import {decodePhoto,digestPhoto,journalJPEG,maxBytes,photoTag} from './post-media.mjs';

export function photoCard(body,escape,say) {
  const {text,hash}=decodePhoto(body);
  return (text?'<p class="post-text" dir="auto" lang="" translate="no">'+escape(text)+'</p>':'')+
    (hash?'<div class="post-art" data-media="'+hash+'">'+escape(say('imageLoading'))+'</div>':'');
}

async function prepare(file,say){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size>10*1024*1024)
    throw Error(say('imageFile'));
  const image=await createImageBitmap(file).catch(()=>null);
  if(!image)throw Error(say('imageUnreadable'));
  try{
    const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false});
    const longest=Math.max(image.width,image.height);
    for(let edge=Math.min(1800,longest);edge>0;edge=Math.floor(edge*.8)){
      canvas.width=Math.max(1,Math.round(image.width*edge/longest));
      canvas.height=Math.max(1,Math.round(image.height*edge/longest));
      g.imageSmoothingQuality='high';
      g.fillStyle='#101219';
      g.fillRect(0,0,canvas.width,canvas.height);
      g.drawImage(image,0,0,canvas.width,canvas.height);
      for(const quality of [.92,.84,.76]){
        const file=await new Promise(done=>canvas.toBlob(done,'image/jpeg',quality));
        if(!file || file.size>maxBytes)continue;
        const bytes=journalJPEG(new Uint8Array(await file.arrayBuffer()),true);
        if(!bytes)throw Error(say('imageFormat'));
        return {bytes,hash:await digestPhoto(bytes)};
      }
    }
    throw Error(say('imageSize'));
  }finally{image.close();}
}
function imageURL(bytes){return URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));}
function path(hash){return '/post-media/'+hash;}
async function download(hash){
  const res=await fetch(path(hash),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  const length=Number(res.headers.get('content-length'));
  if(!res.ok || res.headers.get('content-type')!=='image/jpeg' || !Number.isInteger(length) || length<1 || length>maxBytes)
    throw Error('Check that the original local image is available.');
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(bytes.length!==length || !journalJPEG(bytes) || await digestPhoto(bytes)!==hash)
    throw Error('Image differs from the signed reference.');
  return bytes;
}

// The Journal may rebuild the same cards on balance, view and block changes.
// Share one in-flight read per fingerprint across those cards and reCAWs.
// Cache only verified bytes in this tab (at most 16 × 400 KiB).
function imageReader(){
  const pending=new Map(), verified=new Map();
  return hash=>{
    if(verified.has(hash))return verified.get(hash);
    if(!pending.has(hash)){
      const task=download(hash).then(bytes=>{
        if(verified.size>=16)verified.delete(verified.keys().next().value);
        verified.set(hash,bytes);
        return bytes;
      }).finally(()=>pending.delete(hash));
      pending.set(hash,task);
    }
    return pending.get(hash);
  };
}

export function mountPhotos(root,update,readOnly,say) {
  const css=document.createElement('link');
  css.rel='stylesheet';css.href='/post-media.css';
  document.head.append(css);
  const $=id=>document.getElementById(id);
  const drafts=new Map(),urls=new Set(),readImage=imageReader();
  let key=null,request=0,busy=false,previewURL;
  $('composer').querySelector('.write').insertAdjacentHTML('afterend',
    '<div class="photo-tools"><input id="post-file" hidden type="file" accept="image/jpeg,image/png,image/webp">'+
    '<button id="choose-photo" type="button" class="tap"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7">'+
    '<rect x="2" y="3" width="20" height="18" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m3 18 5-4 3 2 5-6 6 7"/></svg> <span data-word="imageAdd">Add image</span></button>'+
    '<img id="draft-photo" hidden alt="Attached image preview"><button type="button" hidden id="remove-photo" data-word="imageRemove" class="tap">Remove image</button>'+
    '<span class="helper" role="status" id="photo-status"></span></div>');
  const tools=$('choose-photo').parentNode;
  tools.hidden=readOnly;
  const status=$('photo-status'),file=$('post-file'),preview=$('draft-photo');
  tools.translate=false;
  function languageChanged(){
    preview.alt=say('imageAlt');
    const item=drafts.get(key);
    if(busy)status.textContent=say('imagePreparing');
    else if(item)status.textContent=say('imagePublic',{count:photoTag(item.hash).length});
  }
  languageChanged();
  function sync(){
    if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null;}
    const item=drafts.get(key);
    preview.hidden=$('remove-photo').hidden=!item;
    $('choose-photo').hidden=!!item;
    if(item){
      previewURL=imageURL(item.bytes);
      preview.src=previewURL;
      status.textContent=say('imagePublic',{count:photoTag(item.hash).length});
    }else{
      preview.removeAttribute('src');
      status.textContent='';
    }
  }
  $('choose-photo').onclick=()=>file.click();
  file.onchange=async()=>{
    const selected=file.files[0];
    file.value='';
    if(!selected)return;
    const n=++request;
    busy=true;
    status.textContent=say('imagePreparing');
    update();
    try{
      const item=await prepare(selected,say);
      if(n!==request)return;
      drafts.set(key,item);
      sync();
    }catch(error){if(n===request)status.textContent=error.message;}
    finally{if(n===request){busy=false;update();}}
  };
  $('remove-photo').onclick=()=>{drafts.delete(key);sync();update();};
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries)if(isIntersecting){
      observer.unobserve(target);
      display(target);
    }
  },{rootMargin:'500px'});
  async function display(el){
    try{
      const bytes=await readImage(el.dataset.media);
      if(!el.isConnected)return;
      const image=new Image(),full=document.createElement('a');
      image.alt=say('imageBody');
      image.src=imageURL(bytes);
      urls.add(image.src);
      await image.decode();
      if(!el.isConnected)return;
      full.href=image.src;
      full.target='_blank';
      full.rel='noopener noreferrer';
      full.title=say('imageFull');
      full.append(image);
      el.replaceChildren(full);
    }catch{
      el.textContent=say('imageUnavailable');
    }
  }
  return {
    languageChanged,
    get busy(){return busy;},
    suffix(){const item=drafts.get(key);return item?photoTag(item.hash):'';},
    select(hash){key=hash;request++;busy=false;sync();},
    clear(){drafts.delete(key);sync();},
    reset(){drafts.clear();this.select(null);},
    unload(){observer.disconnect();for(const url of urls)URL.revokeObjectURL(url);urls.clear();},
    load(){for(const el of $('timeline').querySelectorAll('[data-media]'))observer.observe(el);},
    review(element){
      if(!previewURL)return;
      const shot=new Image(),notice=document.createElement('p');
      shot.src=previewURL;shot.alt=say('imagePreview');shot.className='photo-check';
      notice.className='note';
      notice.textContent=say('imageWarning');
      element.querySelector('blockquote').after(shot,notice);
    },
    async store(){
      const item=drafts.get(key);
      if(!item)return;
      const result=await fetch(path(item.hash),{method:'PUT',body:item.bytes,headers:{'Content-Type':'image/jpeg'},
        redirect:'error',signal:AbortSignal.timeout(15000)});
      if(!result.ok)throw Error(result.status===507?say('imageFullStore'):say('imageSaveFailed'));
      await readImage(item.hash);
    }
  };
}
