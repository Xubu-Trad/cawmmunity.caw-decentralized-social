// All inputs here are public fixtures. Fake control groups only test refusal logic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clock,hash,encode,stamp} from './collect.mjs';
import {tree} from '../../beacon/header.mjs';
import {data,hash as keccak,rlp,tableWitness} from '../../block-range/state/trie.mjs';
import {example,downloads,lateParents,publicParentHistory,run as publicRun} from './common-example.mjs';
import {slots,keys,age,chain,historyAddress,checkPublicHead} from './common-window.mjs';
import {gatherWindow} from './common-download.mjs';
import {controls,commitLocal,reopenLocal,stableDownloads} from './common-private.mjs';
import {chronology,outsideCheck,reopenWindow,verifyReturn,parentLink} from './common-reader.mjs';

const initial=example(),{one,two}=downloads(),{policy,older,reference,mark}=initial;
const fresh={slot:policy.recent.slot,root:policy.recent.root};
const slot=+one.update.data.finalized_header.beacon.slot;
const tip={finalizedSlot:slot,executionHash:one.execution.hash,stateRoot:one.execution.stateRoot};
const tag=c=>c.repeat(64);
const groups={schema:'caw/sepolia/local-control/1',chain,earlier:[tag('1')],fresh:[tag('2')],excluded:[tag('3'),tag('4')]};
const other='0x'+tag('5');
function mutated(x,change){const copy=structuredClone(x);change(copy);return copy}
const fake=()=>{
  const {mode,one,two,...row}=reference;
  row.schema='caw/sepolia/window-local/1';
  const p={...policy,method:'outside',referencePin:hash(encode(row))};
  return [p,older,row,groups].map(encode);
};

