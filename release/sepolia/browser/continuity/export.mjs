import {bundle} from '../build.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

if(process.argv.length!==3)throw Error('Usage: node export.mjs NEW_DIRECTORY');
const read=path=>readFileSync(new URL(path,import.meta.url));
const files={
  'index.html':read('./index.html'),'archive.css':read('./archive.css'),'archive.js':read('./archive.js'),
  'proof.js':await bundle('continuity/worker.mjs'),
  'veil.css':read('../../../../sites/immersion/veil.css'),'veil.js':read('../../../../sites/immersion/veil.js'),
  'vale.webp':read('../../../../integration/local-console/registration/web-art/vale0.webp'),
  'cinzel.woff2':read('../../../../sites/cinzel.woff2'),'cinzel-license.txt':read('../../../../sites/cinzel-license.txt'),
  'mark.svg':read('../../../../sites/mark.svg')
};
const out=process.argv[2];
mkdirSync(out);
for(const [name,data] of Object.entries(files)){
  writeFileSync(join(out,name),data,{flag:'wx'});
  console.log(createHash('sha256').update(data).digest('hex')+'  '+name);
}
