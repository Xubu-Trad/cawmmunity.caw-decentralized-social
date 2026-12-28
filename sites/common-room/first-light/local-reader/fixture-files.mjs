// Preload used only by the loopback browser rehearsal. Do not point it at
// a live database. Keep the site's real GET handler even in the offline run.
// All outbound requests fail closed except the exact pinned public files.
import assert from 'node:assert/strict';
import {createReadStream,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {catalog} from './assemble.mjs';
import {inventory} from './library.mjs';

const domain='https://firefox-settings-attachments.cdn.mozilla.net/';
const pinned=new Map([...inventory(catalog)].map(([hash,[path,n]])=>[domain+path,[hash,n]]));
const obtain=globalThis.fetch;
globalThis.fetch=async function(url,options){
  assert(pinned.has(url));
  assert.deepEqual(Object.keys(options).sort(),['method','redirect','signal']);
  assert.equal(options.method,'GET');
  assert.equal(options.redirect,'error');
  if(process.env.CAW_PACK_CDN==='1')return obtain(url,options);
  const folder=process.env.CAW_LANGUAGE_FILES;assert.ok(folder);
  const [hash,size]=pinned.get(url);
  const file=join(folder,hash+'.bin');
  const stat=lstatSync(file);assert(stat.isFile()&&stat.size===size);
  return new Response(Readable.toWeb(createReadStream(file)));
};
