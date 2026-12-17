// Offline, two fixed public Sepolia examples only. Write an unused, private
// directory. Never modify a source or credit any file with trusted provenance.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {plan} from '../portable-inputs/plan.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {readRecord,pathOf} from '../block-range/parts/capture.mjs';
import {openFragments} from './store.mjs';
import {packRaw,resolveRequests} from './repair.mjs';

function destination(dir){
  mkdirSync(dir,{mode:0o700});
  const output=pathOf(dir);
  let length=0;
  return (name,record)=>{
    assert(/^[a-z0-9-]+\.json$/.test(name)&&name.length<=100);
    const data=Buffer.from(JSON.stringify(record)+'\n');
    assert(data.length<=1024*1024&&(length+=data.length)<=96*1024*1024);
    writeFileSync(join(output,name),data,{mode:0o600,flag:'wx',flush:true});
  };
}

export async function repair(number,folder,out,parts){
  const target=blocks.find(b=>b.number===number);
  assert(target&&parts.length>=1&&parts.length<=16);
  const source=pathOf(folder);
  const read=n=>readRecord(join(source,n+'.json'));
  const chain=read('chain'),header=read('header'),parent=read('parent'),payload=read('payload');
  assert.equal(chain,'0xaa36a7');
  const now=Math.floor(Date.now()/1000);
  const clock={now,maxAgeSeconds:now,maxFutureSeconds:0};
  const tip=verifySepoliaHeader(header,{...clock,number,hash:target.hash});
  const before=verifySepoliaHeader(parent,{...clock,number:number-1,hash:tip.parentHash});
  const selected={hash:tip.parentHash,stateRoot:before.stateRoot};
  const pool=openFragments(parts.map(p=>readRecord(p)));
  const save=destination(out);
  for(const [key,value] of Object.entries({chain,header,parent,payload}))save(key+'.json',value);
  const restored=[];
  for(let round=0;round<3;round++){
    const remaining=await plan(number,out);
    if(remaining.status==='PASS_WITHIN_SCOPE'){
      assert(remaining.block===number&&remaining.executionVerified===false&&remaining.requests.length===0);
      return {...remaining,restored};
    }
    assert.equal(remaining.status,'INCOMPLETE');
    assert.equal(remaining.stage,['parent and proof paths','code and deletion siblings'][round]);
    const result=resolveRequests(pool,selected,remaining.requests,save);
    restored.push({stage:remaining.stage,written:result.written});
    if(result.unresolved)return {status:'INCOMPLETE',block:number,stage:remaining.stage,
      network:false,executionVerified:false,initialTrustEstablished:false,operatorIndependenceEstablished:false,
      restored,unresolved:result.unresolved,missing:result.missing};
  }
  throw Error('planner did not finish');
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,...args]=process.argv.slice(2);
    if(mode==='pack'){
      const [out,...files]=args;
      assert(out&&files.length>=1&&files.length<=1100);
      function* records(){for(const f of files)yield readRecord(f)}
      const parts=packRaw(records());
      const save=destination(out);
      parts.forEach((p,i)=>save('part-'+i+'.json',p));
      console.log(JSON.stringify({status:'UNVERIFIED_INPUT',parts:parts.length}));
    }else{
      const [n,base,out,...files]=args;
      assert(mode==='restore'&&n===String(Number(n))&&out);
      const result=await repair(Number(n),base,out,files);
      console.log(JSON.stringify(result,null,2));
      if(result.status==='INCOMPLETE')process.exitCode=2;
    }
  }catch{
    console.error('INCOMPLETE. parent.mjs pack NEW_DIR RECORD ... | restore HEIGHT BASE NEW_DIR PART ...');
    process.exitCode=1;
  }
}
