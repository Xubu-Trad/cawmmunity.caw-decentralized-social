import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {example} from './rehearsal.mjs';
import {hash,rlp,data} from '../state/trie.mjs';
import {project} from '../state/project.mjs';
import {ordinary} from '../state/pieces.mjs';
import {reconcile,reconcileTrial} from './reconcile.mjs';
import {flags} from './recover.mjs';

const encode=rows=>Buffer.from(rows.map(r=>JSON.stringify(r)+'\n').join(''));
const rows=body=>body.toString().trimEnd().split('\n').map(r=>JSON.parse(r));
const [files,base]=example();
const make=(point,name='mist')=>({...base,name,point});
const proof=point=>project(readFileSync(new URL('./example/'+(point===11?'before':'after')+'.json',import.meta.url)),
  make(point),['mist','fern']);
const early=proof(11),late=proof(12);
const prior=reconcile(files,[early.raw],make(11));
const {cursor}=prior.position;

// Invent a second final header with identical ordinary state paths, or let
// it commit to an earlier state while retaining later receipts. No live inputs.
function branch(stale=false){
  const blocks=rows(files[0]),sets=rows(files[1]);
  const last=blocks.find(b=>Number(b.number)===12);
  const h=ordinary(last);
  last.extraData=h[12]=last.extraData==='0x66'?'0x67':'0x66';
  if(stale)last.stateRoot=h[3]=blocks.find(b=>Number(b.number)===11).stateRoot;
  const tip=last.hash=hash(rlp(h.map(x=>data(x))));
  for(const row of sets.flat())if(Number(row.blockNumber)===12){
    row.blockHash=tip;
    for(const log of row.logs)if('blockHash' in log)log.blockHash=tip;
  }
  const endProofs=stale?encode(early.responses.map(r=>({...r,storageProof:[]}))):files[2];
  return [[encode(blocks),encode(sets),endProofs],{...make(12),tip}];
}

