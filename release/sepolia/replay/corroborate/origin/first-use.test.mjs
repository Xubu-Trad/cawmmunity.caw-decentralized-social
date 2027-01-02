// All control groups, outside readings and clocks below are fictional.
// Real, expired public chain bytes exercise both clients. No archive use.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,openSync,closeSync,
  writeFileSync,rmSync,chmodSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {chain} from './common-window.mjs';
import {readHeader} from '../../beacon/header.mjs';
import {routes} from './public-committee.mjs';
import {encode,stamp} from './collect.mjs';
import {inputWindow,arrival,inspectStart,executionParents,onTime} from './first-use.mjs';
import {publicBeacon,publicExecution,lookupRoots,publicProofs} from './first-sample.mjs';

const labels=['publicnode','lodestar'];
const json=name=>JSON.parse(readFileSync(new URL('direct-example/'+name+'.json',import.meta.url)));
const token=n=>n.repeat(64);
function sample(){
  const r=json('reference'),packets=labels.map(json),p=packets[0];
  const first={schema:'caw/sepolia/outside-recent/1',chain,observedAt:r.at,slot:11918048,
    root:r.header.data.root};
  const witness={schema:'caw/sepolia/outside-execution/1',chain,observedAt:p.began-31,
    hash:p.execution.hash,height:Number(p.execution.number)};
  return {first,witness,groups:null,bootstrap:r.bootstrap,packets};
}
function fiction(){
  const v=sample();
  v.groups={schema:'caw/sepolia/local-control/1',chain,earlier:[token('1')],
    fresh:[token('2')],excluded:[token('3')]};
  for(const p of v.packets){
    delete p.arrived;
    p.schema='caw/sepolia/window-linked/1';
  }
  return v;
}
const later=v=>Math.max(...v.packets.map(p=>p.end));
const window=v=>inputWindow(v.first,v.witness,v.groups,later(v));
const earlyChecks=v=>arrival(v.first,v.witness,window(v),v.packets,later(v),false);

test('two public chain samples can be linked without an older CAW receipt, never as independent sources',async()=>{
  const v=sample();
  const result=await inspectStart(v,'public-replay');
  assert.equal(result.scope,'PUBLIC_HISTORICAL_ONLY');
  assert(result.sharedPublicSources);
  assert(!result.olderReceiptUsed&&!result.initialTrustEstablished&&!result.releaseEnabled);
  assert(!result.timestampAuthenticated&&!result.independentCustody&&!result.signingEnabled);
  assert.equal(result.externalConfirmations,0);
  assert.equal(result.checkedAt,null);
  assert.equal(result.first.root,v.first.root);
  assert.equal(result.end.hash,v.witness.hash);
  assert.equal(result.end.height,12451322);
  assert.equal(result.historyRowsPerRoute,4);
  await assert.rejects(inspectStart(v,'check'));
  await assert.rejects(inspectStart(fiction(),'public-replay'));
});

test('execution proof derives the earlier root with neither the claimed slot nor voting keys',()=>{
  const v=sample(),p=v.packets[0],rows=executionParents(v.witness,p.execution,p.proof);
  assert.deepEqual(rows[1],{slot:v.first.slot,root:v.first.root});
  assert.deepEqual(rows.map(r=>r.root),lookupRoots(p));
  assert.equal(rows.length,4);
});

test('Geth refuses a different prior hash, height or state and a missing, repeated or altered history row',()=>{
  for(const alter of [
    (b,p)=>b.hash=p.execution.parentHash,(b)=>b.height++,
    (b,p)=>p.execution.stateRoot=p.execution.receiptsRoot,
    (b,p)=>p.proof.storageProof.pop(),
    (b,p)=>p.proof.storageProof[0]=p.proof.storageProof[1],
    (b,p)=>p.proof.storageProof[3].value='0x1'
  ]){
    const v=sample(),p=v.packets[0];
    alter(v.witness,p);
    assert.throws(()=>executionParents(v.witness,p.execution,p.proof),e=>e.status===1&&
      String(e.stderr).includes('INCOMPLETE. Check execution parent'));
  }
});

