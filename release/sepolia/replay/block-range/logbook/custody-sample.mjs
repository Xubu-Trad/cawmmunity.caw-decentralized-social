// One holder at a time can practice with the public invented history.
// Never obtain a reference for a real rehearsal from this process.
import {realpathSync,mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {privateResult,input} from '../state/state.mjs';
import {answer} from '../state/project.mjs';
import {need} from '../state/trie.mjs';
import {rawData,endpoint} from './custody-archive-fixture.mjs';
import {main as reference} from './custody-reference.mjs';
import {main as intake} from './custody-intake.mjs';

export function replies(source){
  const {end,roles,frames,points,parts}=source;
  const pins=JSON.parse(input(new URL('./example/pins.json',import.meta.url)));
  need(end===12&&roles.length===4,'public example only');
  const table=new Map();
  for(const [i,n] of points.entries()){
    table.set(parts.blocks.get(n)[0].hash,async q=>{
      const {responses}=answer(frames[i],{...pins,point:n},[q]);
      need(responses.length===1&&!Array.isArray(responses[0]),'sample proof');
      return {jsonrpc:'2.0',id:q.id,result:responses[0]};
    });
  }
  return table;
}
export async function sample(args){
  const [op,round,mode,fp,dest]=args;
  need(op==='observer'?args.length===2:op==='holder'&&args.length===5&&
    ['records','held'].includes(mode),'exercise only');
  const dir=mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-sample-'));
  try{
    const roles=join(dir.path,'programs');
    writeFileSync(roles,JSON.stringify(JSON.parse(input(new URL('./example/after.json',import.meta.url)))[3].map(x=>x.slice(0,2))),{flag:'wx',mode:0o600});
    if(op==='observer'){
      const root=new URL('./example/',import.meta.url);
      return await reference(['reference','example',round,roles,'-','records',
        ...['blocks','proofs'].map(k=>fileURLToPath(new URL(k+'.ndjson',root)))]);
    }
    const source=rawData('example');
    return await endpoint(source.parts,replies(source),async port=>
      intake(['start','example-paths',mode,round,fp,roles,dest,port]));
  }finally{dir.remove()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  sample(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Use a fresh private directory and the public example reference.');
    process.exitCode=2;
  });
}
