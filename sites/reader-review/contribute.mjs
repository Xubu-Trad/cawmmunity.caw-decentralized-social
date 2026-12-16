// Built only for voluntary language contributions. Never selects a release.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,lstatSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {catalogs,hash,sha,read,validate,languages} from '../reading/catalog.mjs';
import {draftBook} from './draft-book.mjs';

export function packet(){
  const {base,register}=catalogs();
  const raw=read('candidate.json');
  const manifest=JSON.parse(raw);
  assert.ok(manifest.release==='HOLD' && manifest.publicSigning===false && manifest.deploy===false);
  assert.equal(hash(register),manifest.catalogRegister);
  const unstarted=register.filter(x=>x.status==='UNTRANSLATED' && x.count===0);
  assert.ok(unstarted.length);
  return {candidate:sha(raw),sourceSha256:hash(base.en),source:base.en,
    languages:unstarted.map(({id,name,direction})=>({id,name,direction,alias:languages.find(row=>row[0]===id)[2]}))};
}

export function buildPage(pack){
  const local=file=>readFileSync(new URL(file,import.meta.url),'utf8');
  const fingerprint=v=>createHash('sha256').update(v).digest('base64');
  const data=JSON.stringify(pack).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
  const js="'use strict';\n"+draftBook.toString()+'\nconst pack='+data+';\n'+local('contribute.js');
  const css=local('contribute.css');
  assert.ok(!/<\/(?:style|script)/i.test(js+css));
  return local('contribute.html').replace('STYLEPIN',fingerprint(css)).replace('SCRIPTPIN',fingerprint(js))
    .replace('STYLESHEET',()=>css).replace('APPLICATION',()=>js);
}

export function inspect(pack,raw){
  const {language,total,entries}=draftBook(pack).decode(raw);
  const values=Object.fromEntries(entries);
  const missing=Object.keys(pack.source).filter(k=>!Object.hasOwn(values,k));
  const unchanged=entries.filter(([k,v])=>v===pack.source[k]).map(([k])=>k);
  if(!missing.length)validate(language,pack.source,values);
  return {source:pack.sourceSha256,candidate:pack.candidate,language,total,
    proposed:entries.length,missing,unchanged,publication:'HOLD',
    nativeReview:'PENDING',financialAndPrivacy:'PENDING',browserTests:'NOT_RUN'};
}

function main([mode,path,...extra]){
  assert.ok(path && !extra.length && ['page','inspect'].includes(mode),
    'Use page NEW_FILE.html or inspect DRAFT.json');
  const pack=packet();
  if(mode==='page'){
    const html=buildPage(pack);
    writeFileSync(path,html,{flag:'wx'});
    console.log(JSON.stringify({candidate:pack.candidate,sha256:sha(html),languages:pack.languages.length}));
    return;
  }
  const stat=lstatSync(path);
  assert.ok(stat.isFile() && stat.size>0 && stat.size<=8388608);
  const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(path));
  const result=inspect(pack,raw);
  console.log(JSON.stringify(result,null,2));
  if(result.missing.length)process.exitCode=2;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main(process.argv.slice(2));
