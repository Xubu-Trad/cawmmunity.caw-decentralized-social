// This separate review distribution never writes sites/dist or a public project.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {page} from './page.mjs';
import {check,requireReview} from './check.mjs';
import {questions} from '../agency/questions.mjs';

if(process.argv.length!==3) throw Error('Usage: node sites/access/build.mjs NEW_DIRECTORY');
const dir = resolve(process.argv[2]);
const base = join(dir,'focus');
const origin = join(base,'preview');
const preview = join(dir,'preview');
const local = f => fileURLToPath(new URL(f,import.meta.url));
const read = f => readFileSync(local(f),'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const add = (name,bytes) => writeFileSync(join(preview,name),bytes,{flag:'wx'});
const run = (f,...args) => execFileSync(process.execPath,[local(f),...args],{stdio:'inherit'});
const {messages,errors} = check();
requireReview(messages);
// Keep Agency's no-connect offline reader, original CSS/font/art, price
// calculations, raw excerpts and decision register. Hash both new inline
// blocks. Do not grant general inline execution or fetch translations.
function decisionReader(previous,guide){
  const labels={};
  for(const lang of ['en','ja']){
    labels[lang]=Object.fromEntries(Object.entries(messages[lang]).filter(([k])=>k.startsWith('decision.')));
    labels[lang]['nav.title']=labels[lang]['decision.title']+' · CAW';
  }
  const key=i=>'decision.q'+String(i+1).padStart(2,'0')+'-';
  for(const [i,fields] of questions.entries()){
    for(const [j,suffix] of ['title','trial','prompt'].entries())
      if(labels.en[key(i)+suffix]!==fields[j]) throw Error('Reconcile the English evidence reader');
  }
  const style=read('decisions.css');
  const script='\n{\nconst destination='+JSON.stringify(guide)+';\nconst pairs='+JSON.stringify(labels)+';\n'+
    read('locale.mjs').replace(/^export function /gm,'function ')+'\n'+read('decisions.js')+'\n}\n';
  let html=previous.toString('utf8');
  const hash64=bytes=>createHash('sha256').update(bytes).digest('base64');
  for(const [tag,chunk] of [['style',style],['script',script]]){
    const contents=html.split('<'+tag+'>');
    if(contents.length!==2 || chunk.includes('</'+tag))throw Error('Reader boundary');
    const raw=contents[1].split('</'+tag+'>')[0];
    const before=hash64(raw),after=hash64(raw+chunk);
    if(!html.includes(tag+"-src 'sha256-"+before+"'")) throw Error('Reader policy mismatch');
    html=html.replace(before,after).replace('</'+tag+'>',()=>chunk+'</'+tag+'>');
  }
  return Buffer.from(html);
}
mkdirSync(dir);
run('../focus/build.mjs',base);
const index = readFileSync(join(origin,'SHA256SUMS'));
if(sha(index)!=='56fa8e06ba069347204f01593ed770e43046cda1274097164d9874e73a16b988') throw Error('Review the changed Focus baseline');
const files = new Map();
for(const line of String(index).trim().split('\n')){
  const [,digest,name] = /^([a-f0-9]{64})  (cawmmunity\.(?:tech|codes)\/[a-z0-9][a-z0-9.-]*)$/.exec(line);
  const bytes = readFileSync(join(origin,name));
  if(files.has(name) || sha(bytes)!==digest) throw Error('Unexpected input '+name);
  files.set(name,bytes);
}
const code = `(() => {
'use strict';
const messages = ${JSON.stringify(Object.fromEntries(['en','ja'].map(lang=>[lang,Object.fromEntries(Object.entries(messages[lang]).filter(([k])=>!k.startsWith('wallet.') && !k.startsWith('review.') && (!k.startsWith('decision.') || k==='decision.link')))])))};
${read('samples.mjs').replace('export function sampleReading','function sampleReading')}
window.exampleReading = sampleReading;
window.cawErrors = new Map(Object.entries(${JSON.stringify(errors)}));
${read('locale.mjs').replace(/^export function /gm,'function ')}
${read('entrance.js')}
})();\n`;
const scripts = ['intro','journal','lantern','motion','scenes','social','tools','veil'].map(s=>s+'.js');
const temp = mkdtempSync(join(tmpdir(),'caw-bind-'));
try{
  for(const file of scripts) writeFileSync(join(temp,file),files.get('cawmmunity.tech/'+file));
  for(const extra of [['--check'],[]]) execFileSync('git',['apply','--no-index',...extra,local('bindings.patch')],{cwd:temp});
  for(const name of scripts) execFileSync(process.execPath,['--check',join(temp,name)]);
  for(const domain of ['tech','codes']){
    const prefix = 'cawmmunity.'+domain+'/';
    const home = domain==='tech'?'index.html':'tech.html';
    const guide = domain==='codes'?'index.html':'codes.html';
    files.set(prefix+'decisions.html',decisionReader(files.get(prefix+'questions.html'),guide));
    for(const name of scripts) files.set(prefix+'i-'+name,readFileSync(join(temp,name)));
    files.set(prefix+'i18n.js',Buffer.from(code));
    files.set(prefix+'access.css',readFileSync(local('access.css')));
    for(const [src,dst,docs] of [[home,'reference.html',false],[guide,'technical.html',true]]){
      const raw = files.get(prefix+src);
      files.set(prefix+dst,raw);
      files.set(prefix+src,Buffer.from(page(String(raw),docs,home,guide,messages)));
    }
  }
} finally { rmSync(temp,{recursive:true,force:true}); }
mkdirSync(preview);
for (const domain of ['tech','codes']) mkdirSync(join(preview,'cawmmunity.'+domain));
const lines=[];
for(const [name,bytes] of files){
  add(name,bytes);
  lines.push(sha(bytes)+'  '+name);
}
const published = lines.sort().join('\n')+'\n';
add('SHA256SUMS',published);
run('../agency/artwork.mjs',preview);
console.log(JSON.stringify({files:files.size, inventory:sha(published),review:'INCOMPLETE',preview}));
