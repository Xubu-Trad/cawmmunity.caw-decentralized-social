import {resolve} from 'node:path';
const groups=['source','stored','transfer'];
const expected=[14,18,5];
// A pass means only that all the specified software checks ran locally.
// Never echo error messages, paths, names, trial material or system details.
export async function summarize(stream,files){
  const seen=groups.map(()=>new Set()),counts=[0,0,0];
  let first='',finished=0;
  const stop=reason=>{if(!first)first=reason};
  for await(const {type,data} of stream){
    if(type==='test:summary'){
      if(data.file==null){
        finished++;
        if(!data.success||data.counts.tests!==37||data.counts.passed!==37)stop('runner summary');
      }
      continue;
    }
    if(!['test:pass','test:fail'].includes(type))continue;
    const index=files.indexOf(typeof data?.file==='string'?resolve(data.file):null);
    if(index===-1||data.nesting!==0||typeof data.name!=='string'||!data.name){
      stop('unexpected case');continue;
    }
    const batch=seen[index];
    if(batch.has(data.name)||batch.size>=expected[index]){stop('unexpected count');continue}
    batch.add(data.name);
    if(type!=='test:pass'||data.skip||data.todo){stop(groups[index]+' '+batch.size);continue}
    counts[index]++;
  }
  if(finished!==1||counts.some((n,i)=>n!==expected[i]))stop('missing results');
  const total=counts.reduce((a,b)=>a+b,0);
  const line=['Software only','invented records',...counts.map((n,i)=>groups[i]+' '+n+'/'+expected[i]),
    'total '+total+'/37',first?'first incomplete '+first:'checks passed','no custody or outage claim'].join(' · ');
  return {complete:first==='',line};
}
