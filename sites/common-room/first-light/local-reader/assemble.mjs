// MPL-2.0 and MIT dependencies, pinned and shipped from this source tree.
// No request for remote JS, mutable library tag or key at runtime.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {startReader} from './reader.mjs';
const pins={
  "bergamot.js": "faff1ef6285b0d26f01787776fd49299dfb756ecb9688aa990c250e66797b47d",
  "fzstd.mjs": "1a901fc5a58c349bbdb4f2aa1e688637ef56891ec58243a9f0cd863166b0d2a4",
  "MIT.txt": "09edb7d111972cbb9e4c633627d8f7ced76c5a0b88941238def940d930d2d336",
  "MPL-2.0.txt": "1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5",
  "packs.json": "b532c9c7e4e9ee535fc110fe6441c853af550606ff36bc5f0d6de16d96cd7fdf"
};
function read(name){
  const f=readFileSync(new URL(name,import.meta.url));
  assert.equal(createHash('sha256').update(f).digest('hex'),pins[name],name);
  return f.toString('utf8');
}
export const catalog=JSON.parse(read('packs.json'));

export function makeReader(){
  // With a supplied Uint8Array, fzstd 0.1.1 compares the entire buffer to
  // 1 twice. Abstract equality coerces it to a comma-separated string. This
  // exhausted WebKit while unpacking a single Japanese model. The sentinel
  // is always a number, so preserve the upstream file and types at build.
  const upstream=read('fzstd.mjs');
  assert.equal(upstream.match(/\bw [!=]= 1\b/g)?.length,2);
  const z=upstream.replace('w == 1','w === 1').replace('w != 1','w !== 1')
    .replace(/^export \{ Decompress \};$/m,'')
    .replace('export var ZstdErrorCode','var ZstdErrorCode')
    .replace('export function decompress','function decompress');
  assert(!z.includes('export '));
  const note='Mozilla Bergamot translator and translation models (MPL-2.0). Source and build instructions in sites/common-room/first-light/local-reader at github.com/Xubu-Trad/cawmmunity.caw-decentralized-social (web/first-light).';
  return '/* '+note+'\n'+read('MPL-2.0.txt')+'\n'+read('MIT.txt')+'*/\n'+
    'if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){\n'+
    '(function(){\n'+read('bergamot.js')+'\n'+
    '('+startReader.toString()+')('+JSON.stringify(catalog)+',(function(){\n'+z+'\nreturn decompress;})(),loadBergamot)\n})();\n}\n';
}
