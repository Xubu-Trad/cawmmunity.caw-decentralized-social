// Only the test harness imports invented histories. The holder command
// has no path to this generator or the public example.
import {mkdirSync,readdirSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {names,encode,put,privateDir} from './range-reader.mjs';
import {successive} from './photo-example.mjs';

export function pieces(endpoints=[11,12,15,16,17],side='a',branch='a'){
  need(side==='a'||side==='b','side');
  let lo=0;
  return endpoints.map(n=>{
    const {held,settings,round,reference}=successive(n,n>=16?branch:'a');
    const split=held.map((file,i)=>{
      if(!i)return file;
      const rows=file.toString('utf8').trim().split('\n').map(line=>JSON.parse(line))
        .filter(row=>i===1?Number(row.number)>lo:i===2?Number(row[0].blockNumber)>lo:true);
      if(side==='b')rows.reverse();
      const lines=rows.map((row,id)=>encode(side==='a'?row:{jsonrpc:'2.0',id,result:row}));
      return lines.length?Buffer.concat(lines):encode([]);
    });
    lo=n;
    return {held:split,settings,round,reference};
  });
}

export function generate([out,side,...extra]){
  process.umask(0o077);
  need(process.platform==='linux'&&!extra.length&&Object.values(networkInterfaces()).flat()
    .every(x=>x.internal),'offline control only');
  privateDir(out);
  need(readdirSync(out).length===0,'new output only');
  const segments=pieces(undefined,side);
  const {roles,origin}=segments[0].settings;
  const file=(dir,name,buf)=>put(join(dir,name),buf);
  const save=(dir,name,s)=>file(dir,name,Buffer.from(s+'\n'));
  const subdir=(dir,name)=>{
    const path=join(dir,name);mkdirSync(path,{mode:0o700});return path;
  };
  const pins=subdir(out,'points'),store=subdir(out,'raw');
  save(pins,'parent',origin.slice(2));file(pins,'roles.json',encode(roles));
  save(out,'latest',segments.at(-1).reference);
  save(out,'name','mist');
  for(const {settings,round,reference,held} of segments){
    const n=String(settings.end);
    const dir=subdir(store,n);
    save(pins,n+'.round',round);save(pins,n+'.ref',reference);
    names.forEach((name,i)=>file(dir,name,held[i]));
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{generate(process.argv.slice(2))}
  catch{console.error('INCOMPLETE. Use a new private directory inside an isolated guest.');process.exitCode=2}
}
