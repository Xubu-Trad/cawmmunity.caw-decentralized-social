// Run on a new directory. Only the invented public control. We never
// modify an original. A torn copy has to fail in a fresh destination.
import {mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {one,put,names,privateDir} from './range-reader.mjs';
import {recoverSample} from './photo-reopen.mjs';
import {prepare} from './photo-setup.mjs';

export function check([dir,...extra]){
  process.umask(0o077);
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal)&&
    !extra.length,'offline practice');
  privateDir(dir);
  need(!readdirSync(dir).length,'new directory');
  const fresh=(parent,n)=>{
    const p=join(parent,n);mkdirSync(p,{mode:0o700});return p;
  };
  const input=fresh(dir,'generated');
  prepare([input]);
  const before=[];
  let rejected=0;
  for(const role of ['a','b']){
    const workspace=fresh(dir,role),original=join(input,role);
    const expected=['ordinary','pins','first-after','reserve-after'];
    const files=['first.json','reserve.json'];
    for(const folder of expected){
      for(const name of readdirSync(join(original,folder)))files.push(join(folder,name));
    }
    const targets=[...names.map(n=>join('ordinary',n)),...['parent','programs','round','reference','receipt',
      'first','reserve'].map(k=>join('pins',k)),'first.json','reserve.json'];
    function duplicate(i,target){
      const station=fresh(workspace,'copy-'+i);
      for(const folder of expected)fresh(station,folder);
      if(target)need(files.includes(target),'known source');
      for(const name of files){
        const raw=one(join(original,name),1<<20);
        put(join(station,name),target===name?raw.subarray(0,Math.max(1,raw.length>>1)):raw);
      }
      return station;
    }
    for(const [i,target] of targets.entries()){
      const out=fresh(workspace,'failed-'+i),station=duplicate(i,target);
      let refused=false;
      try{recoverSample([role,station,out])}catch{refused=true}
      need(refused&&!readdirSync(out).some(n=>n.endsWith('.html')),'unexpected page on a torn copy');
      rejected++;
    }
    const station=duplicate('intact'),out=fresh(workspace,'intact');
    const result=recoverSample([role,station,out]);
    need(result.afterReserve===1&&result.media==='PARTIAL'&&result.independentCustody===false,'reserve');
    before.push(['mist','fern'].map(name=>one(join(out,name+'.html'),2<<20)));
  }
  need(before[0].every((entry,i)=>entry.equals(before[1][i])),'different pages');
  return {scope:'INVENTED_EXAMPLE_ONLY',rejected,matchingPages:2,receipts:21,
    heldByOutsideOperator:false,outageProved:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(check(process.argv.slice(2))))}
  catch{console.error('INCOMPLETE. Check the invented inputs and use a fresh practice directory.');process.exitCode=2}
}