test('a conflict with a different valid beacon observation stops before accepting a supplied committee',async()=>{
  const v=sample();
  v.first.root=lookupRoots(v.packets[0])[0];
  v.bootstrap=null;
  await assert.rejects(inspectStart(v,'public-replay'),/execution and beacon observations differ/);
});

test('a matching lookup position cannot be used with another occupied header or a missing bootstrap',async()=>{
  for(const b of [sample().packets[0].tip,null]){
    const v=sample();v.bootstrap=b;
    await assert.rejects(inspectStart(v,'public-replay'));
  }
});

test('one inconsistent or missing proof stops comparison despite a full answer on the other route',async()=>{
  const v=sample();v.packets[1].proof.storageProof.pop();
  await assert.rejects(inspectStart(v,'public-replay'));
  v.packets.pop();
  await assert.rejects(inspectStart(v,'public-replay'));
});

test('correct execution bytes still require the independently checked signed update and immediate parent',async()=>{
  const v=sample(),p=v.packets[1];
  const agg=p.update.data.sync_aggregate;
  agg.sync_committee_signature='0x'+'00'.repeat(96);
  await assert.rejects(inspectStart(v,'public-replay'));
  const other=sample();
  other.packets[1].preceding=other.packets[0].tip;
  await assert.rejects(inspectStart(other,'public-replay'));
});

test('a coherent old archive expires at the first boundary even with a later execution block',()=>{
  const v=fiction(),{first,witness,groups}=v;
  const expires=stamp(first.slot)+1785;
  assert.equal(inputWindow(first,witness,groups,expires-1).until,expires);
  for(const n of [expires,expires+1,witness.observedAt-1])
    assert.throws(()=>inputWindow(first,witness,groups,n));
  onTime(expires-2,expires-1,expires,1000000000n);
  for(const args of [[expires-2,expires,2000000000n],[expires-2,expires-3,0n],
    [expires-2,expires-2,4000000000n],[expires-100,expires-10,90000000000n]])
    assert.throws(()=>onTime(args[0],args[1],expires,args[2]));
});

test('a clock correction in either direction stops a real-time check even before expiry',()=>{
  const start=1700000000,until=start+180;
  for(const finish of [start+6,start+10])
    assert.throws(()=>onTime(start,finish,until,8000000000n),/wall clock changed/);
  onTime(start,start+8,until,8000000000n);
  assert.throws(()=>onTime(start,start+90,until,90000000000n),/deadline/);
});

test('wrong chain, extra private fields, malformed pins or identical observations cannot qualify',()=>{
  for(const alter of [v=>v.first.chain=1,v=>v.witness.chain=1,v=>v.first.user='fixture',
    v=>v.witness.identity='fixture',v=>v.witness.hash=v.first.root,v=>v.first.root='0x'+token('0'),
    v=>v.witness.height='12451322',v=>v.first.observedAt=stamp(v.first.slot),
    v=>v.first.slot++,v=>v.witness.observedAt=v.first.observedAt+30]){
    const v=fiction();alter(v);
    assert.throws(()=>window(v));
  }
});

test('known common control, omissions, or repeating the same source label stop the private path',()=>{
  for(const alter of [g=>g.fresh=g.earlier,g=>g.earlier=g.excluded,g=>g.excluded=g.fresh,
    g=>g.fresh=[],g=>g.earlier.push(g.earlier[0]),g=>g.excluded=['fixture']]){
    const v=fiction();alter(v.groups);assert.throws(()=>window(v));
  }
});

test('the witness has to predate both proof downloads including clock uncertainty',()=>{
  earlyChecks(fiction());
  for(const change of [v=>v.witness.observedAt++,v=>v.packets[1].began--,
    v=>v.packets[0].end+=95,v=>v.packets[0].seen=v.packets[0].began-1,
    v=>v.packets[1].execution.hash=v.first.root,v=>v.packets.reverse(),
    v=>v.packets[1].schema='caw/sepolia/window-linked-hold/1']){
    const v=fiction();change(v);assert.throws(()=>earlyChecks(v));
  }
});

