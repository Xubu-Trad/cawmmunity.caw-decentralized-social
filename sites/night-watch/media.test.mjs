import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { journalMedia } from './media.mjs';

const clip=journalMedia();
const read=name=>Uint8Array.from(readFileSync(join(process.env.CAW_SAMPLES,name)));
const fixture=(name,cb)=>test(name,{skip:!process.env.CAW_SAMPLES},()=>cb(read(name)));
const voice=clip.voice(Float32Array.from([.01,-.1,.88,-.44]));
const roundtrip=async (kind,a)=>{
  const item=await clip.prepare(kind,a),raw=clip.bytes(item.data);
  assert.deepEqual(await clip.prepare(kind,raw),item);
  assert.equal(item.label.cid,await clip.cid(raw));
  assert.equal(item.label.kind,kind);
  assert.equal(item.label.bytes,raw.length);
  assert.equal(Buffer.from(raw).includes('unpublished note'),false);
  return item;
};
test('CIDs match independent SHA-256 and bit-string base32 results',async()=>{
  const alphabet='abcdefghijklmnopqrstuvwxyz234567';
  const bytes=Buffer.concat([Buffer.from('01551220','hex'),createHash('sha256').update(voice).digest()]);
  const bits=[...bytes].map(b=>b.toString(2).padStart(8,'0')).join('')+'00';
  const encoded=bits.match(/.{5}/g).map(group=>alphabet[parseInt(group,2)]).join('');
  assert.equal('b'+encoded,await clip.cid(voice));
  assert.match('b'+encoded,/^bafkrei[a-z2-7]{51}[aeimquy4]$/);
  const changed=voice.slice();
  changed[44]^=1;
  assert.notEqual(await clip.cid(voice),await clip.cid(changed));
});
test('Canonical voice clips and exact duration boundary',async()=>{
  const samples=new Float32Array(441000);
  const audio=clip.voice(samples);
  assert.equal((await roundtrip('wav',audio)).label.ms,20000);
  assert.throws(()=>clip.voice(new Float32Array(samples.length+1)));
  assert.throws(()=>clip.voice(new Float32Array()));
});
test('Reject arbitrary wrappers, noncanonical transport, excess bytes and mismatched media',()=>{
  for(const kind of ['gif','mp4','webm','text/html','__proto__',null])assert.throws(()=>clip.normalize(kind,voice));
  for(const key of ['',null,'Zg',' /8=','+/==','SG VsbG8='])assert.throws(()=>clip.bytes(key));
  const a=new Uint8Array(clip.budget);
  assert.equal(clip.bytes(clip.base64(a)).length,clip.budget);
  assert.throws(()=>clip.bytes(clip.base64(new Uint8Array(clip.budget+1))));
});
test('Reject non-canonical WAV headers and partial samples',()=>{
  for(const i of [0,4,9,16,20,22,24,28,32,34,36,40]){
    const bad=voice.slice();
    bad[i]^=1;
    assert.throws(()=>clip.normalize('wav',bad));
  }
  assert.throws(()=>clip.normalize('wav',voice.slice(0,-1)));
});
fixture('mist.gif',async a=>{
  const result=await roundtrip('gif',a);
  assert(result.label.frames>=10 && result.label.ms>=1000);
  const large=a.slice();large[7]=255;
  assert.throws(()=>clip.normalize('gif',large));
  assert.throws(()=>clip.normalize('gif',a.slice(0,-1)));
  assert.throws(()=>clip.normalize('gif',new Uint8Array([...a,0])));
});
for(const file of ['sea.mp4','cloud.mp4'])fixture(file,async a=>{
  const {label}=await roundtrip('mp4',a);
  assert.equal(label.sound,file==='sea.mp4');
  assert.equal(label.height,100);
  assert.equal(label.width,160);
  for(const key of ['moov','stts','url ','avc1','mdat','dref','stsc']){
    const change=a.slice();
    const p=Buffer.from(a).indexOf(key,key==='avc1'?32:0);
    assert(p>0,key);
    change[p]=0;
    assert.throws(()=>clip.normalize('mp4',change),key);
  }
  const ref=Buffer.from(a).indexOf('url ');
  const external=a.slice();
  external[ref+7]=0;
  assert.throws(()=>clip.normalize('mp4',external));
  assert.throws(()=>clip.normalize('mp4',a.slice(0,-1)));
});
