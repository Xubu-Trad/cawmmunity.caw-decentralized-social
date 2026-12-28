// Only public, pinned language binaries. Never forward a request, a query,
// a visitor header, a post or an account to the storage host. Browsers may
// not be able to download these public files directly. This is a read-only
// file route, separate from the Journal and its database.
import assert from 'node:assert/strict';

export function inventory(catalog){
  const files=[catalog.engine,...Object.values(catalog.packs).flatMap(([,rows])=>
    rows.map(([,id,n,h])=>['main-workspace/translations-models-v2/'+id+'.zst',n,h]))];
  const allow=new Map();
  for(const [path,n,hash] of files){
    assert(/^main-workspace\/translations-(?:wasm|models-v2)\/[a-f0-9-]{36,90}\.(?:zst|wasm)$/.test(path));
    assert(Number.isSafeInteger(n)&&n>0&&n<=64000000&&/^[a-f0-9]{64}$/.test(hash));
    if(allow.has(hash))assert.equal(allow.get(hash)[1],n);
    else allow.set(hash,[path,n]);
  }
  return allow;
}

// The app checks both compressed and expanded digests before using the bytes.
// Stream large files, without buffering entire models on the website server.
export async function publicFile(request,url,allow){
  const denied=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
  const key=url.pathname.slice('/language-files/'.length);
  const record=allow.get(key);
  if(!record||url.origin!=='https://cawmmunity.tech'||url.href!==url.origin+url.pathname||
      request.method!=='GET'||request.body||
      request.headers.get('X-CAW-Request')!=='language-file-v1'||
      request.headers.has('authorization')||request.headers.has('range')||
      request.headers.has('cookie')||
      (request.headers.has('sec-fetch-site')&&request.headers.get('sec-fetch-site')!=='same-origin')||
      (request.headers.has('origin')&&request.headers.get('origin')!==url.origin))return denied(404);
  const [file,n]=record;
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),110000);
  try{
    const source=await fetch('https://firefox-settings-attachments.cdn.mozilla.net/'+file,
      {method:'GET',redirect:'error',signal:ctrl.signal});
    if(source.status!==200||source.redirected||!source.body){
      await source.body?.cancel();
      clearTimeout(timer);return denied(502);
    }
    const reader=source.body.getReader();
    let length=0;
    const stream=new ReadableStream({
      async pull(sink){
        try{
          const {done,value}=await reader.read();
          if(done){
            clearTimeout(timer);
            if(length!==n)throw Error('Missing file bytes');
            sink.close();return;
          }
          length+=value.byteLength;
          if(length>n)throw Error('Too many file bytes');
          sink.enqueue(value);
        }catch{
          clearTimeout(timer);ctrl.abort();sink.error(Error('Language file unavailable'));
          await reader.cancel().catch(()=>{});
        }
      },
      cancel(){clearTimeout(timer);ctrl.abort();return reader.cancel().catch(()=>{})}
    });
    return new Response(stream,{headers:{
      'Content-Type':'application/octet-stream','X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; sandbox",
      'Content-Disposition':'attachment','Referrer-Policy':'no-referrer',
      'Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'no-store'
    }});
  }catch{clearTimeout(timer);ctrl.abort();return denied(502)}
}

export function installLibrary(source,catalog){
  const anchor='const files = new Map(';
  const path='    const path = url.pathname ===';
  assert.equal(source.split(anchor).length,2);
  assert.equal(source.split(path).length,2);
  const list=JSON.stringify([...inventory(catalog)]);
  assert(!/[$`\\]/.test(list));
  return source.replace(anchor,()=>'const publicLanguageFiles=new Map('+list+');\n'+publicFile.toString()+'\n'+anchor)
    .replace(path,()=>"    if(url.pathname.startsWith('/language-files/'))return publicFile(request,url,publicLanguageFiles);\n"+path);
}
