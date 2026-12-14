// Materialize a separately reviewable website variant. Never rewrite the pinned site.
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if(process.argv.length!==3)throw Error('Usage: node sites/immersion/build.mjs NEW_DIRECTORY');
const here=dirname(fileURLToPath(import.meta.url));
const output=resolve(process.argv[2]);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=path=>{
  if(!lstatSync(path).isFile())throw Error('Expected a regular input file '+path);
  return readFileSync(path);
};
function once(text,key,replacement){
  if(text.split(key).length!==2)throw Error('Review changed site boundary '+key);
  return text.replace(key,()=>replacement);
}
function adapt(name,bytes){
  if(name.endsWith('.html')){
    let page=once(bytes.toString(),'<script src="tools.js" defer></script>',
      '<link rel="stylesheet" href="veil.css">\n  <script src="tools.js" defer></script>\n  <script src="veil.js" defer></script>');
    return Buffer.from(page);
  }
  if(name==='intro.js'){
    return Buffer.from(once(bytes.toString(),'if (screen.open) return;',
      "if (screen.open || reduced.matches || document.documentElement.dataset.reading || 'motionPaused' in document.documentElement.dataset) return;"));
  }
  return bytes;
}
const files=new Map();
const inventory=read(join(here,'..','SHA256SUMS')).toString().trim().split(/\r?\n/);
for(const row of inventory){
  const match=/^([a-f0-9]{64})  (cawmmunity\.(?:tech|codes))\/([a-z0-9][a-z0-9.-]*)$/.exec(row);
  if(!match)throw Error('Unexpected distribution path');
  const [,expected,site,name]=match;
  const bytes=read(join(here,'..','dist',site,name));
  if(expected!==sha(bytes))throw Error('Rebuild the original package before proceeding. Drift in '+name);
  files.set(site+'/'+name,adapt(name,bytes));
}
for(const site of ['cawmmunity.tech','cawmmunity.codes']){
  if(!files.has(site+'/index.html'))throw Error('Missing website');
  for(const file of ['veil.js','veil.css']) files.set(site+'/'+file,read(join(here,file)));
}
mkdirSync(output);
for(const site of ['cawmmunity.tech','cawmmunity.codes'])mkdirSync(join(output,site));
const lines=[];
for(const [name,bytes] of files){
  writeFileSync(join(output,name),bytes,{flag:'wx'});
  lines.push(sha(bytes)+'  '+name);
}
writeFileSync(join(output,'SHA256SUMS'),lines.sort().join('\n')+'\n',{flag:'wx'});
console.log(files.size+' separately packaged files, original inputs verified');
