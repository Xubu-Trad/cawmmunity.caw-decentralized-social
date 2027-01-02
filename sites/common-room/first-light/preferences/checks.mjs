// node sites/common-room/first-light/preferences/checks.mjs <paired output> [17.4.19 baseline]
// Or: node checks.mjs --client <directory containing exactly the five retained inputs>
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {client,verified} from './pins.mjs';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {choices} from './policy.mjs';
import {lesson} from './lesson.mjs';
import {files,update} from './patch.mjs';
import {source} from './tools.mjs';

const [, ,root,original,...other]=process.argv;
assert(root&&!other.length);
const read=path=>readFileSync(path,'utf8');
const paths=(p,host,name)=>resolve(p,'cawmmunity.'+host,'public',name);
const retained=root==='--client';
assert(!retained||original,'expected directory of five released files');
const info=retained?null:JSON.parse(read(resolve(root,'build.json')));
// Check both hashes in memory. Never import a script by a public path or
// re-open it after validation. Only the pinned practice ledger runs here.
const scripts=client(retained?original:paths(root,'tech',''),retained);
const local={exports:{}};
compileFunction(scripts.get('practice.js'),['module'])(local);
const M=local.exports;
const units=n=>BigInt(n)*M.unit;
const list=lesson(M.unit);
const labels=JSON.parse(source('labels.json')),codes=Object.keys(labels);
const at=stop=>M.replay(list.slice(0,stop));

test('the five exact client files match the review and a same-length change stops',()=>{
  assert.equal(scripts.size,5);
  for(const [name,body] of scripts){
    const input=Buffer.from(body);
    input[0]^=1;
    assert.throws(()=>verified(name,'preview',input),/digest/);
  }
});
if(!retained)test('the packaged pair is marked local and the two facades contain identical controls',()=>{
  assert.equal(info.previewOnly,true);
  assert.match(info.after,/Local alpha preview$/);
  for(const f of files){
    const text=read(paths(root,'tech',f));
    assert.equal(text,read(paths(root,'codes',f)));
    assert.equal(createHash('sha256').update(text).digest('hex'),info.builds.tech.files[f]);
  }
});
if(!retained&&original)test('nothing beyond two page shells per host and five client files changes',()=>{
  const before=JSON.parse(read(resolve(original,'build.json')));
  assert.equal(before.after,'Reading 17.4.19 · First Light · 41c42b34b2 · 2026-12-31');
  for(const host of ['tech','codes']){
    const current=info.builds[host],old=before.builds[host];
    assert.equal(current.journal,old.journal);
    assert.deepEqual(Object.keys(current.files),Object.keys(old.files));
    const changed=Object.keys(current.files).filter(f=>current.files[f]!==old.files[f]);
    assert.deepEqual(changed,[...files,'index.html',host==='tech'?'codes.html':'tech.html'].sort());
    for(const f of files)
      assert.equal(update(f,read(paths(original,host,f))),read(paths(root,host,f)));
  }
});

