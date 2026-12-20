import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempDisposableSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {options,anchors,fragments} from './continued-accounts.mjs';
import {pair,later} from './acquire-accounts.mjs';
import {continuedPath} from './projected.mjs';

const k=x=>x.toString(16).padStart(64,'0');
const base=['policy','history','one',k(1),'two',k(2),'three',k(3),k(31),
  'four',k(4),k(41),'five',k(5),k(51),'six',k(6),'seven',pair,k(71)];
const tail=['eight',k(8),k(81)];
const args=['--reopen','proofs','earlier','--both',k(88),'receipts','verify','8','tenderly',...base,...tail];
const slot=11837024,time=1655733600+12*slot;
const latest={header:k(22),stateRoot:k(23),slot,height:later+3346,observedAt:time+900,
  proofSha256:k(81),proofs:4,checkpoint:k(8),readersAgree:true,scope:'HISTORICAL_ONLY'};
const full={schema:'caw/sepolia/continued/1',scope:latest.scope,network:11155111,checkpoints:8,
  additional:[{proof:k(81)}],latest,seventh:pair,seventhHeader:{slot:11833600,height:later}};
const record={windowFingerprint:k(81),checkpointFingerprint:k(8),transactionAssociationCheckedByGeth:true,
  receiptsCheckedByTwoImplementations:true,receipt:{block:latest.height,hash:latest.header,stateRoot:k(23)}};

test('account checks reject accidental network collection or a repeated path on restart',()=>{
  assert.equal(options(args).action,'--reopen');
  assert.equal(options(args.with(0,'--acquire').with(3,'--fetch')).action,'--acquire');
  for(const change of [args.with(0,'--retry'),args.with(3,'--fetch'),args.with(2,'./proofs'),args.with(5,'earlier'),
    args.with(6,'--online'),args.with(4,k(33).slice(2)),args.with(-1,k(8))])assert.throws(()=>options(change));
});

test('bind the new program projections to the exact verified receipt and earlier root',()=>{
  const a=anchors(full,record,time+1200);
  assert.equal(a.start.execution,latest.height);
  for(const q of [{seventh:k(7)},{seventhHeader:{slot:11833600,height:later-1}},
    {latest:{...latest,slot:11833600}},{latest:{...latest,slot:11833600+4*8191+1}}])
    assert.throws(()=>anchors({...full,...q},record,time+1200));
  for(const q of [{windowFingerprint:k(82)},{checkpointFingerprint:k(1)},
    {receiptsCheckedByTwoImplementations:false},{transactionAssociationCheckedByGeth:false},
    ...['block','hash','stateRoot'].map(x=>({receipt:{...record.receipt,[x]:0}}))])
    assert.throws(()=>anchors(full,{...record,...q},time+1200));
  assert.throws(()=>continuedPath({execution:later},{height:later}));
  assert.throws(()=>continuedPath(a.start,{height:later+2}));
});

test('cached replies are isolated by checkpoint, provider, method and parameters',async()=>{
  const folder=mkdtempDisposableSync(join(tmpdir(),'saved-account-'));
  try{
    const counts={cached:0,fetched:0};
    let calls=0;
    const get=(p,s)=>fragments(folder.path,p,s,counts,async()=>++calls);
    const a=get(k(8),'tenderly');
    const q=['eth_getProof',['q','t']];
    assert.equal(await a(...q),1);
    assert.equal(await get(k(8),'tenderly')(...q),1);
    assert.equal(await get(k(9),'tenderly')(...q),2);
    assert.equal(await get(k(8),'publicnode')(...q),3);
    assert.equal(await a(q[0],['q','t2']),4);
    assert.equal(await a('eth_getBlockByHash',q[1]),5);
    await assert.rejects(()=>a('not_allowed',[]));
    assert.throws(()=>get(k(8),'other'));
    assert.deepEqual(counts,{cached:1,fetched:5});
    for(const f of readdirSync(folder.path))writeFileSync(join(folder.path,f),'{"request":"wrong","response":7}');
    await assert.rejects(()=>a(...q),/wrong retained/);
    assert.equal(calls,5);
  }finally{folder.remove()}
});
