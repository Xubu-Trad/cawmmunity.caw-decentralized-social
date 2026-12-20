// Public coverage of the receiving side only. The invented captures have
// no executable transaction bytes. Never relabel these as mined history.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {sample} from '../logbook/adopt-fixture.mjs';
import {recover,unpack} from '../logbook/recover.mjs';
import {timeline} from '../logbook/activity.mjs';
import {checkPrefix,comparison} from './rebuild.mjs';
import {run} from './proof-repair.mjs';

const {files,options,table}=sample(process.env.CAW_INVENTED_LATER||null);
const ledger=recover(files,options);
const {blocks,batches}=unpack(files,options.end);
const pins=point=>({...options,point});
const second=process.env.CAW_INVENTED_COMPARISON?
  JSON.parse(readFileSync(process.env.CAW_INVENTED_COMPARISON)):null;
if(second)test('the independent Python receipt reader agrees at every invented point',()=>{
  assert.equal(second.scope,'INVENTED_RECEIPT_COMPARISON');
  assert.equal(second.transactionsExecuted,false);
  assert.deepEqual(Object.keys(second.checked).map(Number),options.points);
  for(const h of options.points)assert.equal(second.checked[h],comparison(h,ledger.views.get(h)));
});
function packet(point,change=()=>{}){
  const frame=JSON.parse(table(point));frame[4]=[];
  const rows=Array.from({length:point},(_,i)=>{
    const h=blocks.get(i+1)[0];
    return [{...h,transactions:[]},structuredClone(batches.get(i+1)?.[0]??[])];
  });
  const set=['caw/local-rebuild/1',frame,rows,second?.checked[point]??comparison(point,ledger.views.get(point))];
  change(set);
  return Buffer.from(JSON.stringify(set));
}

for(const point of options.points)test('reopen all names and read privately at '+point,()=>{
  const input=packet(point),scope=pins(point);
  const totals=checkPrefix(input,scope);
  const book=ledger.views.get(point);
  assert.equal(totals.names,book.records.size);
  assert.equal(totals.receipts,book.receipts);
  assert.equal(totals.counts.publish,book.posts);
  assert(totals.matchedStoragePaths>0&&totals.allBalancesMatched&&totals.writerAndPostHistoryMatched);
  assert(!/0x|mist|fern|localSelection|Body|earnedDirect|holderAtView/.test(JSON.stringify(totals)));
  const view=timeline(files,options,point);
  for(const name of ['mist','fern']){
    const {localSelection,...summary}=checkPrefix(input,scope,name);
    assert.deepEqual(localSelection.activity,view.byName(name));
    assert.deepEqual(summary,totals);
    assert.deepEqual(localSelection.transfers,book.transfers.filter(t=>t.ID===localSelection.activity.token));
    assert.deepEqual(localSelection.pool,book.pool);
  }
});

test('a transfer preserves the publication and moves the account to a different holder',()=>{
  const read=n=>checkPrefix(packet(n),pins(n),'mist').localSelection.activity;
  const older=read(11),newer=read(12);
  assert.notEqual(older.holderAtView,newer.holderAtView);
  assert.equal(BigInt(older.epochAtView)+1n,BigInt(newer.epochAtView));
  const original=older.posts.find(p=>p.token===older.token);
  const kept=newer.posts.find(p=>p.ID===original.ID);
  assert.equal(original.Writer,older.holderAtView);
  assert.equal(kept.Writer,original.Writer);
  assert.equal(kept.holderAtView,newer.holderAtView);
  assert.equal(kept.Body,original.Body);
  assert.equal(newer.credit,older.credit);
  assert.equal(newer.stake,older.stake);
  assert.equal(newer.earnedDirect,older.earnedDirect);
});

test('a supplied history cannot be run as an incoming command or substituted for mined records',()=>{
  assert.throws(()=>run(['--rebuild','not-a-directory','12','12',options.tip,options.binding]),/arguments/);
  assert.throws(()=>checkPrefix(packet(12),pins(12),'unknown'));
  assert.throws(()=>checkPrefix(packet(12),pins(12),'mist\nfern'));
  assert.throws(()=>checkPrefix(Buffer.alloc((8<<20)+1),pins(12)),/pipe/);
  assert.throws(()=>checkPrefix(Buffer.from('{}'),pins(12)));
  assert.throws(()=>checkPrefix(Buffer.from([0xff]),pins(12)));
});

test('cross-height and branch splices fail before releasing a summary',()=>{
  const point=12;
  for(const change of [
    a=>a[2].pop(),
    a=>a[2].reverse(),
    a=>a[2][11][1].pop(),
    a=>a[2][0][0].transactions.push('not-a-transaction'),
    a=>a[2][0][1].push(a[2][0][1][0]),
    a=>a[1][2].pop(),
    a=>a[1][4].push('unwanted'),
    a=>a[1][1].at(-1)[0]='0x'+'88'.repeat(32),
    a=>a[1][3][1][2].pop(),
    a=>a[3]=comparison(11,ledger.views.get(11))
  ])assert.throws(()=>checkPrefix(packet(point,change),pins(point),'mist'));
  assert.throws(()=>checkPrefix(packet(11),pins(12)));
  assert.throws(()=>checkPrefix(packet(12),{...pins(12),binding:'0'.repeat(64)}));
});

test('disagreements in balances, author, post text or custody deliberately withhold everything',()=>{
  for(const change of [
    row=>row.owner='0x'+'08'.repeat(20),
    row=>row.Credit='1',
    row=>row.Pending='7',
    row=>row.Direct='13',
    row=>row.posts[0].Body+='!',
    row=>row.posts[0].Writer='0x'+'02'.repeat(20)
  ]){
    const alt=structuredClone(ledger.views.get(12));
    change([...alt.records.values()].find(r=>r.posts));
    assert.throws(()=>checkPrefix(packet(12,a=>a[3]=comparison(12,alt)),pins(12)),/attribution/);
  }
});

if(options.end===14)test('same name and block number from the other invented branch cannot fill the gap',()=>{
  const earlier=sample();
  const first=recover(earlier.files,earlier.options);
  for(const h of [11,12]){
    const a=first.views.get(h),b=ledger.views.get(h);
    assert.deepEqual([...a.records.keys()].sort(),[...b.records.keys()].sort());
    assert.notEqual(a.head,b.head);
    const request=pins(h);
    assert.throws(()=>checkPrefix(packet(h,x=>x[3]=comparison(h,a)),request,'mist'),/attribution/);
    const otherFrame=JSON.parse(earlier.table(h));
    otherFrame[4]=[];
    assert.throws(()=>checkPrefix(packet(h,x=>x[1]=otherFrame),request,'mist'));
  }
  const firstHolder=timeline(earlier.files,earlier.options,12).byName('mist').holderAtView;
  assert.notEqual(firstHolder,timeline(files,options,12).byName('mist').holderAtView);
});
