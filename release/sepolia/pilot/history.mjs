// Extend the pinned PR81 history without replacing its last partial batch.
// Acquisition does not confer trust. Verify every transition with first.mjs.
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {read,lightClient} from '../observer/transport.mjs';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';
const first=1102, base=1439;
const sha=x=>createHash('sha256').update(x).digest('hex');
const requireOk=x=>{if(!x)throw Error('Incomplete committee extension');};
const pin='2908a2b04700183935128db0179d20985c7b51c08001c91f92dc4472b7c241f7';
export function append(rows,more,start,count){
  requireOk(Array.isArray(more)&&Array.isArray(rows)&&count>0&&more.length===count&&
    rows.length+count<=10&&Number.isInteger(start)&&start>=base&&start+count<=first+400&&Number.isInteger(count));
  for(const [i,step] of more.entries()){
    const n=step?.data?.signature_slot;
    requireOk(typeof n==='string'&&/^[1-9][0-9]{0,13}$/.test(n)&&
      Math.floor(Number(n)/8192)===start+i&&step.data.next_sync_committee&&
      step.data.finalized_header&&step.data.sync_aggregate);
  }
  return [...rows,...more];
}
export async function extend(inputs,folder,target,request=read){
  requireOk(Number.isInteger(target)&&target>base&&target<=first+400);
  const bytes=snapshot(join(inputs,'SHA256SUMS'),8192);
  requireOk(sha(bytes)===pin);
  const sums=bytes.toString().trimEnd().split('\n');
  const prev=name=>{
    const b=snapshot(join(inputs,'history',name));
    requireOk(sums.includes(sha(b)+'  history/'+name));return b;
  };
  mkdirSync(folder,{mode:0o700});
  const lines=[];
  const save=(name,buf)=>{
    writeFileSync(join(folder,name),buf,{flag:'wx',mode:0o600});
    lines.push(sha(buf)+'  '+name+'\n');
  };
  save('base.json',prev('base.json'));
  for(let p=first;p<target;p+=10){
    const name=p+'.json',end=Math.min(target,p+10);
    if(end<=base){save(name,prev(name));continue;}
    const rows=p<base?decode(prev(name)):[];
    requireOk(rows.length===Math.max(0,base-p));
    const n=p+rows.length,k=end-n;
    const more=await request(lightClient+'updates?start_period='+n+'&count='+k);
    save(name,Buffer.from(JSON.stringify(append(rows,more,n,k))));
  }
  save('SHA256SUMS',Buffer.from(lines.join('')));
  return {target,rotations:target-first,indexSha256:sha(lines.join('')),verified:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,inputs,dest,p,...rest]=process.argv.slice(2);
  requireOk(mode==='--online'&&/^[1-9]\d{3}$/.test(p)&&!rest.length);
  console.log(JSON.stringify(await extend(inputs,dest,Number(p))));
}
