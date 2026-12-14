import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {previewFiles} from './serve.mjs';
import {bundle} from '../build.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
test('rebuild the four public files without a signing, test or relay entry',async()=>{
  const files=await previewFiles();
  assert.deepEqual(Object.fromEntries([...files].map(([n,b])=>[n,digest(b)])),{
    'index.html':'28ae22ec6360d384b595d2092c922f68c04cdbf2c972d1e740cac877bb927408',
    'wallet.css':'5a358ca67921b4f132a1f924e515c2584239652bd446a6ecf51345ff1ea90c7a',
    'entry.js':'946c7d4ffc3e8fc27889b59401d2eb1bb61ba10206c075c60d6fabaa94ffbac1',
    'vale.webp':'0baaee2fb8148cc4b71da0a8a9b6ca22b6ec7aee2e80c27654180ec365ececce'
  });
  const js=files.get('entry.js').toString();
  assert.ok(!/eth_send|eth_sign|personal_sign|wallet_send|\/submit|\/fixture|\/relays|ML-DSA/.test(js));
  for(const method of ['eth_requestAccounts','eth_getProof','wallet_switchEthereumChain'])
    assert.ok(js.includes(method));
  assert.ok(!/id="(action|submit|sign|route|reviewPanel|result)"/.test(files.get('index.html').toString()));
});
test('rebuild the isolated transaction rehearsal separately',async()=>{
  assert.equal(digest(await bundle('adapter/rehearsal.mjs')),
    '0b644c0610f12f62b624aad88b144f818af379cc959718ab867d83e95ba51d0c');
});
