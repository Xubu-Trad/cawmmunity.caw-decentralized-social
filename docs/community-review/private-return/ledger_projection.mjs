// Pipe-only bridge to the frozen ordinary reader. Never display accounts,
// linkable fingerprints, private data, file paths, errors or partial views.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fstatSync, readSync, writeSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

function take(n) {
  assert(Number.isSafeInteger(n) && n>0 && n<=8*1024*1024);
  const b=Buffer.alloc(n);
  for(let i=0;i<n;){
    let r;
    try{r=readSync(0,b,i,n-i,null)}catch(e){if(e.code==='EINTR')continue;throw e}
    assert(r>0);
    i+=r;
  }
  return b;
}
function part(max){
  const n=take(4).readUInt32BE(0);
  assert(n<=max);
  return take(n);
}
const sorted=entries=>[...entries].sort(([a],[b])=>a===b?0:a<b?-1:1);
const digest=b=>createHash('sha256').update(b).digest('hex');
const heights=[20,21,23,24,27,28,30];

function projection(history){
  const {views,changes,events}=history;
  const end=views.get(30);
  assert(end.records.size===2&&end.receipts===30&&end.posts===4);
  const at=token=>token===null?null:end.records.get(token).owner;
  const states=heights.map(n=>{
    const s=views.get(n);
    const accounts=sorted(s.records).map(([id,a])=>[id,a.owner,a.Epoch,a.Credit,
      a.Stake,a.Direct,a.Rewards,a.Pending,a.posts?.length??0]);
    return [n,s.receipts,s.reverted,s.applied,s.moves,s.deposited,s.withdrawn,
      s.surplus,s.issued,s.walletTokens,s.pool.totalCredit,s.pool.totalStaked,s.pool.escrow,
      sorted(s.holders).map(([id,v])=>[id,String(v)]),accounts];
  });
  const transfers=end.transfers.map(t=>[t.Block,t.ID,t.From,t.To]);
  const edges=changes.map(m=>[m.height,m.index,m.token,m.from,m.to,m.epoch,m.credit,
    m.stake,m.direct,m.rewards,m.pending,m.posts,m.funded,m.writerAtPriorEpoch]);
  const posts=[...end.records.values()].flatMap(a=>(a.posts??[]).map(p=>[
    p.Sequence,p.Block,p.ID,a.tokenId,p.Writer,p.Epoch,digest(Buffer.from(p.Body)),at(a.tokenId)
  ])).sort(([a],[b])=>a-b);
  const actions=events.map(e=>[e.height,e.receiptIndex,e.kind,e.actor,e.actorHolder,e.actorEpoch,
    e.post,e.recipient,e.recipientHolder,e.recipientEpoch,e.charge,e.direct,e.pool,
    at(e.actor),at(e.recipient)]);
  return ['caw/private-ledger/1',states,transfers,edges,posts,actions];
}

try{
  assert(process.platform==='linux'&&process.argv.length===3);
  for(const fd of [0,1]){
    const fdInfo=fstatSync(fd);
    assert(fdInfo.isSocket()||fdInfo.isFIFO());
  }
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const dir=resolve(process.argv[2],'release/sepolia/replay/block-range/logbook');
  const load=n=>import(pathToFileURL(resolve(dir,n+'.mjs')).href);
  const {rangeAtStops}=await load('recover'),{limits}=await load('range-reader');
  const salt=take(32),raw=part(4096);
  const ordinary=[0,1,2].map(()=>part(8<<20));
  assert.equal(readSync(0,Buffer.alloc(1),0,1,null),0);
  const card=JSON.parse(raw.toString('utf8'));
  const policy=limits('30',card.origin.slice(2),card.roles);
  assert.equal(card.last[0],30);
  const history=rangeAtStops(ordinary,{...policy,tip:'0x'+card.last[1]},heights);
  const report=Buffer.from(JSON.stringify(projection(history)));
  assert(report.length<=262144);
  const comparison=createHash('sha256').update(salt).update(report).digest();
  assert.equal(writeSync(1,comparison),32);
}catch{process.exitCode=2}
