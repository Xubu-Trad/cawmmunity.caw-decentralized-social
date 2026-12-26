import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {tree} from '../../beacon/header.mjs';
import {headerPath,store,encode,open} from './collect.mjs';
import {file,record,short,later,point} from './operator-fixture.mjs';
import {lineage,gather,collect} from './lineage.mjs';
import {start,finish,observedRenewal} from './observed.mjs';

const pathPair=[file('renewal/parents.json'),'91b2bdf466a0800649fa638ba45dde8d813fdcd31af71f9202cb499248cb0232'];
const source=[
  file('origins.json'),'eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648',
  file('renewal/origin.json'),'be3e989de88dded8d61811916c5c214ab8a85073571f01061d1287921856558d',
  file('header-source.json'),'bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053',
  file('renewal/header.json'),'38098ba0ea7ceaaa2326ad89fb206c23871955bc10e184312ec0739d791cdd5f',
  file('renewal/later.json'),'fb04425b9d25250a3534175d3968c7cd470660e8cf95a22056415fc8aaa90cd8'];
const initial=[file('renewal/short.json'),'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b'];
const paths=open(...pathPair);
const branch=short.tip.data.finalized_header.beacon;
const roots={slot:point.slot,root:point.root,exactFinalizedSlot:+branch.slot,exactFinalizedRoot:tree(branch)};
const head={signedSlot:+later.tip.data.finalized_header.beacon.slot,signedRoot:tree(later.tip.data.finalized_header.beacon)};
const clone=(x,fn)=>{const y=structuredClone(x);fn(y);return y};
const fakeNode=t=>{
  const d=mkdtempDisposableSync(join(tmpdir(),'direct-parents-'));
  t.after(()=>d.remove());
  const put=(name,x)=>{
    const p=join(d.path,name);
    return [p,store(p,encode(x))];
  };
  const one=put('a',record),two=put('b',{...record,began:record.began+1,at:record.at+1});
  return {d,put,one,two,args:[...one,...two,...initial,...pathPair]};
};

test('header request boundaries permit fixed beacon roots and reject alternate routes before connection',async()=>{
  const prefix='/eth/v1/beacon/headers/';
  assert(headerPath(prefix+point.slot)&&headerPath(prefix+point.root));
  for(const x of ['latest','../head','finalized','0','01',' +1','1?x=y',point.root+'/',point.root.slice(1),
    point.root.toUpperCase(),'1'.repeat(17),'0x'+'ab'.repeat(33),'1\n']){
    assert(!headerPath(prefix+x));
  }
  assert(!headerPath([prefix+point.slot]));
  await assert.rejects(collect(['--untrusted','x','x','x','x','x','x','x']));
});

test('real Sepolia ancestry includes the initial, exact and final roots with skipped slots',async()=>{
  const v=lineage(paths,roots,head);
  assert.deepEqual([v.firstSlot,v.observedSlot,v.lastSlot],[11839616,11839680,11839712]);
  assert.equal(v.parentLinks+v.skippedSlots,96);
  assert(v.skippedSlots>0);
  const bag=new Map(paths.headers.map(m=>[tree(m),m]));
  const build=id=>({execution_optimistic:false,finalized:true,data:{root:id,canonical:true,
    header:{signature:'0x'+'00'.repeat(96),message:bag.get(id)}}});
  let n=0;
  const x=await gather(short,later,async id=>{n++;return build(id)});
  assert.deepEqual(x.record,paths);
  assert.equal(n,paths.headers.length-3);
  const direct=await gather(short,short,async id=>build(id));
  assert.equal(direct.counts.lastSlot,11839680);
  assert.equal(direct.counts.firstSlot,11839616);
  await assert.rejects(gather(short,later,async()=>build(point.root)));
  await assert.rejects(gather(short,later,async id=>({...build(id),execution_optimistic:true})));
});

