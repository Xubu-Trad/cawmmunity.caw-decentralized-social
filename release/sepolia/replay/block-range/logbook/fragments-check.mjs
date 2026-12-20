// One-machine rehearsal. Only this producer sees the complete invented inputs.
// Reader processes get the pins, held records and output directory, no endpoint.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdtempDisposableSync,readFileSync,readdirSync,unlinkSync,watch} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sample,seed,put,encode} from './adopt-fixture.mjs';
import {recover,selected,flags} from './recover.mjs';
import {fragments} from './fragment-fixture.mjs';
const extended=process.argv.length===4&&process.argv[2]==='--extended';
assert(process.platform==='linux'&&(process.argv.length===2||extended));
const fixture=sample(extended?resolve(process.argv[3]):null);
const {points,...base}=fixture.options;
const control=recover(fixture.files,fixture.options);
const path=relative=>fileURLToPath(new URL(relative,import.meta.url));
const read=path('./gather.mjs'),receive=path('./adopt.mjs');
const disposable=()=>mkdtempDisposableSync(join(tmpdir(),'caw-archivist-'));
const names=['mist','fern'];
const run=(args,{input='',success=true}={})=>{
  const p=spawnSync(process.execPath,args,{env:{},encoding:'utf8',timeout:45000,input});
  assert(!p.error&&!p.signal);
  if(!success){
    assert.equal(p.status,2);assert.equal(p.stdout,'');assert.match(p.stderr,/^INCOMPLETE/);
    assert(!/mist|fern|0x|caw-archivist-/.test(p.stderr));
    return;
  }
  assert.equal(p.status,0);
  return p.stdout;
};
const receiver=path('./fragments.mjs');
const archive=fragments(fixture);
const isFragment=n=>/^fragment-[a-f0-9]{64}\.ndjson$/.test(n);
const at=(folder,i)=>join(folder,'proofs-'+i+'.ndjson');
async function stopAfterLastPart(args,dir){
  const old=readdirSync(dir).filter(isFragment);
  assert.equal(old.length,1);
  const events=watch(dir);
  let stopped=false,out=0;
  const proc=spawn(process.execPath,args,{env:{},stdio:['ignore','pipe','pipe'],timeout:45000});
  const exited=once(proc,'close');
  proc.stdout.on('data',b=>out+=b.length);
  proc.stderr.resume();
  events.on('change',(_event,name)=>{
    if(!stopped&&isFragment(name)&&!old.includes(name)&&existsSync(join(dir,name)))stopped=proc.kill('SIGKILL');
  });
  try{
    const [status,signal]=await exited;
    assert(stopped&&status===null&&signal==='SIGKILL'&&!out);
    assert.equal(readdirSync(dir).filter(isFragment).length,2);
  }finally{events.close()}
}
async function exercise(side){
  const local=disposable(),holds=[disposable(),disposable()];
  const roles=join(local.path,'roles'),receiptDest=join(local.path,'collection'),dest=join(local.path,'reader');
  const retained=join(receiptDest,'history'),logs=join(dest,'history'),inbox=join(receiptDest,'candidates');
  const args=[String(base.end),base.tip,base.binding,roles];
  const assemble=(...files)=>[receiver,'--join',receiptDest,...args,...files];
  const plan=()=>run([receiver,'--plan',receiptDest,...args]).trim();
  const adoption=(point,history,proofs)=>[receive,'--join',dest,String(point),...args,...history,'--',...proofs];
  const view=(point,extra=[])=>[read,'--read',String(point),...args,logs,'--',join(dest,'proofs-'+point),...extra];
  const partial={success:false};
  try{
    put(roles,encode([base.roles]));
    const files=holds.map((h,i)=>{
      const loc=join(h.path,'receipts.ndjson');put(loc,archive.deliveries[i]);return loc;
    });
    for(const p of points){
      const origin=disposable();
      try{
        const {paths}=await seed(origin.path,fixture,p);
        for(let i=0;i<2;i++)put(at(holds[i].path,p),readFileSync(paths[i]));
      }finally{origin.remove()}
    }
    // Both parties have partial, nonidentical archives covering the same
    // window. Copy proof files to the new reader before the holders leave.
    const receiptCopy=files.map((src,i)=>{
      const raw=join(local.path,'arrival-'+i);put(raw,readFileSync(src));
      for(const p of points)put(at(local.path,i+'-'+p),readFileSync(at(holds[i].path,p)));
      return raw;
    });
    for(const h of holds)h.remove();
    assert(!files.some(f=>existsSync(f)));
    run(assemble(receiptCopy[side]),partial);
    unlinkSync(receiptCopy[side]);
    assert(!existsSync(retained));
    const wanted=plan().split('\n').map(x=>JSON.parse(x));
    assert(wanted.some(v=>v.header)&&wanted.some(v=>v.block)&&wanted.some(v=>'terminalRole' in v));
    for(const item of wanted.filter(r=>r.block)){
      const known=archive.sets[side].filter(r=>Number(r.blockNumber)===item.block);
      assert(item.positions.every(i=>known.every(r=>Number(r.transactionIndex)!==i)));
    }
    run(adoption(points[0],[retained],[]),partial);
    await stopAfterLastPart(assemble(receiptCopy[1-side]),inbox);
    unlinkSync(receiptCopy[1-side]);
    assert(!receiptCopy.some(f=>existsSync(f)));
    assert.equal(plan(),'');
    const done=JSON.parse(run(assemble()));
    assert(done.complete&&done.reopened&&!done.writeEnabled&&!done.independentCustody);
    assert.equal(done.receipts,control.receipts);assert.equal(done.multiReceiptBlocks,extended?5:4);
    const split=archive.sets.map(records=>records.filter(r=>r.blockNumber));
    const positions=split.map(rows=>new Set(rows.map(row=>Number(row.blockNumber))));
    const splitAt=[...positions[0]].filter(h=>positions[1].has(h)).sort((a,b)=>a-b);
    assert.deepEqual(splitAt,extended?[5,6,7,8,13]:[5,6,7,8]);
    assert.equal(splitAt.length,done.multiReceiptBlocks);
    for(const row of split[0]){
      assert(!split[1].some(other=>row.blockNumber===other.blockNumber&&row.transactionIndex===other.transactionIndex));
    }
    for(const n of readdirSync(inbox).filter(isFragment))unlinkSync(join(inbox,n));
    // No more access to either holder or incoming receipt data. Use the
    // normal importer and reader. The receipt provider never sees the name.
    let earlier=[];
    const views=[],denied=[];
    for(const p of points){
      const first=at(local.path,side+'-'+p),second=at(local.path,(1-side)+'-'+p);
      run(adoption(p,earlier.length?[]:[retained],[first]),partial);
      unlinkSync(first);
      for(const name of names){
        run(view(p),{input:name+'\n',success:false});
        denied.push(p);
      }
      const ack=JSON.parse(run(adoption(p,[],[second])));unlinkSync(second);
      assert.equal(ack.verifiedSlots,24);assert.equal(ack.reopenedPackets,5);
      const now=[];
      for(const [i,name] of names.entries()){
        const cursor=join(local.path,'cursor-'+p+'-'+i);
        if(earlier.length)put(cursor,encode([earlier[i].account.position.cursor]));
        const r=JSON.parse(run(view(p,earlier.length?['--',cursor]:[]),{input:name+'\n'}));
        const expected=selected(control,p,name);
        assert.deepEqual(r.account.account,expected.account);
        assert.deepEqual(r.account.pool,expected.pool);
        assert.equal(r.account.walletTokens,expected.walletTokens);
        assert.equal(r.person.holderAtView,expected.account.owner);
        assert.equal(r.account.position.state,earlier.length?'ADVANCED':'FIRST_VIEW');
        assert.equal(r.choiceSent,false);assert.equal(r.audit.checkedSlots,24);
        now.push(r);
      }
      const mine=now[0].person.posts.filter(post=>post.token===now[0].person.token);
      assert.equal(mine.length,p>=13?2:1);
      assert.equal(mine.at(-1).Body,'A light in the valley. 灯');
      if(earlier.length){
        const writer=earlier[0].person.posts.find(x=>x.ID===mine.at(-1).ID).Writer;
        assert.equal(mine.at(-1).Writer,writer);
        assert.notEqual(writer,now[0].person.holderAtView);
      }
      if(p>=13){
        assert.equal(mine[0].Writer,now[0].person.holderAtView);
        assert.equal(mine[0].Body,'The lantern has changed hands. 引き継ぐ灯');
      }
      views.push(now);earlier=now;
    }
    return {views,counts:{first:side,receipts:done.receipts,splitAt,incompleteReads:denied.length,
      matchedReads:views.length*names.length,knownPositionsRequested:0,installedFromSavedPieces:true}};
  }finally{
    for(const h of holds)h.remove();
    local.remove();
  }
}
const a=await exercise(0),b=await exercise(1);
assert.deepEqual(a.views,b.views);
console.log(JSON.stringify({scope:'INVENTED_SPLIT_RECEIPTS_AND_PROOFS',end:base.end,points,
  oneOperator:true,partialSources:2,heldAfterDelivery:0,receiptServiceRequired:false,processInterruptions:2,
  privateReads:points.length*4,refusedReads:points.length*4,orderChangedResult:false,writeEnabled:false,
  publicReleaseReady:false,...flags,trials:[a.counts,b.counts]},null,2));