test('five snapshots agree with the published offline and Anvil comparison in integer units',()=>{
  for(const [stop,owner,period,...cells] of [
    [9,'A',1,51900,100,1600,5400,5400],
    [10,'B',2,51900,100,1600,5400,5400],
    [14,'B',2,45900,100,3600,7400,2000],
    [16,'C',3,45900,100,3600,7400,2000],
    [17,'C',3,75900,100,27600,13400,8000]
  ]){
    const a=at(stop).accounts[0];
    assert.deepEqual([a.owner,a.epoch,a.credit,a.stake,a.direct,a.rewards,a.pending],
      [owner,period,...cells.map(units)]);
  }
});
test('actor, original writer, name credited, holder at payment and final holder stay distinct',()=>{
  const {accounts,journal,posts}=at(17),recaw=journal[13];
  assert.deepEqual([recaw.actor,recaw.writer,recaw.writerPeriod,recaw.recipient,recaw.recipientOwner,
    recaw.recipientPeriod,accounts[0].owner,accounts[0].epoch],['C','A',1,'lark','B',2,'C',3]);
  assert.equal(posts[0].writer,'A');
  assert.equal(journal[16].writer,null);
  for(const row of journal){
    if(row.pool)assert.equal(row.debitFrom-row.credit,row.total);
    else assert.equal(row.debitFrom,null);
  }
  assert.deepEqual(journal.filter(row=>row.pool).map(r=>[r.kind,r.total,r.direct,r.pool]),
    [['publish',5000,0,5000],['publish',5000,0,5000],['like',2000,1600,400],
     ['publish',5000,0,5000],['recaw',4000,2000,2000],['follow',30000,24000,6000]]
    .map(([k,...nums])=>[k,...nums.map(units)]));
});
test('handoff receipts retain then-current credit. Earlier gains are never added twice',()=>{
  for(const stop of [10,16]){
    const a=at(stop-1).accounts[0],entry=at(17).journal[stop-1];
    assert.deepEqual([entry.period,entry.credit,entry.stake,entry.earnedDirect,entry.earnedStake,entry.pending],
      [a.epoch+1,a.credit,a.stake,a.direct,a.rewards,a.pending]);
    assert.equal(at(stop).balances[entry.actor],at(stop-1).balances[entry.actor]);
    assert.equal(at(stop).balances[entry.owner],at(stop-1).balances[entry.owner]);
  }
  assert.equal(at(17).balances.B-at(10).balances.B,units(5000));
  assert.equal(at(17).journal[0].total,units(6000000000));
  const withdraw=n=>['withdraw','C','lark',3,String(n)];
  assert.throws(()=>M.replay([...list,withdraw(units(75900)+1n)]),/insufficient/);
  const final=M.replay([...list,withdraw(units(75900)),['unstake','C','lark',3,String(units(100))],withdraw(units(100))]);
  assert.deepEqual([final.accounts[0].credit,final.accounts[0].stake],[0n,0n]);
  assert.equal(final.balances.C-at(17).balances.C,units(76000));
});
test('stale senders, stale destinations and injected snapshots stop before display',()=>{
  assert.throws(()=>M.replay([...list,['withdraw','B','lark',2,'1']]),/owner/);
  assert.throws(()=>M.replay([...list.slice(0,13),['recaw','C','fern',1,[1,1]]]),/owner/);
  const saved=M.encode(list);
  assert.deepEqual(M.replay(M.decode(saved)),at(17));
  assert.throws(()=>M.decode(saved.replace('"lark",0,null','"lark",0,{"credit":"1"}')));
  assert.throws(()=>M.decode(saved.replace('"lark",0,null','"lark",0,null,1')));
  assert.deepEqual(Object.keys(JSON.parse(saved)[1][0]),['0','1','2','3','4']);
  const {realFunds,signing,network,verified,burnDestination}=at(17);
  assert.deepEqual([realFunds,signing,network,verified,burnDestination],[false,false,null,false,null]);
});
test('only approved codes and two override modes can persist',()=>{
  const store=new Map([['pairMode.1','ja/en/auto/x,script/en/auto,__proto__/es/auto,ja/en/maybe,en/en/auto']]);
  const open=()=>choices(codes,k=>store.get(k),(k,v)=>store.set(k,v));
  const prefs=open();
  assert.equal(prefs.has('en'),false);
  assert.equal(prefs.set('ja','ja','auto'),false);
  assert.equal(prefs.set('unknown','en','original'),false);
  assert.equal(prefs.set('en','ja','other'),false);
  assert(prefs.set('ja','en','original'));assert(prefs.set('es','en','auto'));
  assert.deepEqual([...store],[['pairMode.1','es/en/auto,ja/en/original']]);
  const saved=open();
  assert.equal(saved.auto('ja','en',true),false);
  assert.equal(saved.auto('es','en',false),true);
  assert.equal(saved.auto('','en',true),false);
  assert.equal(saved.auto('ja','fa',true),true);
  assert(saved.set('ja','en','default'));assert(saved.set('es','en','default'));
  assert.equal(open().has('en'),false);
});
test('storage unavailable keeps one tab functional without sharing its choices',()=>{
  const open=()=>choices(codes,()=>null,()=>{});
  const tab=open();assert.equal(tab.set('ja','en','auto'),false);
  assert.equal(tab.auto('ja','en',false),true);
  assert.equal(open().auto('ja','en',false),false);
});
test('all 29 language controls round-trip without mixing directions',()=>{
  assert.equal(codes.length,29);
  let raw;
  const open=()=>choices(codes,()=>raw,(_,text)=>{raw=text});
  const prefs=open();
  for(const x of codes)for(const y of codes)if(x!==y)assert(prefs.set(x,y,'original'));
  assert(raw.length<24576);
  const saved=open();
  for(const x of codes)for(const y of codes)assert.equal(saved.get(x,y),x===y?'default':'original');
  assert.equal(saved.set('fa','en','auto'),true);
  assert.equal(saved.get('en','fa'),'original');
});

test('original text, holder movement and example-end labels have their own meanings',()=>{
  for(const row of Object.values(labels))assert.equal(row.length,10);
  assert.deepEqual(labels.ja.slice(6),['原文のまま','この例の最後の所有者','所有者の移動','計算例を見る']);
  const wallet=scripts.get('wallet.js'),room=scripts.get('room.js');
  assert(room.includes("new Option(captionFor('original'),'original')"));
  assert(wallet.includes("example?captionFor('endHolder'):t('currentOwner')"));
  assert(wallet.includes('showReceipt(event,final,prior,true)'));
  assert(wallet.includes("captionFor('move'),change(who(item.actor),who(item.owner))"));
  const helper=source('receipt.js').split('const ordinal=')[1].split('function payment')[0];
  const display=compileFunction('const ordinal='+helper+';return {ordinal,periodText}',['ui','captionFor']);
  for(const language of codes){
    const {ordinal,periodText}=display({language},()=>labels[language][0]);
    for(let i=1;i<4;i++){
      assert.equal(ordinal(i),language==='ja'?'第'+i+'期':String(i));
      assert.equal(periodText(i),language==='ja'?'第'+i+'期':labels[language][0]+'\u00a0'+i);
    }
  }
});
