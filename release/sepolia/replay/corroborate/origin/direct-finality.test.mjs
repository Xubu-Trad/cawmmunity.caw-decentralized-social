// Historical public signatures, invented control labels and operator replies.
// Changing the test clock tests the guard only. It cannot date a capture.
import assert from 'node:assert/strict';
import test from 'node:test';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {readFileSync,readdirSync,mkdtempDisposableSync,writeFileSync,openSync,closeSync,mkdirSync,chmodSync,linkSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {decode} from '../../independent/anchor.mjs';
import {tree} from '../../beacon/header.mjs';
import {encode,hash,stamp} from './collect.mjs';
import {example} from './common-example.mjs';
import {checkStart} from './direct-finality.mjs';
import {commitLocal} from './common-private.mjs';
import {preparePolicy} from './common-prepare.mjs';
import {gatherStart} from './direct-download.mjs';
import {routes} from './public-committee.mjs';

const read=name=>decode(readFileSync(new URL('direct-example/'+name+'.json',import.meta.url)));
const first=read('publicnode-early'),second=read('lodestar-early');
const select=read('selection'),reference=read('reference');
const mark=1798751302,{older}=example(),slot=select.reference.slot;
const policy={method:'public-example',error:15,heldAt:select.heldAt,prior:select.prior,
  recent:select.reference,referencePin:select.referencePin};
const base={first,second,policy,older,reference,mark,mode:'historical'};
const limit=stamp(slot)+1785;
const flip=v=>v.slice(0,-1)+(v.endsWith('1')?'2':'1');
function change(f){const v=structuredClone(base);f(v);return v}
const during=(t,began,end=began)=>{
  let n=0;
  return t.mock.method(Date,'now',()=>1000*(n++?end:began));
};

test('two distinct public signatures match the selected point from the old committee alone',()=>{
  const result=checkStart(base);
  assert.deepEqual(result.signatures,[11918132,11918113]);
  assert.deepEqual(result.votes,[454,454]);
  assert.deepEqual(result.changes.map(c=>[c.from,c.to]),[[1452,1453],[1453,1454]]);
  assert.equal(result.end.root,select.reference.root);
  assert.equal(result.end.slot,11918048);
  assert.equal(result.end.height,12451262);
  assert.equal(result.checkedAt,null);
  assert.equal(result.scope,'HISTORICAL_ONLY');
  assert.equal(result.externalConfirmations,0);
  for(const k of ['initialTrustEstablished','timestampAuthenticated','sourceIndependenceEstablished',
    'independentCustody','releaseEnabled'])assert.equal(result[k],false);
});

test('a different root, old commitment, missing path or pre-observation download stops',()=>{
  const cases=[v=>v.reference.header.data.finalized=false,
    v=>v.policy.prior.root=flip(v.policy.prior.root),
    v=>v.policy.recent.root=flip(v.policy.recent.root),
    v=>v.policy.heldAt=reference.began-30,v=>v.mark=second.end-1,
    v=>v.first.began=reference.at+30,v=>v.first.arrived=v.first.began-1,
    v=>v.first.arrived=v.first.seen-15,v=>v.first.seen++,
    v=>v.first.end=v.first.began+91,v=>v.first.update.data.signature_slot=String(slot),
    v=>v.first.label='lodestar',v=>v.first.schema='caw/sepolia/window-linked/1',
    v=>v.first.unexpected=true,v=>v.first.steps.pop(),v=>v.first.steps.reverse(),
    v=>v.first.preceding.execution_optimistic=true,v=>delete v.second,
    v=>v.policy.error=0,v=>v.mode='unknown'];
  for(const f of cases)assert.throws(()=>checkStart(change(f)),f.toString());
});

test('forged committee transitions, signatures and execution headers never get repaired by a valid candidate',()=>{
  const cases=[
    v=>v.first.steps[0].data.next_sync_committee.pubkeys.reverse(),
    v=>v.first.steps[1].data.finality_branch.reverse(),
    v=>v.first.update.data.sync_aggregate.sync_committee_signature=flip(v.first.update.data.sync_aggregate.sync_committee_signature),
    v=>v.first.execution.stateRoot=flip(v.first.execution.stateRoot),
    v=>v.first.preceding.data.root=flip(v.first.preceding.data.root),
    v=>v.first.tip.data.current_sync_committee_branch.reverse(),
    v=>v.second.update.data.finality_branch.reverse(),
    v=>v.second=structuredClone(v.first)
  ];
  for(const f of cases)assert.throws(()=>checkStart(change(f)),f.toString());
});

test('inclusive last second, exclusive cutoff, reversed clock, and expiry during verification',t=>{
  const run=(a,b=a)=>{
    const fake=during(t,a,b);
    try{return checkStart({...base,mode:'current'})}finally{fake.mock.restore()}
  };
  assert.throws(()=>run(mark-1));
  assert.throws(()=>run(limit),/expired direct check/);
  assert.throws(()=>run(limit+1),/expired direct check/);
  assert.equal(run(limit-1).checkedAt,limit-1);
  assert.throws(()=>run(limit-1,limit),/clock reversed or expired/);
  assert.throws(()=>run(limit-1,limit-2),/clock reversed or expired/);
});

test('direct public traffic uses only the signed head and never requests the private reference or a storage slot',async()=>{
  for(const p of [first,second]){
    const [base,rpc]=routes[p.label],q=base+'/eth/v1/beacon/light_client/';
    const expected=[
      [q+'finality_update',null,p.update],
      [q+'updates?start_period=1452&count=2',null,p.steps],
      [q+'bootstrap/'+tree(p.update.data.finalized_header.beacon),null,p.tip],
      [rpc,{body:{id:1,jsonrpc:'2.0',method:'eth_getBlockByHash',params:[p.execution.hash,false]}},
        {jsonrpc:'2.0',id:1,result:p.execution}],
      [base+'/eth/v1/beacon/headers/'+p.update.data.finalized_header.beacon.parent_root,null,p.preceding]
    ];
    let n=0;
    const get=async(url,options)=>{
      const [address,fields,response]=expected[n++];
      assert.equal(url,address);assert.deepEqual(options??null,fields);
      return response;
    };
    const times=[p.began,p.arrived,p.seen,p.end];
    const got=await gatherStart(p.label,get,()=>times.shift(),async()=>{});
    assert.deepEqual(got,p);assert.equal(n,5);assert(!times.length);
  }
  await assert.rejects(gatherStart('unlisted',()=>assert.fail()));
});

function privateExample(){
  const {header,bootstrap,two}=reference,at=reference.at;
  const message={...header.data.header.message,slot:String(slot-64)};
  const selected={execution_optimistic:false,finalized:true,data:{canonical:true,root:tree(message),
    header:{message,signature:'0x'+'00'.repeat(96)}}};
  const status={data:{head_slot:String(Math.floor((at-stamp(0))/12)),sync_distance:'0',
    is_syncing:false,is_optimistic:false,el_offline:false}};
  const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
    genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
  const record={schema:'caw/sepolia/operator-observation/1',network:11155111,began:at,at,
    chain,before:status,after:status,first:header,last:header,selected};
  const local={schema:'caw/sepolia/window-local/1',chain:11155111,error:15,began:at,at,header,bootstrap};
  const source={schema:'caw/sepolia/local-source/1',chain:11155111,first:record,second:record,
    state:{execution_optimistic:false,finalized:false,data:two.data},reference:local,salt:'a'.repeat(64)};
  const controls={schema:'caw/sepolia/local-control/1',chain:11155111,
    earlier:['1'.repeat(64)],fresh:['2'.repeat(64),'3'.repeat(64)],excluded:['4'.repeat(64)]};
  const held={schema:'caw/sepolia/retained-boundary/1',chain:11155111,heldAt:policy.heldAt,prior:policy.prior};
  const recent={schema:'caw/sepolia/outside-recent/1',chain:11155111,observedAt:at,slot,root:select.reference.root};
  const files=[source,local,older,controls].map(encode);
  const notes=[encode(held),Buffer.from(hash(files[0])+'\n'),encode(recent)];
  return {files:[...files,preparePolicy(files,notes,mark)],held:[...notes,encode(first),encode(second)]};
}

test('disconnected command checks all records, writes nothing and does not print names, times, labels or paths',()=>{
  const temp=mkdtempDisposableSync(join(tmpdir(),'anonymous-'));
  const dir=join(temp.path,'local'),safe={mode:0o600};
  const command=fileURLToPath(new URL('./direct-private.mjs',import.meta.url));
  const names=['source.json','reference.json','prior.json','controls.json','policy.json'];
  const {files,held}=privateExample();
  const paths=held.map((_,i)=>join(temp.path,'note'+i));
  const run=(now=mark,options={})=>{
    const open=paths.map((path,i)=>openSync(path,i===options.rw?'r+':'r'));
    try{
      const fake="import {mock} from 'node:test';import {pathToFileURL} from 'node:url';"+
        "mock.method(Date,'now',()=>"+String(now*1000)+");await import(pathToFileURL(process.argv[1]).href);";
      return spawnSync(process.execPath,['--input-type=module','-e',fake,command,...(options.args||[])],{
        cwd:dir,timeout:120000,encoding:'utf8',stdio:[open[0],'pipe','pipe',...open.slice(1)]});
    }finally{open.forEach(fd=>closeSync(fd))}
  };
  const stop=r=>{
    assert.equal(r.status,2,r.stderr);assert.equal(r.stdout,'');
    assert.equal(r.stderr,'INCOMPLETE. No checkpoint confirmed. Keep the records private.\n');
  };
  try{
    mkdirSync(dir,{mode:0o700});
    names.forEach((f,i)=>writeFileSync(join(dir,f),files[i],safe));
    held.forEach((b,i)=>writeFileSync(paths[i],b,safe));
    const success=run();
    assert.equal(success.status,0,success.stderr);assert.equal(success.stderr,'');
    assert.equal(success.stdout,'Earlier committee matches the observed checkpoint. Origin and custody remain unconfirmed.\n');
    stop(run(limit));stop(run(mark,{args:['unused']}));stop(run(mark,{rw:3}));
    chmodSync(paths[0],0o644);stop(run());chmodSync(paths[0],0o600);
    const extra=join(dir,'unrelated');
    linkSync(paths[0],extra);stop(run());unlinkSync(extra);
    for(const [i,b] of [[0,held[2]],[1,Buffer.from('e'.repeat(64)+'\n')],
      [2,encode({...decode(held[2]),observedAt:first.began-30})],
      [2,encode({...decode(held[2]),root:flip(select.reference.root)})],
      [3,held[4]],[4,Buffer.from('{}\n\n')]]){
      writeFileSync(paths[i],b,safe);stop(run());writeFileSync(paths[i],held[i],safe);
    }
    assert.deepEqual(readdirSync(dir).sort(),[...names].sort());
    names.forEach((f,i)=>assert(files[i].equals(readFileSync(join(dir,f)))));
    paths.forEach((f,i)=>assert(held[i].equals(readFileSync(f))));
  }finally{temp.remove()}
});

test('joined private return with the previous file missing still needs its earlier pin, outside observation and two complete packets',()=>{
  const temp=mkdtempDisposableSync(join(tmpdir(),'private-return-'));
  const dir=join(temp.path,'offline'),safe={mode:0o600};
  const command=fileURLToPath(new URL('./direct-private.mjs',import.meta.url));
  const names=['source.json','reference.json','prior.json','controls.json','policy.json',
    'receipt.json','publicnode.json','lodestar.json'];
  const {files,held}=privateExample();
  const makeReceipt=at=>encode(commitLocal([files[4],files[2],files[1],files[3]],at,'7'.repeat(64)).receipt);
  const rec=makeReceipt(mark);
  // Simulate ordinary deliveries using historical chain bytes, invented
  // local observations and a test clock. Never convert the saved evidence.
  const simulated=['publicnode','lodestar'].map(name=>{
    const {arrived,...delivery}=read(name);
    delivery.schema='caw/sepolia/window-linked/1';
    delivery.began=delivery.seen;
    return encode(delivery);
  });
  files.push(rec,...simulated);
  held.push(Buffer.from(hash(rec)+'\n'));
  const paths=held.map((_,i)=>join(temp.path,'local'+i));
  const run=(options={})=>{
    const handles=paths.map((path,i)=>openSync(path,i===options.rw?'r+':'r'));
    try{
      const mock="import {mock} from 'node:test';import {pathToFileURL} from 'node:url';"+
        "mock.method(Date,'now',()=>"+String((options.now??1798751864)*1000)+");"+
        "await import(pathToFileURL(process.argv[1]).href);";
      return spawnSync(process.execPath,['--input-type=module','-e',mock,command,...(options.args||['--return'])],{
        cwd:dir,timeout:180000,encoding:'utf8',stdio:[handles[0],'pipe','pipe',...handles.slice(1)]});
    }finally{handles.forEach(fd=>closeSync(fd))}
  };
  const stop=r=>{
    assert.equal(r.status,2,r.stderr);assert.equal(r.stdout,'');
    assert.equal(r.stderr,'INCOMPLETE. No checkpoint confirmed. Keep the records private.\n');
  };
  try{
    mkdirSync(dir,{mode:0o700});
    const path=i=>join(dir,names[i]);
    files.forEach((data,i)=>writeFileSync(path(i),data,safe));
    held.forEach((data,i)=>writeFileSync(paths[i],data,safe));
    const success=run();
    assert.equal(success.status,0,success.stderr);assert.equal(success.stderr,'');
    assert.equal(success.stdout,'Earlier checkpoint and later history agree. Origin and custody remain unconfirmed.\n');
    stop(run({args:[]}));stop(run({args:['--return','historical']}));stop(run({rw:5}));
    stop(run({now:limit}));stop(run({now:mark}));
    writeFileSync(paths[5],Buffer.from('c'.repeat(64)+'\n'));stop(run());
    writeFileSync(paths[5],held[5]);
    for(const i of [5,6,7]){
      unlinkSync(path(i));stop(run());writeFileSync(path(i),files[i],safe);
    }
    const changed=decode(files[7]);
    changed.proof.storageProof[7].value=changed.proof.storageProof[3].value;
    for(const [i,bytes] of [[5,makeReceipt(mark+1)],[6,encode(read('publicnode'))],[7,files[6]],[7,encode(changed)]]){
      writeFileSync(path(i),bytes,safe);stop(run());writeFileSync(path(i),files[i],safe);
    }
    // Simulate receipt of public boundary files before the private check.
    // Only the test clock changes. The real refetch happened after expiry.
    const oldPair=['publicnode','lodestar'].map(name=>{
      const p=read('boundary-'+name);
      return encode({...p,began:mark-49,end:mark-47});
    });
    oldPair.forEach((data,i)=>{
      const f=join(temp.path,'boundary-'+i);
      writeFileSync(f,data,safe);paths.push(f);
    });
    const fromPair={args:['--return','--from-pair']};
    stop(run(fromPair)); // replacement is forbidden while the file is present
    unlinkSync(path(2));stop(run());
    const matched=run(fromPair);
    assert.equal(matched.status,0,matched.stderr);
    assert.equal(matched.stdout,success.stdout);assert.equal(matched.stderr,'');
    assert(!readdirSync(dir).includes('prior.json'));
    stop(run({...fromPair,rw:7}));
    writeFileSync(paths.at(-1),oldPair[0],safe);stop(run(fromPair));
    paths.splice(-2);writeFileSync(path(2),files[2],safe);
    assert.deepEqual(readdirSync(dir).sort(),[...names].sort());
    names.forEach((_,i)=>assert(files[i].equals(readFileSync(path(i)))));
    paths.forEach((f,i)=>assert(held[i].equals(readFileSync(f))));
  }finally{temp.remove()}
});