test('no deleted link, reversed path, wrong exact head, same-slot alternative or extra field survives',()=>{
  for(const f of [x=>x.headers.splice(2,1),x=>x.headers.reverse(),x=>x.headers.pop(),
    x=>x.headers.shift(),x=>x.headers.push(x.headers.at(-1)),x=>x.headers[9].state_root=point.root,
    x=>x.headers[8].parent_root=point.root,x=>x.headers[0].slot=+x.headers[0].slot,
    x=>x.network=1,x=>x.verified=true,x=>x.headers[0].approved=true]){
    assert.throws(()=>lineage(clone(paths,f),roots,head));
  }
  for(const f of [x=>x.exactFinalizedRoot=point.root,x=>x.exactFinalizedSlot++,
    x=>x.root=head.signedRoot,x=>x.slot++,x=>x.slot-=192]){
    assert.throws(()=>lineage(paths,clone(roots,f),head));
  }
  assert.throws(()=>lineage(paths,roots,{...head,signedRoot:point.root}));
  assert.throws(()=>lineage(paths,roots,{...head,signedSlot:head.signedSlot+1}));
});

test('both observers and linked signatures are mandatory before opening the old history',async t=>{
  const {args,one,put,d}=fakeNode(t);
  const y=await start('historical',args,source);
  assert.deepEqual(y.head.signedRoot,head.signedRoot);
  assert.deepEqual(y.pathChecked,lineage(paths,roots,head));
  assert.equal(y.observed.executionHeight,12379341);
  assert.equal(y.head.height,12379371);
  assert(y.head.originProvedUnderLaterHead);
  await assert.rejects(start('historical',args.slice(2),source));
  await assert.rejects(start('historical',[...one,...one,...args.slice(4)],source),/repeated/);
  await assert.rejects(start('historical',args,[...source,'-','-']));
  await assert.rejects(start('historical',args.with(7,source[1]),source),/fingerprint/);
  const bad=put('broken',clone(paths,x=>x.headers.splice(2,1)));
  const inputs=['historical',...args.slice(0,-2),...bad,...Array(14).fill('missing'),...source];
  await assert.rejects(observedRenewal(inputs),/disconnected beacon header/);
  const cli=spawnSync(process.execPath,[file('observed.mjs'),...inputs],{encoding:'utf8'});
  assert.equal(cli.status,2);
  assert.equal(cli.stdout,'');
  assert(cli.stderr.startsWith('INCOMPLETE')&&!cli.stderr.includes(d.path)&&!cli.stderr.includes(one[1]));
  writeFileSync(one[0],encode({...record,network:1}));
  await assert.rejects(start('historical',args,source),/fingerprint/);
});

test('combined reader checks freshness again after replay and disallows losing an observer or switching a pin',async t=>{
  const {args}=fakeNode(t);
  const x=open(file('renewal/renewed.json'),'c01ea064ae97defd5c7c178ec19f4b458ed63620c4d36072ac04704049cfaa63');
  const now=x.accepted.checkedAt;
  // Local fixture of what the stronger comparison requires. The original timed
  // recording did not include two independent operators.
  const replay=clone(x,r=>r.accepted.callerRootAlsoMatched=true);
  t.mock.method(Date,'now',()=>now*1000);
  const pre=await start('current',args,source);
  const end=point.expires;
  const y=finish('current',pre,replay,end);
  assert.equal(y.secondsRemaining,0);
  assert(!y.independentCustody&&!y.observerIdentitiesProved&&!y.signingEnabled&&!y.initialTrustEstablished);
  assert.throws(()=>finish('current',pre,replay,end+1),/one-hour/);
  assert.throws(()=>finish('current',pre,replay,now-1),/rollback/);
  assert.throws(()=>finish('historical',pre,replay,now),/downgrade/);
  assert.throws(()=>finish('current',pre,x,now),/downgrade/);
  for(const k of ['observation','originPolicy','headerPolicy','header','beaconProof'])
    assert.throws(()=>finish('current',pre,clone(replay,r=>r.accepted[k]='a'.repeat(64)),now));
  assert.throws(()=>finish('current',pre,clone(replay,r=>r.accepted.point.slot++),now));
  assert.throws(()=>finish('current',pre,clone(replay,r=>r.accepted.head.signedSlot++),now));
  t.mock.method(Date,'now',()=>(end+1)*1000);
  await assert.rejects(start('current',args,source),/one-hour/);
  const historical=await start('historical',args,source);
  assert(!('checkedAt' in historical.observed));
});
