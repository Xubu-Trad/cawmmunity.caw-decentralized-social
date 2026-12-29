// Only invented inputs. Do not import this file from the recovery process.
import {mkdirSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {photoExample,sampleJPEG} from './photo-example.mjs';
import {encode,rebuild,put,privateDir,one,bytes,names} from './range-reader.mjs';
import {run as media} from './photo-copies.mjs';

export function reversed(held){
  return held.map((buf,i)=>i===0?Buffer.from(buf):Buffer.concat(
    buf.toString().trim().split('\n').reverse().map((line,id)=>encode({jsonrpc:'2.0',id,result:JSON.parse(line)}))));
}
export function prepare([dir,...extra]){
  process.umask(0o077);
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal)&&
    !extra.length,'isolated example');
  privateDir(dir);
  need(!readdirSync(dir).length,'new directory');
  const {held,settings,reference,round}=photoExample();
  const child=(d,k)=>{const path=join(d,k);mkdirSync(path,{mode:0o700});return path};
  const save=(d,k,value)=>{
    const path=join(d,k);
    put(path,typeof value==='string'?Buffer.from(value+'\n'):value);
    return path;
  };
  const h=bytes(sampleJPEG)+'.jpg';
  for(const [i,parts] of [held,reversed(held)].entries()){
    const station=child(dir,i?'b':'a'),ordinary=child(station,'ordinary'),pins=child(station,'pins');
    const seal=encode(rebuild(parts,settings,round,reference).receipt);
    names.forEach((name,j)=>save(ordinary,name,parts[j]));
    const args=['14',save(pins,'parent',settings.origin.slice(2)),save(pins,'programs',encode(settings.roles)),
      save(pins,'round',round),save(pins,'reference',reference),ordinary,save(pins,'receipt',bytes(seal))];
    for(const key of ['first','reserve']){
      const before=child(station,key+'-before'),after=child(station,key+'-after');
      const inventory=join(station,key+'.json');
      save(before,h,sampleJPEG);
      media(['keep',...args,key,before,inventory]);
      save(pins,key,bytes(one(inventory,48<<10)));
      // Simulated outage. Original control directories are preserved.
      // One first copy vanishes. The other contains altered bytes.
      if(key==='reserve')save(after,h,sampleJPEG);
      else if(i)save(after,h,Buffer.concat([sampleJPEG,Buffer.from([1])]));
    }
  }
  return {scope:'INVENTED_EXAMPLE_ONLY',stations:2,copiesPerStation:2,independentCustody:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(prepare(process.argv.slice(2))))}
  catch{console.error('INCOMPLETE. Use a fresh private practice directory in an offline guest.');process.exitCode=2}
}
