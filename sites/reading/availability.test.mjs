import test from 'node:test';
import assert from 'node:assert/strict';
import {availability,checkReadingSource,locked} from './availability.mjs';
import {catalogs} from './catalog.mjs';
import {journalRoute} from './host.mjs';

test('one availability model in four languages, no simulated transaction controls',()=>{
  const {base}=catalogs();
  for(const lang of ['en','ja','es','fa'])for(const surface of ['guide','journal','ledger']){
    const html=availability(base[lang],surface);
    assert.ok(html.includes(base[lang]['globe.phase']));
    assert.ok(html.includes(base[lang]['globe.off']));
    assert.equal((html.match(/<li /g)||[]).length,5);
    for(const key of Object.keys(locked))assert.ok(html.includes('data-msg="globe.'+key+'"'));
    assert.doesNotMatch(html,/<(?:button|form|input|script)\b|onclick=|javascript:/);
    assert.equal((html.match(/<a /g)||[]).length,surface==='ledger'?0:3);
    assert.equal((html.match(/<dd>/g)||[]).length,surface==='ledger'?8:0);
    assert.doesNotMatch(html.split('class="access-locked"')[1],/<a /);
  }
  assert.equal(new Set(Object.values(locked).flat()).size,15);
  assert.throws(()=>availability({},'journal'),/Missing/);
  assert.throws(()=>availability(base.en,'transactions'),/Unknown/);
});

test('only Journal reads, writes and published media paths may enter the original handler',()=>{
  for(const path of ['/api/flock','/api/photo/1/0','/api/photo/222/3','/api/portrait/3']){
    assert.equal(journalRoute('GET',path),true);
    assert.equal(journalRoute('POST',path),path==='/api/flock');
    for(const method of ['HEAD','DELETE','PATCH','PUT','OPTIONS'])assert.equal(journalRoute(method,path),false);
  }
  for(const path of ['/api/flock/','/api/portrait/0','/api/photo/2/4','/api/photo/3/00','/api/photo/2/0/submit',
    ...Object.values(locked).flat().map(x=>'/api/'+x)])for(const method of ['GET','POST'])
      assert.equal(journalRoute(method,path),false);
});

test('unexpected wallet and cache entry points block the build',()=>{
  for(const src of ['globalThis.ethereum','window . ethereum','eip6963:requestProvider','wallet_addEthereumChain',
    'personal_sign','eth_signTypedData_v4','eth_sendTransaction','eth_sendRawTransaction','eth_requestAccounts',
    'navigator.serviceWorker.register("sw.js")'])for(const ext of ['html','js','mjs'])
      assert.throws(()=>checkReadingSource('any.'+ext,Buffer.from(src)),/Unexpected/);
  checkReadingSource('guide.js',Buffer.from('eth_getProof'));
});
