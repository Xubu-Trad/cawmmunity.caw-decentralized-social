// Build the previous preview unchanged first. Only new output paths are used.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';

if(process.argv.length!==3) throw Error('Usage: node sites/lantern/build.mjs NEW_DIRECTORY');
const root=resolve(process.argv[2]);
mkdirSync(root);
const original=join(root,'previous');
const preview=join(root,'preview');
execFileSync(process.execPath,[fileURLToPath(new URL('../immersion/build.mjs',import.meta.url)),original],{stdio:'inherit'});
mkdirSync(preview);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const output=[];
function add(path,bytes){
  writeFileSync(join(preview,path),bytes,{flag:'wx'});
  output.push(sha(bytes)+'  '+path);
}
function insert(text,key,addition) {
  if(text.split(key).length!==2) throw Error('Review changed asset order '+key);
  return text.replace(key,()=>key+'\n  '+addition);
}
const publicSite='cawmmunity.tech';
for(const site of [publicSite,'cawmmunity.codes']){
  mkdirSync(join(preview,site));
  add(site+'/lantern.css',readFileSync(new URL('./lantern.css',import.meta.url)));
}
add(publicSite+'/lantern.js',readFileSync(new URL('./lantern.js',import.meta.url)));
for(const line of readFileSync(join(original,'SHA256SUMS'),'utf8').trim().split('\n')){
  const [expected,path]=line.split('  ');
  let bytes=readFileSync(join(original,path));
  if(sha(bytes)!==expected) throw Error('Unexpected prior file '+path);
  if(path.endsWith('/index.html')){
    let html=insert(bytes.toString(),'<link rel="stylesheet" href="veil.css">','<link rel="stylesheet" href="lantern.css">');
    if(path===publicSite+'/index.html')
      html=insert(html,'<script src="veil.js" defer></script>','<script src="lantern.js" defer></script>');
    bytes=Buffer.from(html);
  }
  add(path,bytes);
}
writeFileSync(join(preview,'SHA256SUMS'),output.sort().join('\n')+'\n',{flag:'wx'});
console.log(output.length,'files in '+preview);
