// Only open new synthetic files from practice.sh. No network or signer.
// Keep assertions off identifiers and messages in the console on failure.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join, isAbsolute} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';

const [book,home]=process.argv.slice(2);
assert.equal(process.argv.length,4);
assert.ok(isAbsolute(home)&&isAbsolute(book));
assert.ok(Object.values(networkInterfaces()).flat().every(i=>i.internal));
const {reopenTransfers}=await import(pathToFileURL(join(book,'transfer-station.mjs')).href);
const select=()=>readFileSync(join(home,'source','fiction'),'utf8').trim();
const money=n=>String(BigInt(n)*10n**18n);
const result=[];
for(const copy of ['first','second']){
  const dir=join(home,copy);
  const held=[join(home,'card'),join(home,'card.sha'),...['work/ordinary','original','original.sha','side','inventory','inventory.sha'].map(n=>join(dir,n))];
  const {result:recovered}=reopenTransfers(held);
  const {summary}=recovered;
  const {view:v}=recovered.page(select);
  assert.deepEqual([v.blocks,v.receipts,v.reverted,v.posts.length,v.changes.length,summary.names,summary.positiveFiveComponentTransfers],[26,26,1,3,2,2,2]);
  assert.deepEqual(summary.heights,[19,20,23,24,26]);
  assert.deepEqual(summary.checkedSlots,[37,37,40,40,40]);
  for(const key of ['independentCustody','eligibleForWitness','selectorToProvider','transactionAssociation','transactionReplay','preOutageCustodyProved','publicFinality','release','signingEnabled','builderOutageProved','originAuthenticated'])assert.equal(summary[key],false,key);
  const [last,first]=v.changes;
  assert.ok(first.height===20&&last.height===24&&first.to===last.from&&last.to===v.owner);
  assert.equal(new Set([first.from,first.to,last.to]).size,3);
  const [second,other,original]=v.posts;
  assert.ok(original.originalWriter===first.from && second.originalWriter===first.to);
  assert.ok(original.currentHolder===last.to && second.currentHolder===last.to && other.currentHolder!==last.to);
  assert.deepEqual(v.posts.map(x=>[x.height,x.writerPeriod,x.currentPeriod]),[[22,'2','3'],[18,'1','1'],[17,'1','3']]);
  assert.ok(original.body==='The first writer kept a paper map.'&&other.body==='I found the crossing.'&&second.body==='The second writer left the lamp on.');
  const payment=(height,kind,then,now,charge,direct)=>{
    const row=v.actions.find(x=>x.height===height);
    assert.ok(row&&row.kind===kind&&row.recipientAtAction===then&&row.recipientNow===now);
    assert.deepEqual([row.charge,row.direct,row.pool],[charge,direct,charge-direct].map(money));
  };
  payment(19,'like',first.from,last.to,2000,1600);
  payment(21,'recaw',first.to,last.to,4000,2000);
  payment(23,'follow',first.to,last.to,30000,24000);
  payment(26,'like',other.originalWriter,other.currentHolder,2000,1600);
  assert.ok(v.actions.length===6&&v.actions.every(row=>row.height!==25));
  const fields=v.checkpoints.map(x=>[x.height,Number(x.epoch),x.credit,x.stake,x.direct,x.rewards,x.pending]);
  const balances=[[19,1,192000,10000,1600,5400,5400],[20,2,192000,10000,1600,5400,5400],
    [23,2,221000,10000,27600,13400,6000],[24,3,221000,10000,27600,13400,6000],[26,3,219000,10000,27600,13400,0]];
  assert.deepEqual(fields,balances.map(([h,e,...amounts])=>[h,e,...amounts.map(money)]));
  assert.throws(()=>recovered.page(()=>'voidname'));
  result.push(JSON.stringify(v));
}
assert.ok(result[0]===result[1]);
console.log('Both copies match the exact receipt history, writer, recipient periods and five balance fields. Local practice only.');
