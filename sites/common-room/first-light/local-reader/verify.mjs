// Run offline with the files named by SHA-256 in a local directory.
// node local-reader/verify.mjs DIRECTORY ja en [--interrupt]
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
import {makeReader,catalog} from './assemble.mjs';
const [folder,from='ja',to='en']=process.argv.slice(2);
const say={
 ja:['青い傘を忘れました。明日の午後に駅で会いましょう。','新しい投稿の翻訳を試しています。','今日はGPTのログイン画面でエラーが出ました。明日もう一度試します。'],
 en:['I left my blue umbrella at the station. Let’s meet there tomorrow.','What time will you get here?'],
 es:['Mañana nos vemos en la estación de tren.','Quiero leer los mensajes en mi idioma.'],
 fr:['Le train passera demain à midi.'],
 fa:['این یک پیام جدید است.'],
 ar:['سنلتقي في المحطة صباح الغد.'],
 'zh-Hans':['你好，我们明天下午在车站见。'],
 ko:['내일 오후에 기차역에서 만나요.']
};
const raw=say[from];assert.ok(raw);
const front='https://study.invalid/language-files/';
const items=new Map([catalog.engine,...Object.values(catalog.packs).flatMap(p=>p[1].map(([,name,len,h])=>['main-workspace/translations-models-v2/'+name+'.zst',len,h]))].map(([key,len,h])=>[front+h,[len,h]]));
const cases=makeReader(),saved=new Map(),requests=[];
function install(corrupt=false,{truncate,noSpace=false}={}){
  class WorkerGlobalScope {};
  const self={__proto__:WorkerGlobalScope.prototype,location:new URL('https://study.invalid/reader.js'),caches:{async open(){
    return {
      match:key=>saved.get(key)?.clone(),
      put:(key,value)=>{
        if(noSpace)throw Error('storage full');
        return saved.set(key,value);
      },
      delete:key=>saved.delete(key)
    }
  }}};
  const ctx={WorkerGlobalScope,self,location:self.location,importScripts(){throw Error('Unexpected import')},crypto:globalThis.crypto,WebAssembly,Response,TextDecoder,TextEncoder,
    URL,setTimeout,clearTimeout,queueMicrotask,AbortController,performance,console,atob,btoa,
    fetch:async(url,opts)=>{
      assert.ok(items.has(url));assert.equal(opts.mode,'same-origin');assert.equal(opts.headers['X-CAW-Request'],'language-file-v1');assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
      assert.equal(opts.redirect,'error');assert.equal(opts.body,undefined);
      const [len,sha]=items.get(url);
      const path=join(folder,sha+'.bin');assert.equal(statSync(path).size,len);
      requests.push(sha);
      const buf=readFileSync(path);if(corrupt)buf[320]^=1;
      return new Response(sha===truncate?buf.subarray(0,len-1):buf);
    }
  };
  // A decoder must not turn byte buffers into intermediate strings.
  const isolate=vm.createContext(ctx);
  vm.runInContext("Uint8Array.prototype.toString=function(){throw Error('unexpected typed array coercion')}",isolate);
  vm.runInContext(cases,isolate,{filename:'local-reader.js'});
  return async(allow,input=raw)=>{
    const values=[];
    self.postMessage=r=>values.push(r);
    await self.onmessage({data:{id:101,from,to,allow,input}});
    return values.at(-1);
  };
}
const bad=install(true);
assert.equal((await bad(false)).failed,'absent');assert.equal(requests.length,0);
assert.equal((await bad(true)).failed,'unavailable');assert.equal(requests.length,1);assert.equal(saved.size,0);
const read=install(),ok=await read(true);
assert.ok(ok.results,ok.failed);
assert.equal(ok.results.length,raw.length);
assert.ok(ok.results.every((s,i)=>s&&s!==raw[i]));
const again=await read(false);assert.equal(JSON.stringify(again),JSON.stringify(ok));
assert.equal((await read(true,['z'.repeat(1801)])).failed,'unavailable');
if(from==='ja'&&to==='en'){
  assert.match(ok.results[0],/umbrella/i);
  assert.match(ok.results[0],/station/i);
  assert.match(ok.results[2],/GPT/i);
}
assert.equal(requests.length,saved.size+1);
const report={from,to,loaded:saved.size,results:ok.results,corruptionRejected:true,repeatRequests:0};
if(process.argv.includes('--interrupt')){
  // Each attempt gets a new worker. Only the cache survives a restart.
  const pairs=from==='en'||to==='en'?[from+'/'+to]:[from+'/en','en/'+to];
  const pins=[catalog.engine[2],...new Set(pairs.flatMap(k=>catalog.packs[k][1].map(f=>f[3])))];
  const present=()=>[...saved.keys()].map(k=>k.split('/').at(-1));
  const restart=async(allow,options)=>{
    requests.length=0;
    globalThis.gc?.();
    return install(false,options)(allow);
  };
  const restored=(reply,stored=true)=>{
    assert.equal(reply.stored,stored);
    assert.deepEqual(Array.from(reply.results),Array.from(ok.results));
  };
  const absent=async()=>{
    assert.equal((await restart(false)).failed,'absent');
    assert.deepEqual(requests,[]);
  };
  assert.equal(ok.stored,true);
  assert.deepEqual(present(),pins);
  const index=Math.floor(pins.length/2);
  saved.clear();
  assert.equal((await restart(true,{truncate:pins[index]})).failed,'unavailable');
  assert.deepEqual(requests,pins.slice(0,index+1));
  assert.deepEqual(present(),pins.slice(0,index));
  await absent();
  restored(await restart(true));
  assert.deepEqual(requests,pins.slice(index));
  assert.deepEqual(present(),pins);
  restored(await restart(false));
  assert.deepEqual(requests,[]);

  const key=[...saved.keys()].find(k=>k.endsWith('/'+pins[0]));
  const file=new Uint8Array(await saved.get(key).clone().arrayBuffer());
  file[320]^=1;
  saved.set(key,new Response(file));
  await absent();
  assert.deepEqual(present(),pins.slice(1));
  restored(await restart(true));
  assert.deepEqual(requests,[pins[0]]);

  saved.clear();
  restored(await restart(true,{noSpace:true}),false);
  assert.equal(saved.size,0);
  assert.deepEqual(requests,pins);
  await absent();
  report.recovery={partialFilesRetained:index,filesOnRetry:pins.length-index,requestsWithoutConsent:0,
    fullReloadRequests:0,damagedFileRemoved:true,replacementFiles:1,
    translationWithoutStorage:true,claimedSavedWhenFull:false,matchingSentences:raw.length};
}
console.log(JSON.stringify(report));
