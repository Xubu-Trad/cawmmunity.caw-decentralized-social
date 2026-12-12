import assert from 'node:assert/strict';
import {bytes,hex,makeReader,sealMessage,openMessage,readKey,wrapKey} from './dm-crypto.mjs';

assert.deepEqual(bytes(hex(Uint8Array.of(1,2,0,255))),Uint8Array.of(1,2,0,255));
assert.throws(()=>bytes('0xabc'));
assert.throws(()=>bytes('0xGG'));
const [first,peer,relay,next]=await Promise.all(Array.from({length:4},()=>makeReader()));
for(const device of [first,peer,next]){
  assert.equal(device.privateKey.extractable,false);
  assert.equal(device.key.length,846);
}
const aad=JSON.stringify(['alice','bob',1]),wrong=JSON.stringify(['alice','bob',2]);
const message='🌱'.repeat(420);
const {sealed,raw}=await sealMessage(first.key,aad,message);
sealed.peerWrapped=await wrapKey(peer.key,aad,raw);
raw.fill(0);
assert.equal(bytes(sealed.body).length,1696);
for(const wrap of [sealed.wrapped,sealed.peerWrapped]){
  assert.equal(bytes(wrap).length,384);
  for(const outsider of [relay,next])await assert.rejects(readKey(outsider.privateKey,aad,wrap));
}
await assert.rejects(sealMessage(first.key,aad,message+'!'));
await assert.rejects(sealMessage(first.key,aad,'\ud800'));
await assert.rejects(sealMessage(first.key,aad,' '));
await assert.rejects(readKey(first.privateKey,wrong,sealed.wrapped));
const local=await readKey(peer.privateKey,aad,sealed.peerWrapped);
const share=await wrapKey(next.key,aad,local);
local.fill(0);
for(const outsider of [relay,first])await assert.rejects(readKey(outsider.privateKey,aad,share));
const recovered=await readKey(next.privateKey,aad,share);
assert.equal(await openMessage(recovered,aad,sealed),message);
await assert.rejects(openMessage(recovered,wrong,sealed));
const damaged=bytes(sealed.body);
damaged[0]^=1;
await assert.rejects(openMessage(recovered,aad,{...sealed,body:hex(damaged)}));
recovered.fill(0);
console.log('PASS DM device envelopes, Unicode limit, wrong device, participant rewrap, context and corruption checks.');
