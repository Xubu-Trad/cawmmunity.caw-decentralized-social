// Runs only in a dedicated worker. The generated bundle includes the two
// licensed libraries and a fixed list of file lengths, URLs and SHA-256 pins.
// No visitor, post, detection result or chosen account is in a network request.
export function startReader(catalog,inflate,load){
  'use strict';
  const domain=new URL('/language-files/',self.location.origin).href;
  const folder='main-workspace/translations-models-v2/';
  const check=ok=>{if(!ok)throw Error('pack')};
  const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
  const verify=async (bytes,n,digest)=>{
    check(bytes.byteLength===n&&n>0&&n<=64000000);
    check(hex(await crypto.subtle.digest('SHA-256',bytes))===digest);
    return bytes;
  };
  let engine,service,ready='',running=false,shipped=false,store;
  const weights=[];
  async function bounded(response,size,report){
    check(response.ok&&response.status===200&&response.body&&!response.redirected);
    const reader=response.body.getReader(),out=new Uint8Array(size);
    let i=0;
    try{
      for(;;){
        const {value,done}=await reader.read();
        if(done)break;
        check(i+value.length<=size);
        out.set(value,i);i+=value.length;
        report(i);
      }
      check(i===size);
      return out;
    }finally{if(i!==size)try{await reader.cancel()}catch{}}
  }
  // Some private WebKit contexts report a successful Cache.put but lose
  // every entry as soon as the worker exits. Prefer committed IndexedDB
  // transactions. Only pinned bytes are retained, never any reader text.
  async function openFiles(){
    if(self.indexedDB)try{
      const db=await new Promise((ok,no)=>{
        const r=self.indexedDB.open('caw.read.language.1',1);
        const t=setTimeout(()=>no(Error('busy')),2400);
        r.onupgradeneeded=()=>r.result.createObjectStore('files');
        r.onsuccess=()=>{clearTimeout(t);r.result.onversionchange=()=>r.result.close();ok(r.result)};
        r.onerror=r.onblocked=()=>{clearTimeout(t);no(Error('storage'))};
      });
      const run=(key,method,bytes)=>new Promise((resolve,reject)=>{
        const tx=db.transaction('files',method==='get'?'readonly':'readwrite');
        const files=tx.objectStore('files');
        const op=method==='put'?files.put(bytes,key):files[method](key);
        tx.oncomplete=()=>resolve(method==='get'?op.result:undefined);
        tx.onabort=tx.onerror=()=>reject(Error('storage'));
      });
      return {
        async match(key){
          const data=await run(key,'get');
          if(data instanceof Uint8Array)return new Response(data);
        },
        put:(key,data)=>run(key,'put',data),
        delete:key=>run(key,'delete')
      };
    }catch{}
    try{
      const files=await self.caches.open('caw.read.language.1');
      return {match:key=>files.match(key),put:(key,data)=>files.put(key,new Response(data)),delete:key=>files.delete(key)};
    }catch{return null}
  }
  async function model(path,length,pin,allow,progress){
    // The key is the verified file digest. Re-check even a local cache hit.
    const key=new URL('/.caw-reader/'+pin,self.location.origin).href;
    try{
      const stored=await store?.match(key);
      if(stored)return await verify(await bounded(stored,length,progress),length,pin);
    }catch{try{await store?.delete(key)}catch{}}
    if(!allow)throw Error('absent');
    check(/^main-workspace\/translations-(models-v2|wasm)\/[a-f0-9-]+\.(zst|wasm)$/.test(path));
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),120000);
    try{
      const response=await fetch(domain+pin,{signal:ctrl.signal,mode:'same-origin',credentials:'omit',
        headers:{'X-CAW-Request':'language-file-v1'},
        redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
      const bytes=await verify(await bounded(response,length,progress),length,pin);
      try{if(store)await store.put(key,bytes);else shipped=true}catch{shipped=true}
      return bytes;
    }finally{clearTimeout(timer)}
  }
  async function start(directions,allow,id){
    store=await openFiles()
    let done=0,last=-1;
    const report=n=>{
      const tick=Math.floor((done+n)/262144);
      if(tick>last){last=tick;self.postMessage({id,progress:done+n})}
    };
    const binary=await model(...catalog.engine,allow,report);
    done+=binary.length;
    engine=await new Promise((resolve,reject)=>{
      const lib=load({INITIAL_MEMORY:41943040,wasmBinary:binary,print:()=>{},printErr:()=>{},
        onAbort:()=>reject(Error('engine')),onRuntimeInitialized:()=>queueMicrotask(()=>resolve(lib))});
    });
    for(const key of directions){
      const [from,to]=key.split('/'),[type,files]=catalog.packs[key];
      const parts={};
      for(const [kind,file,n,h,len,digest] of files){
        const pack=await model(folder+file+'.zst',n,h,allow,report);
        done+=n;
        // The compressed hash must match before decompression begins.
        const contents=await verify(inflate(pack,new Uint8Array(len)),len,digest);
        const aligned=new engine.AlignedMemory(len,kind==='model'?256:64);
        aligned.getByteArrayView().set(contents);
        parts[kind]=aligned;
      }
      const vocab=new engine.AlignedMemoryList();
      for(const v of parts.vocab?[parts.vocab]:[parts.srcvocab,parts.trgvocab])vocab.push_back(v);
      const config=['beam-size: 1','normalize: 1.0','word-penalty: 0','max-length-break: 128',
        'mini-batch-words: 512','workspace: 96','max-length-factor: 2.0','skip-cost: true',
        'cpu-threads: 0','quiet: true','quiet-translation: true','alignment: soft',
        'gemm-precision: '+(type===8?'int8shiftAll':'int8shiftAlphaAll')].join('\n')+'\n';
      weights.push(new engine.TranslationModel(from,to,config,parts.model,parts.lex||null,vocab,null));
    }
    service=new engine.BlockingService({cacheSize:0});
    ready=directions.join(':');
  }
  function line(original){
    if(!original.trim()||!/\p{L}/u.test(original))return original;
    let s=new engine.VectorString(),flags=new engine.VectorResponseOptions(),replies,item;
    try{
      s.push_back(original);
      flags.push_back({qualityScores:false,alignment:true,html:false});
      replies=weights.length===1?service.translate(weights[0],s,flags):
        service.translateViaPivoting(weights[0],weights[1],s,flags);
      item=replies.get(0);
      const rendered=item.getTranslatedText().replace(/[\r\n\t]+/gu,' ').trim();
      check(rendered&&rendered.length<4801&&!/[\0-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069]/u.test(rendered));
      return rendered;
    }finally{
      item?.delete();replies?.delete();flags?.delete();s?.delete();
    }
  }
  self.onmessage=async e=>{
    const {id,from,to,allow,input}=e.data||{};
    if(running||!Number.isSafeInteger(id)||id<1)return;
    running=true;
    try{
      check(typeof from==='string'&&typeof to==='string'&&from!==to&&typeof allow==='boolean');
      check(/^[a-zA-Z-]{2,8}$/.test(from)&&/^[a-zA-Z-]{2,8}$/.test(to));
      const dirs=from==='en'||to==='en'?[from+'/'+to]:[from+'/en','en/'+to];
      check(dirs.every(k=>Object.hasOwn(catalog.packs,k)));
      check(Array.isArray(input)&&input.length>0&&input.length<=96&&input.every(s=>typeof s==='string'&&s.length<=1800)&&input.join('').length<=1800);
      if(!ready)await start(dirs,allow,id);
      check(ready===dirs.join(':'));
      const results=input.map(line);
      check(results.join('').length<=4800);
      self.postMessage({id,results,stored:!shipped});
    }catch(err){
      self.postMessage({id,failed:err?.message==='absent'?'absent':'unavailable'});
    }finally{running=false}
  };
}
