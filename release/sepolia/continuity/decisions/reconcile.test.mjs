import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {U,quote,charges,split,model,predictions} from './reconcile.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const sha=path=>createHash('sha256').update(read(path)).digest('hex');
const matrix=read('README.md');
const raw=n=>BigInt(n)*U;

test('matrix covers all original decisions, links existing sources and accepts none',()=>{
  const manifest='../../review/manifest.json';
  assert.equal(sha(manifest),'f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc');
  const {sourceSha256:pins}=JSON.parse(read(manifest));
  for(const path of ['sources/primary/manifesto-pinned.md','sources/primary/r2-message.txt',
    'release/sepolia/review/rules-v1.md','release/sepolia/review/acceptance.md',
    'release/sepolia/funded-rehearsal.local.json'])
    assert.equal(sha('../../../../'+path),pins[path],path);
  const rows=s=>[...s.matchAll(/^\| (\d\d) .+$/gm)];
  const ids=s=>rows(s).map(m=>m[1]);
  assert.equal(rows(matrix).length,14);
  assert.deepEqual(ids(matrix),ids(read('../../review/rules-v1.md')));
  for(const [row] of rows(matrix))assert.match(row,/\| OPEN \|$/);
  for(const [,path] of matrix.matchAll(/\]\((\.\.[^#)]+)/g))assert.ok(read(path).length,path);
});

test('raw registration tiers from the appendix, including beyond the 64-character adapter limit',()=>{
  const amounts=[1000000000000,240000000000,60000000000,6000000000,200000000,20000000,10000000,1000000];
  for(let i=1;i<=65;i++)assert.equal(quote('7'.repeat(i)),raw(amounts[Math.min(i,8)-1]));
  for(const invalid of ['','@a',' A','A','x\n','é','𝟛','a-b',42])assert.throws(()=>quote(invalid));
  assert.equal(U,1000000000000000000n);
});

test('gross charges and recipient amounts reconcile at base-unit precision',()=>{
  for(const [op,gross,direct,pool] of [
    ['publish',5000,0,5000],['like',2000,1600,400],['recaw',4000,2000,2000],['follow',30000,24000,6000]]){
    assert.deepEqual(charges[op],{gross:raw(gross),direct:raw(direct),pool:raw(pool)});
    assert.equal(charges[op].gross,charges[op].direct+charges[op].pool);
  }
});

test('three-person prediction reproduces all nine rows including the second name and exit',()=>{
  const rows=read('../../review/acceptance.md').split('\n').filter(s=>/^\| [A-Z][^|]* \| [0-9]/.test(s))
    .map(line=>{
      const [label,...amounts]=line.split('|').slice(1,-1).map(s=>s.trim());
      return [label,...amounts.map(n=>raw(n.replaceAll(',','')))];
    });
  assert.equal(rows.length,9);
  assert.deepEqual(predictions(),{rows,direct:raw(27600),rewards:raw(11700),received:raw(114300)});
});

test('two-name recorded local rehearsal matches seven snapshots without reusing the runner',()=>{
  const saved=JSON.parse(read('../../funded-rehearsal.local.json'));
  assert.equal(saved.unit,'whole tCAW');
  const m=model(),actual={};
  function snap(label){
    const {epoch,credit,stake,direct,rewards}=m.read('nightjar'),peer=m.read('daybreak');
    const units={credit,stake,direct,rewards,peerCredit:peer.credit,peerStake:peer.stake,
      backing:m.total(),withdrawn:m.received('buyer')};
    actual[label]={epoch,...units};
  }
  m.fund('nightjar','seller',raw(80000),raw(100));
  m.fund('daybreak','peer',raw(65000),raw(100));
  snap('funded');
  m.pay('publish','nightjar','seller',1);
  m.pay('follow','daybreak','peer',1,'nightjar',1);
  m.pay('publish','daybreak','peer',1);
  snap('seller');
  m.handoff('nightjar','seller',1,'buyer');
  snap('inherited');
  assert.throws(()=>m.exit('nightjar','seller',2),/owner or epoch/);
  assert.throws(()=>m.pay('like','daybreak','peer',1,'nightjar',1,'old'),/target owner or epoch/);
  snap('unchanged');
  m.pay('like','daybreak','peer',1,'nightjar',2,'old');
  m.pay('recaw','daybreak','peer',1,'nightjar',2,'old');
  snap('laterEarnings');
  m.pay('publish','nightjar','buyer',2);
  m.unstake('nightjar','buyer',2);
  m.exit('nightjar','buyer',2);
  snap('withdrawn');
  m.unstake('daybreak','peer',1);
  m.exit('daybreak','peer',1);
  snap('closed');
  assert.equal(m.received('seller'),0n);
  assert.equal(m.received('peer'),raw(34000));
  assert.equal(m.total(),0n);
  for(const row of Object.values(saved.accounts)){
    for(const key of Object.keys(row))if(key!=='epoch')row[key]=raw(row[key]);
  }
  assert.deepEqual(actual,saved.accounts);
});

test('owner-wide exclusion, empty pool and repeat reactions preserve credit on refusal',()=>{
  const m=model();
  // Keep enough credit for a second follow so duplicate detection is exercised.
  for(const name of ['a','b'])m.fund(name,'payer',raw(80000),raw(100));
  m.fund('c','target',raw(1000),0n);
  const start=m.read('a');
  assert.throws(()=>m.pay('follow','a','payer',1,'b',1),/target owner/);
  assert.throws(()=>m.pay('follow','a','payer',1,'c',1),/no eligible stake/);
  assert.deepEqual(m.read('a'),start);
  assert.equal(m.read('c').direct,0n);
  m.fund('d','third',1n,1n);
  m.pay('follow','a','payer',1,'c',1);
  assert.throws(()=>m.pay('follow','c','target',1,'a',1),/credit/);
  assert.equal(m.read('d').rewards,raw(6000));
  assert.equal(m.read('b').rewards,0n);
  m.handoff('c','target',1,'next');
  const before=m.read('a');
  assert.throws(()=>m.pay('follow','a','payer',1,'c',2),/duplicate/);
  assert.deepEqual(m.read('a'),before);
});

test('64 recipients and a payer, weighted distributions and explicit inexact-share refusal',()=>{
  const m=model();
  m.fund('payer','payer',raw(50000),0n);
  for(let i=0;i<64;i++)m.fund('n'+i,'u'+i,1n,1n);
  m.pay('publish','payer','payer',1);
  for(let i=0;i<64;i++)assert.equal(m.read('n'+i).rewards,raw(5000)/64n);
  m.fund('big','other',64n,64n);
  m.pay('publish','payer','payer',1);
  assert.equal(m.read('big').rewards,raw(2500));
  m.unstake('n0','u0',1);
  const start=m.read('payer');
  assert.throws(()=>m.pay('publish','payer','payer',1),/requires tree replay/);
  assert.deepEqual(m.read('payer'),start);
});

test('branch conservation over small raw units, zero children and weight changes',()=>{
  assert.throws(()=>split(1n,0n,0n),/no eligible stake/);
  for(let left=0n;left<=12n;left++)for(let right=0n;right<=12n;right++){
    if(left+right===0n)continue;
    let prior,gross=0n,allocated=0n;
    for(let n=1n;n<=40n;n++){
      const {shares,next}=split(n,left,right,prior);
      assert.equal(shares[0]+shares[1],n);
      prior=next;
      gross+=n;
      allocated+=shares[0];
      assert.equal(allocated,gross*left/(left+right));
    }
  }
  const {next}=split(1n,2n,1n);
  assert.equal(next.carry,2n);
  assert.deepEqual(split(1n,1n,2n,next).shares,[0n,1n]);
});
