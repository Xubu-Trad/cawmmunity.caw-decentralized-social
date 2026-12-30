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
const artRoot='https://raw.githubusercontent.com/Xubu-Trad/cawmmunity.caw-decentralized-social/'+
  'e521fe9a22750001f359a1c741353b3cbe9668b7/sites/common-room/first-light/gallery/';
const obtain=globalThis.fetch;
globalThis.fetch=async function(url,options){
  if(typeof url==='string'&&url.startsWith(artRoot)){
    const pack=url.slice(artRoot.length);
    assert(/^sheet-(roseglass|northlight)-[1-4]\.bin$/.test(pack)||
      /^(tech|codes|journal|boards)-(roseglass|northlight)\.webp$/.test(pack));
    assert.deepEqual(Object.keys(options).sort(),['credentials','method','redirect','referrerPolicy','signal']);
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    if(process.env.CAW_GALLERY_OFFLINE==='1')throw Error('Offline artwork fixture');
    const file=join(import.meta.dirname,'..','gallery',pack);
    const stat=lstatSync(file);assert(stat.isFile()&&stat.size<=2097152);
    return new Response(Readable.toWeb(createReadStream(file)));
  }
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
