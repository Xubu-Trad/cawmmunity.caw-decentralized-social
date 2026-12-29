import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {one,put,privateDir} from './range-reader.mjs';
import {unpack} from './recover.mjs';
import {exercise} from './range-drill.mjs';
import {networkInterfaces} from 'node:os';

export function reading(folder){
  const raw=['blocks','receipts','proofs'].map(k=>one(join(folder,k+'.ndjson'),8<<20));
  const end=14,parts=unpack(raw,end);
  assert.equal(parts.blocks.get(end)?.[0]?.hash,
    '0xc25b1184fc3b83bc16430c881af8daf036bdd6d96840af4ad6323c27ccfc4829','only the invented reading control');
  const frames=['before','withdrawn'].map(s=>one(join(folder,s+'.json'),1<<20));
  const roles=JSON.parse(frames[1])[3].map(r=>r.slice(0,2));
  return {name:'example',end,parts,frames,roles,raw,points:[11,end]};
}

import {mkdirSync,writeFileSync,existsSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {runLinked} from './associated-drill.mjs';
const room=fileURLToPath(new URL('range-room.py',import.meta.url));
function show(h,d,base,side,step,name,fail=false){
  const out=h(d,step);
  mkdirSync(out,{mode:0o700});
  const [receipt,...more]=side;
  const r=spawnSync('python3',['-I','-B',room,more.length?'linked-page':'page',
    ...base,receipt,out,...more],{env:{PATH:process.env.PATH},encoding:'utf8',input:name+'\n',timeout:300000});
  assert(!(r.stdout+r.stderr).includes(name)&&!/[a-f0-9]{40}/.test(r.stdout+r.stderr));
  if(fail){
    assert(r.status===2&&!r.stdout&&r.stderr.startsWith('INCOMPLETE.')&&!readdirSync(out).length,
      'invalid history or selector cannot issue a reading');
    return;
  }
  assert.equal(r.status,0,'private page generation');
  const report=JSON.parse(r.stdout);
  assert(!report.signingEnabled&&!report.independentCustody&&report.transactionAssociation===!!more.length);
  const html=one(join(out,'private.html'),2<<20);
  const payload=/<template id="view">([a-zA-Z0-9+/=]+)<\/template>/.exec(html.toString())[1];
  const model=JSON.parse(Buffer.from(payload,'base64'));
  assert.equal(model.linked,!!more.length);
  return {html,model};
}

function readBoth(h,inputs,more,path){
  const linked=!!more,term=linked?'nightjar':'mist';
  const render=(d,s,who,fail)=>show(h,d,inputs(d),more?.[d]??[h(d,'receipt')],s,who,fail);
  const {html,model}=render('a','journal',term);
  const b=render('b','journal',term);
  assert(html.equals(b.html),'same feed at both stations');
  assert(model.changes.length>0&&model.posts.length>0&&model.actions.length>0);
  const first=model.posts.find(p=>p.sequence===1);
  assert.notEqual(first.originalWriter,first.currentHolder);
  const paid=model.actions.filter(e=>e.post===first.id&&e.recipient);
  assert(paid.length>0);
  if(linked){
    assert(paid.length===2&&paid.every(e=>e.recipientAtAction!==first.originalWriter&&
      e.recipientAtAction===first.currentHolder));
    assert(model.actions.every(e=>e.network?.hash&&BigInt(e.network.networkChargeWei)>0n));
    assert(model.actions.some(e=>e.recipient&&e.recipientNow!==e.recipientAtAction));
  }else{
    assert(paid[0].recipientAtAction===first.originalWriter&&paid[0].recipientNow===first.currentHolder);
    assert(!model.actions.some(e=>e.network));
    assert(model.posts.filter(p=>p.photo).length===2);
    const other=render('b','related','fern');
    assert(other.model.posts.some(p=>p.reference==='unchecked'&&p.body.startsWith('↳ ')));
    if(path){
      // Only invented content can be copied out for the browser exercise.
      privateDir(path);needInvented(model);
      needInvented(other.model);
      put(join(path,'mist.html'),html);put(join(path,'fern.html'),other.html);
    }
  }
  render('a','absent','absent26',true);
  // A late failure must not reuse the successful page, even on the same host.
  for(const [i,file] of ['blocks.ndjson','receipts.ndjson','slots.ndjson'].entries()){
    const src=join(inputs('b')[5],file),raw=one(src,8<<20);
    try{
      writeFileSync(src,raw.subarray(raw.indexOf(10)+1));
      render('b','broken-'+i,term,true);
    }finally{writeFileSync(src,raw)}
  }
  assert(render('b','repaired',term).html.equals(html));
  return {bothPagesMatched:true,originalWriterPreserved:true,holderChanged:true,missingPageRefused:true,
    changedArchiveRefused:3,restoredArchiveMatched:true,selectedPosts:model.posts.length,
    photosReferenced:model.posts.filter(p=>p.photo).length,recipientDifferentFromWriter:
    paid.filter(e=>e.recipientAtAction!==first.originalWriter).length,networkPayerPresent:linked};
}

function needInvented(view){
  // Real archives never take the export path, even if all counts agree.
  assert(!view.linked&&view.blocks===14&&view.receipts===21&&
    view.posts.every(p=>['The light above the valley.', '↳ 0x', 'The lantern has changed hands.']
      .some(body=>p.body.startsWith(body))));
}

export async function run([mode,...args]){
  process.umask(0o077);
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated loopback only');
  if(mode==='linked'){
    assert(args.length===6);
    return runLinked(args,(h,all,selected,inputs,more)=>readBoth(h,inputs,more));
  }
  assert(mode==='invented'&&[3,4].includes(args.length));
  const [folder,go,observer,out]=args;
  const v=await exercise(reading(resolve(folder)),resolve(go),resolve(observer),undefined,
    (h,inputs)=>readBoth(h,inputs,null,out));
  return {...v,sample:'invented reading'};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the practice records, isolated room and private output folder.');
    process.exitCode=2;
  });