test('public inputs have no note argument and request only finalized data from fixed services',async()=>{
  const v=sample(),p=v.packets[0],seen=[];
  const source=await publicBeacon(async(url,options)=>{
    assert(url.endsWith('/eth/v1/beacon/states/head/finality_checkpoints')&&options.pin);
    return {data:{finalized:{epoch:String(v.first.slot/32),root:v.first.root}}};
  },()=>v.first.observedAt);
  assert.equal(source.scope,'PUBLIC_BEACON_ONLY');
  const block=await publicExecution(async(url,{body})=>{
    const {method,params,id}=body;seen.push([method,params]);
    assert.equal(url,'https://sepolia.drpc.org');
    const result=method==='eth_chainId'?'0xaa36a7':method==='eth_syncing'?false:
      {...p.execution,transactions:['fixture']};
    return {result,jsonrpc:'2.0',id};
  },()=>p.end);
  const expected=[['eth_chainId',[]],['eth_syncing',[]],['eth_getBlockByNumber',['finalized',false]]];
  assert.deepEqual(seen,[...expected,...expected]);
  assert.deepEqual(block.block,p.execution);
  await assert.rejects(publicExecution(async()=>({id:1,jsonrpc:'2.0',result:'0x1'}),()=>p.end));
  await assert.rejects(publicBeacon(async()=>({execution_optimistic:true,data:source.state.data}),()=>v.first.observedAt));
});

test('lookups cover four public positions, ignoring ordering and refusing stale, duplicate or invalid values',()=>{
  const p=sample().packets[0],prior=lookupRoots(p);
  p.proof.storageProof.reverse();assert.deepEqual(lookupRoots(p),prior);
  for(const change of [a=>a[0].value='0x1',a=>a[1]=a[3],a=>a[1].value='../private',a=>a.pop()]){
    const n=sample().packets[0];change(n.proof.storageProof);assert.throws(()=>lookupRoots(n));
  }
});

test('offline command discloses no readings, accepts only six distinct protected files, never writes',()=>{
  const base=mkdtempSync(join(tmpdir(),'first-use-')),cwd=join(base,'empty');
  const url=new URL('./first-use.mjs',import.meta.url);
  mkdirSync(cwd,{mode:0o700});
  const v=fiction();
  const files=[v.first,v.witness,v.groups,v.bootstrap,...v.packets].map((item,i)=>{
    const path=join(base,'fiction-'+i);
    writeFileSync(path,encode(item),{mode:0o600});
    return path;
  });
  const bad='INCOMPLETE. No starting point accepted.\n';
  const ok='Records agree. Independent origin and custody remain unconfirmed.\n';
  function attempt({paths=files,extra=false,positive=false,edit=-1,expired=false}={}){
    const fds=paths.map((path,i)=>openSync(path,i===edit?'r+':'r'));
    try{
      // Only this child inside the fictional test has a simulated wall clock.
      // The distributed CLI accepts no clock, slot, identity or path arguments.
      const when=expired?stamp(v.first.slot)+1785:later(v)+1;
      // Advance the fictional calendar using elapsed time. A host wall-clock
      // correction must not move a historical positive-control fixture.
      const script='const tick=process.hrtime.bigint,t=tick();Date.now=()=>'+when*1000+'+Number((tick()-t)/1000000n);'+
        'process.argv=[process.execPath,'+JSON.stringify(fileURLToPath(url))+(extra?', "dummy"':'')+'];'+
        'await import('+JSON.stringify(url.href)+');';
      const r=spawnSync(process.execPath,['--input-type=module','-e',script],
        {encoding:'utf8',cwd,timeout:150000,stdio:[fds[0],'pipe','pipe',...fds.slice(1)]});
      assert.equal(r.status,positive?0:2);
      assert.equal(r.stdout,positive?ok:'');
      assert.equal(r.stderr,positive?'':bad);
      assert.deepEqual(readdirSync(cwd),[]);
    }finally{fds.forEach(fd=>closeSync(fd))}
  }
  try{
    const before=files.map(f=>readFileSync(f));
    attempt({positive:true});
    attempt({expired:true});
    attempt({extra:true});
    attempt({edit:1});
    attempt({paths:[...files.slice(0,-1),files[4]]});
    chmodSync(files[0],0o644);attempt();chmodSync(files[0],0o600);
    linkSync(files[2],join(base,'second'));attempt();unlinkSync(join(base,'second'));
    chmodSync(cwd,0o755);attempt();chmodSync(cwd,0o700);
    assert.deepEqual(files.map(f=>readFileSync(f)),before);
    writeFileSync(files[1],encode({...v.witness,note:'fictional-only'}));attempt();
  }finally{rmSync(base,{recursive:true,force:true})}
});

