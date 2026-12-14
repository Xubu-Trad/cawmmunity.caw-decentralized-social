// Layer the Journal controls onto a fresh preview. Never update the artwork
// fingerprint, the website source, or the previous distribution in place.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

if(process.argv.length!==3)throw Error('Usage: node sites/focus/build.mjs NEW_DIRECTORY');
const target=resolve(process.argv[2]);
const base=join(target,'agency');
const original=join(base,'preview');
const preview=join(target,'preview');
const local=name=>new URL(name,import.meta.url);
const run=(name,...args)=>execFileSync(process.execPath,[fileURLToPath(local(name)),...args],{stdio:'inherit'});
const hash=data=>createHash('sha256').update(data).digest('hex');

run('../agency/artwork.mjs');
mkdirSync(target);
run('../agency/build.mjs',base);
run('../agency/artwork.mjs',original);
const files=new Map();
for(const row of readFileSync(join(original,'SHA256SUMS'),'utf8').trim().split('\n')){
  const match=/^([a-f0-9]{64})  (cawmmunity\.(?:tech|codes)\/[a-z0-9][a-z0-9.-]*)$/.exec(row);
  if(!match)throw Error('Review preview inventory');
  const [,digest,name]=match;
  const bytes=readFileSync(join(original,name));
  if(files.has(name)||hash(bytes)!==digest)throw Error('Unexpected source '+name);
  files.set(name,bytes);
}
for(const site of ['cawmmunity.tech','cawmmunity.codes'])for(const ext of ['js','css']){
  const name=site+'/veil.'+ext;
  const bytes=files.get(name);
  if(!bytes?.equals(readFileSync(local('../immersion/veil.'+ext))))throw Error('Review focus boundary');
  files.set(name,Buffer.concat([bytes,Buffer.from('\n'),readFileSync(local('focus.'+ext))]));
}
mkdirSync(preview);
for(const site of ['cawmmunity.tech','cawmmunity.codes'])mkdirSync(join(preview,site));
const inventory=[];
for(const [name,bytes] of files){
  writeFileSync(join(preview,name),bytes,{flag:'wx'});
  inventory.push(hash(bytes)+'  '+name);
}
run('../agency/artwork.mjs',preview);
writeFileSync(join(preview,'SHA256SUMS'),inventory.sort().join('\n')+'\n',{flag:'wx'});
console.log(files.size+' files in '+preview);