test('the block before transfer stays on its holder with a later tip available',()=>{
  assert.equal(prior.point,11);
  assert.equal(prior.end,12);
  assert.notEqual(prior.block,base.tip);
  assert.equal(prior.position.newIncoming,null);
  assert.equal(prior.proof.source,'ETH_GET_PROOF');
  assert.equal(prior.proof.storageAlone,'INCOMPLETE_HISTORY');
  assert.equal(prior.proof.storageProvedPosts,false);
  assert.equal(prior.proof.walletNonceCompared,false);
  assert.deepEqual(prior.ownership.map(v=>v.kind),['registration']);
  assert.equal(prior.ownership[0].To,prior.account.owner);
  assert(prior.ownership[0].Block<prior.point);
  assert.equal(BigInt(prior.account.Credit),51900n*10n**18n);
  assert.equal(BigInt(prior.account.Pending),5400n*10n**18n);
  assert.equal(BigInt(prior.account.Stake),100n*10n**18n);
  assert.equal(prior.wallTimeUsed,false);
  for(const [key,v] of Object.entries(flags))assert.equal(prior[key],v);
});
test('chain time survives late import and reordered duplicate deliveries',()=>{
  const alternate=Date.now;
  let view;
  try{
    Date.now=()=>{throw Error('no wall clock')};
    view=reconcile([files[2],files[0],files[1],files[1]],[encode([...early.responses].reverse())],make(11));
  }finally{Date.now=alternate}
  assert.deepEqual(view,prior);
  assert.equal(view.blockTime,'1900000011');
  assert.equal(view.activity.find(e=>e.kind==='like').blockTime,'1900000009');
  assert(view.activity.every(e=>e.height<=11));
});
test('advancing the view never reassigns prior payments or adds pending twice',()=>{
  const now=reconcile(files,[late.raw],make(12),cursor);
  assert.equal(now.position.state,'ADVANCED');
  assert.equal(now.position.after,11);
  assert.equal(now.position.newIncoming,0);
  assert.equal(now.block,base.tip);
  assert.notEqual(now.account.owner,prior.account.owner);
  assert.equal(now.account.posts[0].Writer,prior.account.owner);
  assert.equal(now.activity.find(e=>e.kind==='like').recipientHolder,prior.account.owner);
  assert.deepEqual(now.ownership.map(v=>v.kind),['registration','handoff']);
  assert.equal(now.ownership.at(-1).blockTime,now.blockTime);
  assert.equal(now.ownership.at(-1).blockHash,now.block);
  for(const k of ['Credit','Stake','Pending','Rewards','Direct'])
    assert.equal(now.account[k],prior.account[k]);
  const again=reconcile(files,[late.raw],make(12),now.position.cursor);
  assert.equal(again.position.state,'UNCHANGED');
  assert.equal(again.position.newIncoming,0);
  assert.deepEqual(again.account,now.account);
  assert.deepEqual(again.activity,now.activity);
});
test('a mark before the like reports one received action exactly once',()=>{
  const [version,binding,token]=cursor;
  const block=rows(files[0]).find(b=>Number(b.number)===8);
  const old=[version,binding,token,8,block.hash];
  const view=reconcile(files,[early.raw],make(11),old);
  const received=view.activity.filter(e=>e.direction==='received'&&e.height>view.position.after);
  assert.deepEqual(received.map(e=>e.kind),['like']);
  assert.equal(view.position.newIncoming,1);
  assert.deepEqual(view.account,prior.account);
  const repeated=reconcile(files,[early.raw],make(11),view.position.cursor);
  assert.equal(repeated.position.newIncoming,0);
  assert.deepEqual(repeated.account,prior.account);
  assert.deepEqual(repeated.activity,view.activity);
});
test('a shorter view or another history invalidates the old notification position',()=>{
  const end=reconcile(files,[late.raw],make(12));
  const [other,pins]=branch();
  for(const next of [reconcile(other,[late.raw],pins,end.position.cursor),
                     reconcile(files,[early.raw],make(11),end.position.cursor)]){
    assert.equal(next.position.state,'REBUILD');
    assert.equal(next.position.clearPrevious,true);
    assert.equal(next.position.after,null);
    assert.equal(next.position.newIncoming,null);
    assert.notEqual(next.block,end.block);
  }
  assert.equal(reconcile(other,[late.raw],pins,cursor).position.state,'ADVANCED');
  assert.throws(()=>reconcile(other,[late.raw],make(12)),/block 12/);
});
test('one point is binding on both histories, even when the requested balance is unchanged',()=>{
  assert.throws(()=>reconcile(files,[late.raw],make(11)));
  assert.throws(()=>reconcile(files,[early.raw],make(12)));
  const [stale,pins]=branch(true);
  assert.throws(()=>reconcile(stale,[early.raw],pins),/unaligned state and receipts/);
  assert.throws(()=>reconcileTrial(stale,[early.raw],pins),/unaligned state and receipts/);
});
test('no stale scope, partial receipt or absent proof can create a view',()=>{
  for(const marker of [cursor.slice(0,4),cursor.concat('credit'),cursor.with(3,'11'),
      cursor.with(1,'aa'.repeat(32)),cursor.with(3,0),cursor.with(4,'x')])
    assert.throws(()=>reconcile(files,[late.raw],make(12),marker));
  assert.throws(()=>reconcile(files,[late.raw],make(12,'fern'),cursor));
  const gap=encode(rows(files[1]).filter(set=>Number(set[0]?.blockNumber)!==12));
  assert.throws(()=>reconcile([files[0],gap,files[2]],[early.raw],make(11)),/receipts 12/);
  const separated=early.responses.filter(r=>r.address!==base.roles[1][0]);
  assert.throws(()=>reconcile(files,[encode(separated)],make(11)));
  const lost=early.responses.filter(r=>r.address===base.roles[1][0]);
  assert.deepEqual(reconcile(files,[encode(separated),encode(lost)],make(11)),prior);
});
test('clean processes accept only the local selection, marker and completed archive',t=>{
  const dir=mkdtempSync(join(tmpdir(),'reconcile-'));
  t.after(()=>{
    assert(dir.startsWith(join(tmpdir(),'reconcile-'))&&dir.length>join(tmpdir(),'reconcile-').length);
    rmSync(dir,{recursive:true,force:true});
  });
  const write=(name,bytes)=>{const p=join(dir,name);writeFileSync(p,bytes,{flag:'wx',mode:0o600});return p;};
  const roles=write('roles',JSON.stringify(base.roles));
  const saved=write('resume',JSON.stringify(cursor));
  const batches=files.map((b,i)=>write('batch'+i,b));
  const paths=write('paths',late.raw);
  const main=fileURLToPath(new URL('./reconcile.mjs',import.meta.url));
  const call=input=>spawnSync(process.execPath,[main,'proofs','12','12',base.tip,base.binding,roles,saved,
    ...batches,'--',paths],{input,encoding:'utf8'});
  const a=call('mist\n');
  assert.equal(a.status,0,a.stderr);
  assert.deepEqual(JSON.parse(a.stdout),reconcile(files,[late.raw],make(12),cursor));
  for(const name of ['fern','unknown','mist\nmist']){
    const b=call(name);
    assert.equal(b.status,2);assert.equal(b.stdout,'');
    assert.match(b.stderr,/^INCOMPLETE\./);assert(!b.stderr.includes(name));
    assert(!b.stderr.includes(dir));
  }
});