// Never pass a privately chosen root to the network helper. All inputs here
// come from the same old public sample. Neighbour headers stand in only
// for the three discarded responses on each route.
test('both public clients request four roots from their own records without any selection signal',async()=>{
  const v=sample(),rows=json('headers');
  const expected=lookupRoots(v.packets[0]);
  async function run(changed){
    let tick=Math.max(...v.packets.map(p=>p.arrived)),holds=0;
    const requests=[[],[]],proofs=[0,0];
    const get=async(url,options)=>{
      const i=labels.findIndex(k=>routes[k].some(base=>url===base||url.startsWith(base+'/')));
      assert(i>=0);
      const p=v.packets[i],label=labels[i];
      if(url===routes[label][1]){
        assert(['eth_getBlockByHash','eth_getProof'].includes(options.body.method));
        const proof=options.body.method==='eth_getProof';
        if(proof)proofs[i]++;
        return {id:1,jsonrpc:'2.0',result:proof?p.proof:p.execution};
      }
      if(url.endsWith('finality_update'))return p.update;
      if(url.includes('updates?start_period='))return p.steps;
      if(url.includes('/headers/'))return p.preceding;
      assert(url.includes('/light_client/bootstrap/'));
      const root=url.split('/').at(-1);
      const row=rows[label].find(h=>h.data.root===root);
      if(!row)return p.tip;
      requests[i].push(root);
      if(root===expected[1])return changed&&i===1?{...v.bootstrap,different:true}:v.bootstrap;
      return {data:{header:{beacon:row.data.header.message}}};
    };
    const data=await publicProofs(get,()=>tick,async()=>{if(++holds===2)tick+=17});
    assert.deepEqual(proofs,[1,1]);
    assert.deepEqual(requests,[expected,expected]);
    assert.deepEqual(data.notice.queried,requests);
    assert.equal(data.notice.hashes[0][1],data.notice.hashes[1][1]);
    assert.deepEqual(data.bootstrap,v.bootstrap);
  }
  await run(false);
  await assert.rejects(run(true));
});

test('a period crossing cannot be silently treated as a fresh start',()=>{
  const v=fiction(),slot=8192*(Math.floor(v.first.slot/8192)+1)-32;
  v.first.slot=slot;
  v.first.observedAt=stamp(slot)+800;
  v.witness.observedAt=stamp(slot+64)+800;
  assert.throws(()=>inputWindow(v.first,v.witness,v.groups,v.witness.observedAt+32),
    /observation age or period/);
});

test('a skipped epoch boundary in an authentic later history still has no occupied start there',()=>{
  const read=name=>JSON.parse(readFileSync(new URL('rejoin/'+name+'-diagnostic.json',import.meta.url)));
  const pairs=JSON.parse(readFileSync(new URL('rejoin/after-cutoff.json',import.meta.url))).rows;
  for(const label of labels){
    const {packet:p,proof}=read(label);
    const header=readHeader(pairs.find(r=>r.label===label).parent);
    const b={height:Number(p.execution.number),hash:p.execution.hash};
    const rows=executionParents(b,p.execution,proof);
    assert.equal(header.root,rows[0].root);
    assert.equal(header.slot,11918431);
    assert.equal(rows[0].slot,11918432);
    assert.equal(rows[0].root,'0x05ffca0f6075f086ce38a2f025599d70ab2f7c3dfa6f675afdb489a10a16dbda');
    assert.equal(Number(p.update.data.finalized_header.beacon.slot),11918464);
  }
});