test('old root, selection and distinct later attestations on a common public head',()=>{
  assert.deepEqual(outsideCheck(reference,policy,older,mark,clock()),fresh);
  const a=chronology(one,'publicnode',fresh,mark,policy.error,clock());
  assert.deepEqual(chronology(two,'lodestar',fresh,mark,policy.error,clock()),a);
  assert.equal(a.expires,stamp(slot)+1800-policy.error);
  assert.notEqual(one.update.data.signature_slot,two.update.data.signature_slot);
  assert.equal(a.slot,slot);
  assert.equal(slot,11912480);
  assert.equal(fresh.slot,11912416);
});
test('clock uncertainty is charged to both ends, including equality and cutoff',()=>{
  const s=stamp(slot);
  assert.ok(age(slot,s+15,s+16,15));
  for(const a of [[s+14,s+15,15],[s+1700,s+1785,15],[s+90,s+89,15],[s+99,s+190,10],[s+50,s+60,0],[s+61,s+61,61]])
    assert.equal(age(slot,...a),false);
  const verify=(o=one,t=mark,r=fresh)=>chronology(o,'publicnode',r,t,15,clock());
  for(const f of [x=>x.began=x.end+1,x=>x.end=stamp(slot)+1785,x=>x.seen--,x=>x.label='lodestar',
    x=>x.chain=1,x=>x.steps.pop(),x=>x.update.data.extra=1,x=>x.update.version='electra'])
    assert.throws(()=>verify(mutated(one,f)));
  assert.throws(()=>verify(one,one.began-30));
  assert.throws(()=>verify(one,mark,{...fresh,slot:slot-160}));
  assert.throws(()=>verify(one,stamp(Number(one.update.data.attested_header.beacon.slot))-15));
});
test('reference must be held first and match a canonical, finalized header and branch',()=>{
  const check=(p=policy,h=older,t=mark)=>outsideCheck(reference,p,h,t,clock());
  for(const f of [x=>x.heldAt=reference.began-30,x=>x.heldAt=stamp(policy.prior.slot)+3585,x=>x.error=0,x=>x.recent.root=other,
    x=>x.prior.digest=tag('4'),x=>x.method='outside',x=>x.referencePin=tag('1')])
    assert.throws(()=>check(mutated(policy,f)));
  assert.throws(()=>check(policy,older,reference.at-1));
  assert.throws(()=>check(policy,older,stamp(fresh.slot)+1800-policy.error));
  for(const f of [x=>x.header.finalized=false,x=>x.header.data.canonical=false,
    x=>x.header.execution_optimistic=true,x=>x.header.data.root=other,
    x=>x.bootstrap.data.current_sync_committee_branch[0]=other,x=>x.two.data.finalized.root=other]){
    const row=mutated(reference,f),p={...policy,referencePin:hash(encode(row))};
    assert.throws(()=>outsideCheck(row,p,older,mark,clock()));
  }
});
test('all four candidate slots cause the same request by construction',async()=>{
  assert.equal(gatherWindow.length,1);
  assert.deepEqual(slots(slot),[11912448,11912416,11912384,11912352]);
  assert.equal(new Set(keys(slot)).size,8);
  assert.throws(()=>keys(slot-1));
  for(const p of [one,two]){
    const calls=[],ticks=[p.began,p.seen,p.end];
    const poll=async(url,{body}={})=>{
      calls.push({url,body});
      if(body)return {jsonrpc:'2.0',id:1,result:body.method==='eth_getProof'?p.proof:p.execution};
      return url.endsWith('finality_update')?p.update:url.includes('updates?')?p.steps:p.tip;
    };
    assert.deepEqual(await gatherWindow(p.label,poll,()=>ticks.shift()),p);
    assert.equal(calls.length,5);
    assert.ok(!JSON.stringify(calls).includes(fresh.root));
    assert.deepEqual(calls.filter(v=>v.body).map(v=>v.body),[
      {id:1,jsonrpc:'2.0',method:'eth_getBlockByHash',params:[tip.executionHash,false]},
      {id:1,jsonrpc:'2.0',method:'eth_getProof',params:[historyAddress,keys(slot),{blockHash:tip.executionHash,requireCanonical:true}]}
    ]);
  }
});
test('both routes refuse the stale unselected ring position despite a matching selected entry',async()=>{
  for(const p of [one,two]){
    const rows=new Map(p.proof.storageProof.map(v=>[BigInt(v.key),BigInt(v.value)]));
    const want=keys(slot).map(k=>rows.get(BigInt(k)));
    assert.equal(want[0],1798584696n);
    assert.notEqual(want[0],BigInt(stamp(slot-32+1)));
    assert.equal(want[2],BigInt(stamp(fresh.slot+1)));
    assert.equal(want[3],BigInt(fresh.root));
    await assert.rejects(reopenWindow(tip,p.proof,fresh),{code:'HISTORY_GAP'});
  }
  await assert.rejects(reopenWindow({...tip,stateRoot:other},one.proof,fresh),e=>e.code!=='HISTORY_GAP');
  for(const f of [v=>v.storageProof.pop(),v=>v.storageProof[0]=v.storageProof[1],v=>v.codeHash=other,
    v=>v.accountProof.pop(),v=>v.storageProof[6].value='0x1',v=>v.storageProof[7].proof.pop()])
    await assert.rejects(reopenWindow(tip,mutated(one.proof,f),fresh),e=>e.code!=='HISTORY_GAP');
});
test('group labels, file pins and independent receipt cannot be substituted',()=>{
  assert.ok(controls(groups));
  for(const f of [v=>v.fresh=[],v=>v.excluded.push(tag('2')),v=>v.earlier.push(tag('1')),
    v=>v.excluded=[],v=>v.fresh=['example-user'],v=>v.name='example-user',v=>v.chain=1])
    assert.throws(()=>controls(mutated(groups,f)));
  const files=fake(),salt=tag('f');
  const raw=encode(commitLocal(files,mark,salt).receipt);
  assert.deepEqual(reopenLocal(files,raw,hash(raw)).ref,fresh);
  const again=encode(commitLocal(files,mark,tag('e')).receipt);
  assert.notEqual(hash(raw),hash(again));
  assert.throws(()=>reopenLocal(files,again,hash(raw)));
  for(let i=0;i<4;i++){
    const changed=files.map((x,j)=>i===j?Buffer.concat([x,Buffer.from(' ')]):x);
    assert.throws(()=>reopenLocal(changed,raw,hash(raw)));
  }
  assert.throws(()=>commitLocal([policy,older,reference,groups].map(encode),mark,salt));
});
test('missing, repeated or reordered routes cannot become a return',async()=>{
  const base={...initial,mode:'historical',one,two};
  for(const bad of [{one:two},{two:one},{mode:'fresh'},{two:null},{two:{...two,end:mark}},{mark:two.began}])
    await assert.rejects(verifyReturn({...base,...bad}));
});
test('no user paths in public downloader or command line selectors on the private path',()=>{
  const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
  assert.doesNotMatch(read('common-download.mjs'),/process\.env|process\.argv\[3\]|readline|process\.stdin/);
  assert.doesNotMatch(read('common-reader.mjs'),/--held-(?:root|span)/);
  assert.doesNotMatch(read('common-private.mjs'),/\.error\(e\b|process\.env|https?:|--held-/);
});

test('the public gap case requires both complete readers and is never a pass for the checkpoint',async()=>{
  await assert.rejects(verifyReturn({...initial,mode:'historical',one,two}),{code:'BOTH_GAPS'});
});

test('optional public hold keeps original receipt, rejects future, mixed or short waits and never admits private use',async()=>{
  for(const p of [one,two]){
    const arrived=stamp(Number(p.update.data.signature_slot))+2;
    const poll=async(url,{body}={})=>body?{jsonrpc:'2.0',id:1,result:body.method==='eth_getProof'?p.proof:p.execution}:
      url.endsWith('finality_update')?p.update:url.includes('updates?')?p.steps:p.tip;
    const at=(...t)=>()=>t.shift();
    const sample=(start,wait)=>gatherWindow(p.label,poll,at(start,start,start+wait,start+wait+1),async()=>{});
    const held=await sample(arrived,16);
    const check=(q,mode)=>chronology(q,p.label,fresh,mark,15,clock(),mode);
    assert.equal(check(held,'public-example').slot,slot);
    assert.throws(()=>check(held,'outside'));
    for(const f of [x=>x.arrived++,x=>x.arrived=x.began-1,x=>x.seen=x.arrived+31,x=>x.schema=p.schema]){
      assert.throws(()=>check(mutated(held,f),'public-example'));
    }
    await assert.rejects(sample(arrived-3,16),/future/);
    for(const wait of [15,31])await assert.rejects(sample(arrived,wait),/hold/);
    await assert.rejects(gatherWindow(p.label,poll,at(arrived,arrived)),/clock bound/);
    const pair=p===one?{one:held,two}:{one,two:held};
    await assert.rejects(verifyReturn({...initial,mode:'historical',...pair}),/records disagree/);
  }
});

test('the second preselected epoch matches but both complete paths reject another stale neighbor',async()=>{
  const base=example(true),pair=downloads(true);
  const {one:a,two:b}=pair;
  const ref={slot:base.policy.recent.slot,root:base.policy.recent.root};
  assert.equal(ref.slot,11912544);
  for(const p of [a,b]){
    const info=chronology(p,p.label,ref,base.mark,15,clock(),'public-example');
    assert.equal(info.slot,11912640);
    assert.throws(()=>chronology(p,p.label,ref,base.mark,15,clock(),'outside'));
    const rows=new Map(p.proof.storageProof.map(v=>[BigInt(v.key),BigInt(v.value)]));
    const check=keys(info.slot).map(k=>rows.get(BigInt(k)));
    assert.equal(check[2],1798586232n);
    assert.notEqual(check[2],BigInt(stamp(info.slot-64+1)));
    assert.equal(check[4],BigInt(stamp(ref.slot+1)));
    assert.equal(check[5],BigInt(ref.root));
    const t={finalizedSlot:info.slot,executionHash:p.execution.hash,stateRoot:p.execution.stateRoot};
    await assert.rejects(reopenWindow(t,p.proof,ref),{code:'HISTORY_GAP'});
  }
  const use={...base,one:a,two:b};
  await assert.rejects(verifyReturn({...use,mode:'historical'}),{code:'BOTH_GAPS'});
  await assert.rejects(verifyReturn({...use,mode:'historical',one:mutated(a,v=>v.update.data.finality_branch[0]=other)}),
    e=>e.code!=='BOTH_GAPS');
});

test('supplementary historical parents seal four timestamps without changing either original refusal',async()=>{
  const base=example('fixed'),{one,two}=downloads('fixed');
  const {policy}=base,slot=Number(one.update.data.finalized_header.beacon.slot);
  const tip={finalizedSlot:slot,executionHash:one.execution.hash,stateRoot:one.execution.stateRoot};
  const ref={slot:policy.recent.slot,root:policy.recent.root};
  const rows=await reopenWindow(tip,one.proof,ref);
  assert.deepEqual(rows.map(v=>v.slot),slots(slot));
  for(const x of rows)assert.deepEqual(await reopenWindow(tip,two.proof,x),rows);
  await assert.rejects(reopenWindow(tip,one.proof,{...ref,root:other}));
  for(const p of [one,two]){
    const wrong=mutated(p.proof,x=>x.storageProof[2].value='0x123');
    await assert.rejects(reopenWindow(tip,wrong,ref));
    await assert.rejects(reopenWindow(tip,p.proof,{slot:slot-160,root:ref.root}));
  }
  const use={...base,mode:'historical',one,two,lateParents:lateParents()};
  await assert.rejects(verifyReturn({...use,lateParents:undefined}),/wrong finalized execution/);
  await assert.rejects(verifyReturn({...use,mode:'current'}),/historical only/);
  const verified=await verifyReturn(use);
  assert.deepEqual(verified.anchors,rows);
  assert.equal(verified.end.slot,slot);
  assert.equal(verified.previous.previousSlot,11912734);
  assert.equal(verified.previous.previousRoot,one.update.data.finalized_header.beacon.parent_root);
  assert.equal(verified.changes.length,2);
  assert.equal(verified.checkedAt,null);
  assert.equal(verified.scope,'HISTORICAL_ONLY');
  for(const name of ['independentCustody','initialTrustEstablished','sourceIndependenceEstablished',
    'timestampAuthenticated','completeBlockHistory','signingEnabled','publicTransactions','releaseEnabled'])
    assert.equal(verified[name],false);
  await assert.rejects(verifyReturn({...use,two:downloads().two}));
});
test('missing committee data, substituted finality branches and wrong execution fail before an accepted return',async()=>{
  const use={...example('fixed'),...downloads('fixed'),mode:'historical',lateParents:lateParents()};
  for(const f of [
    p=>p.steps[0].data.next_sync_committee.pubkeys.reverse(),
    p=>p.steps[1].data.next_sync_committee_branch[0]=other,
    p=>p.update.data.finality_branch[0]=other,
    p=>p.update.data.sync_aggregate.sync_committee_signature='0x'+'0'.repeat(192),
    p=>p.execution.stateRoot=other,p=>p.tip.data.header.beacon.state_root=other
  ]){
    await assert.rejects(verifyReturn({...use,one:mutated(use.one,f)}),e=>e.code!=='BOTH_GAPS');
  }
});
test('immediate beacon parent is a commitment, never a wall-clock tolerance',async()=>{
  const sample=lateParents(),{one,two}=downloads('fixed');
  const tip=one.update.data.finalized_header.beacon;
  const t={executionTime:Number(one.execution.timestamp),parentBeaconBlockRoot:one.execution.parentBeaconBlockRoot};
  const p=parentLink(sample.one,tip,t);
  assert.equal(p.previousSlot,+tip.slot-2);
  assert.deepEqual(parentLink(sample.two,tip,t),p);
  for(const bad of [
    ()=>parentLink(sample.one,{...tip,parent_root:other},t),
    ()=>parentLink(sample.one,{...tip,slot:String(+tip.slot+1)},t),
    ()=>parentLink(sample.one,tip,{...t,executionTime:t.executionTime+12}),
    ()=>parentLink(sample.one,tip,{...t,parentBeaconBlockRoot:other}),
    ()=>parentLink(mutated(sample.one,x=>x.data.header.message.slot=String(+tip.slot-1)),tip,t),
    ()=>parentLink({...sample.one,execution_optimistic:true},tip,t)
  ])assert.throws(bad);
  for(const bad of [{...sample,two:null},{...sample,scope:'current'}, {...sample,extra:true}])
    await assert.rejects(verifyReturn({...example('fixed'),one,two,mode:'historical',lateParents:bad}));
  await assert.rejects(verifyReturn({...example('fixed'),one,two,mode:'historical',
    policy:{...example('fixed').policy,method:'outside'},lateParents:sample}),/historical only/);
});

async function syntheticDownload(){
  const {one,two}=downloads('fixed'),before=lateParents(),{policy,mark}=example('fixed');
  const pair=[one,two];
  const ref={slot:policy.recent.slot,root:policy.recent.root};
  const output=[];
  for(const [i,p] of pair.entries()){
    const asked=[],at=[p.began,p.arrived,p.seen,p.end];
    const poll=async(url,{body}={})=>{
      if(body){
        if(body.method==='eth_getProof')assert.deepEqual(body.params[1],keys(+p.update.data.finalized_header.beacon.slot));
        return {jsonrpc:'2.0',id:1,result:body.method==='eth_getProof'?p.proof:p.execution};
      }
      const path=new URL(url).pathname;
      if(path.startsWith('/eth/v1/beacon/headers/')){
        asked.push(path);
        return i===0?before.one:before.two;
      }
      return url.endsWith('finality_update')?p.update:url.includes('updates?')?p.steps:p.tip;
    };
    const sample=await gatherWindow(p.label,poll,()=>at.shift(),async()=>{},true);
    assert.deepEqual(asked,['/eth/v1/beacon/headers/'+p.update.data.finalized_header.beacon.parent_root]);
    assert.equal(at.length,0);
    const check=(v,method='public-example')=>chronology(v,p.label,ref,mark,15,clock(),method);
    assert.equal(check(sample).slot,11912736);
    assert.throws(()=>check(sample,'outside'));
    const plain=structuredClone(sample);
    plain.schema='caw/sepolia/window-linked/1';
    plain.began=plain.seen;
    delete plain.arrived;
    assert.equal(check(plain,'outside').slot,11912736);
    for(const f of [a=>delete a.preceding,a=>a.preceding=null,a=>a.preceding.data.canonical=false,
      a=>a.preceding.data.header.message.body_root=other,a=>a.preceding.data.root=other,
      a=>a.schema=p.schema,a=>a.selector='forbidden'])assert.throws(()=>check(mutated(sample,f)));
    output.push(sample);
  }
  const use={...example('fixed'),mode:'historical',one:output[0],two:output[1]};
  return {use,before,two};
}
test('new public download always includes both immediate parents, with no private selector or late override',async()=>{
  const {use,before,two}=await syntheticDownload();
  await assert.rejects(verifyReturn({...use,lateParents:before}),/cannot replace/);
  await assert.rejects(verifyReturn({...use,two}),/records disagree/);
  const historical=await verifyReturn(use);
  assert.equal(historical.scope,'HISTORICAL_ONLY');
  assert.equal(historical.previous.previousSlot,11912734);
  assert.equal(historical.initialTrustEstablished,false);
});

test('a changed local download cannot produce a result after an interrupted read',async()=>{
  const files=[encode({one:1}),encode({two:2})];
  const checked=async(a,b)=>{assert.equal(a.one,1);assert.equal(b.two,2);return true};
  assert.equal(await stableDownloads(i=>Buffer.from(files[i]),checked),true);
  for(const change of [0,1]){
    const pair=files.map(x=>Buffer.from(x));
    const read=i=>Buffer.from(pair[i]);
    await assert.rejects(stableDownloads(read,async(a,b)=>{
      await checked(a,b);
      pair[change]=encode({other:123});
      return true;
    }),/download changed/);
    await assert.rejects(stableDownloads(read,async()=>{throw Error('interrupted')}),/interrupted/);
  }
});

test('captured parents and a matching selected root cannot rescue an older fourth entry',async()=>{
  const base=example('linked'),pair=downloads('linked');
  const {policy,reference,older,mark}=base,{recent}=policy;
  const ref={slot:recent.slot,root:recent.root};
  const read=file=>readFileSync(new URL('./common-window/linked/'+file+'.json',import.meta.url));
  const record=JSON.parse(read('verification'));
  assert.equal(hash(read('selection')),record.selectionSha256);
  assert.equal(hash(read('reference')),record.digestByFile['reference.json']);
  assert.deepEqual(pair.digests,['publicnode','lodestar'].map(f=>record.digestByFile[f+'.json']));
  assert.equal(record.markedAt,mark);
  assert.equal(record.outcome,'REFUSED');
  assert.equal(record.initialTrustEstablished,false);
  assert.equal(record.referenceSlot,11912800);
  assert.equal(ref.slot,record.referenceSlot);
  assert.throws(()=>outsideCheck(reference,{...policy,recent:{...ref,digest:policy.referencePin}},older,mark,clock()));
  assert.equal(pair.one.update.data.sync_aggregate.sync_committee_signature,pair.two.update.data.sync_aggregate.sync_committee_signature);
  for(const p of [pair.one,pair.two]){
    const info=chronology(p,p.label,ref,mark,15,clock(),'public-example');
    assert.equal(info.slot,11912864);
    assert.equal(info.slot,record.finalizedSlot);
    assert.equal(info.expires,record.expiresExclusive);
    assert.equal(+p.preceding.data.header.message.slot,record.parentSlot);
    assert.equal(+p.execution.number,record.executionBlock);
    assert.equal(+p.update.data.signature_slot,record.signatureSlot);
    assert.throws(()=>chronology(p,p.label,ref,mark,15,clock(),'outside'));
    const rows=new Map(p.proof.storageProof.map(v=>[BigInt(v.key),BigInt(v.value)]));
    const check=keys(info.slot).map(k=>rows.get(BigInt(k)));
    assert.equal(check[2],BigInt(stamp(ref.slot+1)));
    assert.equal(check[3],BigInt(ref.root));
    assert.equal(info.slot-128,record.missing.slot);
    // missing.slot labels the parent-root query. The required timestamp
    // is for the following slot, not proof that the query slot was empty.
    assert.equal(record.missing.slot,11912736);
    assert.equal(+downloads('fixed').one.update.data.finalized_header.beacon.slot,record.missing.slot);
    assert.equal(record.missing.requiredTimestamp,stamp(11912737));
    assert.equal(record.missing.olderSlot,11904545);
    assert.equal(check[6],BigInt(stamp(record.missing.olderSlot+1)));
    assert.equal(Number(check[6]),record.missing.storedTimestamp);
    assert.equal(stamp(info.slot-128+1),record.missing.requiredTimestamp);
    assert.notEqual(check[6],BigInt(record.missing.requiredTimestamp));
  }
  await assert.rejects(verifyReturn({...base,...pair,mode:'historical'}),{code:record.reason});
});

test('separate public epoch, same-epoch root and optimism refusals without a replacement source',()=>{
  const data=reference.two,run=x=>checkPublicHead(x,fresh);
  run(data);
  run({...data,execution_optimistic:false});
  for(const flag of [true,'false',null,0])assert.throws(()=>run({...data,execution_optimistic:flag}),/execution status/);
  for(const delta of [-1,1])assert.throws(()=>run(mutated(data,x=>{
    x.data.finalized.epoch=String(fresh.slot/32+delta);
  })),/epochs differ/);
  assert.throws(()=>run(mutated(data,x=>x.data.finalized.root=other)),/same public epoch/);
  for(const f of [x=>delete x.data.finalized,x=>x.data.finalized.root='0x'+tag('0'),
    x=>x.data.finalized.epoch=+x.data.finalized.epoch,x=>x.data.finalized.epoch='0'+x.data.finalized.epoch])
    assert.throws(()=>run(mutated(data,f)),/malformed public reference/);
});

// A real account/storage proof with invented non-zero entries, for
// reopenWindow only. Its execution root has no finality or custody claim.
test('an unselected skipped slot can retain an earlier parent at the right timestamp',async()=>{
  const candidates=slots(slot),[skipped,chosen]=candidates;
  const header=s=>({slot:String(s),proposer_index:'1',parent_root:other,state_root:other,body_root:other});
  const rootAt=s=>tree(header(s));
  const roots=candidates.map(s=>rootAt(s===skipped?s-1:s));
  const ref={slot:chosen,root:rootAt(chosen)};
  const synthetic=stale=>{
    const storageKeys=keys(slot).map(k=>data(k,32));
    const entries=candidates.flatMap((s,i)=>[BigInt(stamp(s+1)-(stale&&i===0?8191*12:0)),BigInt(roots[i])]);
    const cells=storageKeys.map((k,i)=>[keccak(k),'0x'+entries[i].toString(16)])
      .sort(([a],[b])=>a<b?-1:1);
    const table=tableWitness(cells),code=one.proof.codeHash;
    const account=rlp([Buffer.from([1]),Buffer.alloc(0),data(table.root,32),data(code,32)]);
    const key=data(keccak(data(historyAddress,20)),32);
    const leaf=rlp([Buffer.concat([Buffer.from([0x20]),key]),account]);
    const proof={address:historyAddress,balance:'0x0',nonce:'0x1',storageHash:table.root,
      codeHash:code,accountProof:['0x'+leaf.toString('hex')],storageProof:storageKeys.map(k=>table.proof(k))};
    return [{finalizedSlot:slot,executionHash:other,stateRoot:keccak(leaf)},proof];
  };
  const [end,proof]=synthetic(false);
  const anchors=await reopenWindow(end,proof,ref);
  assert.equal(anchors.length,4);
  assert.deepEqual(anchors[0],{slot:skipped,root:rootAt(skipped-1)});
  assert.notEqual(anchors[0].root,rootAt(skipped));
  assert.deepEqual(anchors[1],ref);
  await assert.rejects(reopenWindow(end,proof,{slot:skipped,root:rootAt(skipped)}),/records disagree/);
  await assert.rejects(reopenWindow(...synthetic(true),ref),{code:'HISTORY_GAP'});
});

// Test-only control of the two clock reads. No reader argument, mode or
// environment setting can select this clock. Always restore it on failure.
async function atTimes(t,begin,finish,task){
  const mock=t.mock.method(Date,'now',()=>1000*finish);
  mock.mock.mockImplementationOnce(()=>1000*begin);
  try{return await task()}finally{mock.mock.restore()}
}

test('each original packet stops at its own exclusive deadline on every run',async t=>{
  for(const id of [false,true,'fixed','linked']){
    const input=example(id),pair=downloads(id);
    const slot=Number(pair.one.update.data.finalized_header.beacon.slot);
    const cutoff=Math.min(stamp(slot)+1800,stamp(input.policy.recent.slot)+3600)-input.policy.error;
    await atTimes(t,cutoff,cutoff,()=>assert.rejects(
      verifyReturn({...input,...pair,mode:'current'}),/expired before checking/));
  }
});

test('synthetic timely return checks both sides of the start and finish deadline',async t=>{
  // Replay the third example through the linked downloader with the parent
  // in each simulated response. The original files stay historical and the
  // real late supplement cannot be used as a current return.
  const {use,before}=await syntheticDownload();
  const ready={...use,mode:'current'};
  const slot=Number(ready.one.update.data.finalized_header.beacon.slot);
  const cutoff=Math.min(stamp(slot)+1800,stamp(ready.policy.recent.slot)+3600)-ready.policy.error;
  const last=cutoff-1;
  const first=Math.max(ready.one.end,ready.two.end);
  assert(first<last);
  const read=(a,b,x=ready)=>atTimes(t,a,b,()=>verifyReturn(x));
  await assert.rejects(read(first-1,first),/clock uncertainty/);
  await assert.rejects(read(first,last,{...ready,lateParents:before}),/historical only/);
  const result=await read(first,last);
  assert.equal(result.scope,'TIMELY_RELATIVE_CHECK_ONLY');
  assert.equal(result.method,'public-example');
  assert.equal(result.expiresExclusive,cutoff);
  assert.equal(result.checkedAt,last);
  assert.equal(result.end.height,12446611);
  assert.equal(result.verifiedEarlierRoots,4);
  assert.equal(result.changes.length,2);
  assert.equal(result.externalConfirmations,0);
  for(const flag of ['independentCustody','initialTrustEstablished','sourceIndependenceEstablished',
    'timestampAuthenticated','completeBlockHistory','signingEnabled','publicTransactions','releaseEnabled'])
    assert.equal(result[flag],false);
  assert.deepEqual(await read(last,last),result);
  for(const stop of [cutoff,cutoff+1]){
    await assert.rejects(read(stop,stop),/expired before checking/);
    await assert.rejects(read(last,stop),/clock reversed or expired/);
  }
  await assert.rejects(read(last,last-1),/clock reversed or expired/);
});

// The original two public downloads and an invented contemporaneous pair
// yield identical historical fields. Keep their different inputs visible.
test('the historical supplement keeps the original refusal and never dates the parent headers',async()=>{
  const result=await publicParentHistory();
  assert.equal(result.scope,'HISTORICAL_ONLY');
  assert.deepEqual(result.original,{routeDigests:downloads('fixed').digests,
    parentsInDownloads:false,replay:'REFUSED',reason:'wrong finalized execution'});
  const read=name=>readFileSync(new URL('./common-window/fixed/'+name+'.json',import.meta.url));
  const saved=JSON.parse(read('verification')).original;
  assert.deepEqual(result.executionTiming,{finalizedSlot:11912736,
    expectedSlot:saved.expectedSlot,expectedTimestamp:1798686420,
    observedSlot:saved.observedSlot,observedTimestamp:1798686408,secondsEarly:12});
  for(const label of ['publicnode','lodestar']){
    const sample=JSON.parse(read(label));
    assert.equal(Number(sample.execution.timestamp),result.executionTiming.observedTimestamp);
    assert.equal(Number(sample.update.data.finalized_header.beacon.slot),result.executionTiming.finalizedSlot);
  }
  assert.equal(result.selectionSha256,hash(read('selection')));
  assert.equal(result.referenceSha256,hash(read('reference')));
  assert.equal(result.supplement.sha256,hash(read('parents')));
  assert.equal(result.supplement.included,'SEPARATELY_SUPPLIED');
  assert.equal(result.supplement.originalPossessionEstablished,false);
  assert.equal(result.supplement.acquisitionTimeAuthenticated,false);
  assert.equal(result.originalOutcomeChanged,false);
  assert.equal(result.releaseEnabled,false);
  const {use}=await syntheticDownload();
  assert(use.one.preceding&&use.two.preceding);
  assert.notEqual(hash(encode(use.one)),result.original.routeDigests[0]);
  assert.notEqual(hash(encode(use.two)),result.original.routeDigests[1]);
  assert.deepEqual(await verifyReturn(use),result.historical.verified);
  const {priorChanges,totalChanges,digests,...earlier}=JSON.parse(read('verification')).lateSupplement;
  assert.deepEqual(result.historical,{verified:earlier,priorChanges,totalChanges});
  assert.deepEqual(digests,result.original.routeDigests);
  await assert.rejects(publicRun('provenance','linked'),/public packet only/);
});
