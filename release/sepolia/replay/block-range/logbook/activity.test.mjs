import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {example} from './rehearsal.mjs';
import {ordinary} from '../state/pieces.mjs';
import {hash,rlp,data} from '../state/trie.mjs';
import {timeline,containsTag} from './activity.mjs';

const [files,opts]=example();
const parse=v=>v.toString().trim().split('\n').map(x=>JSON.parse(x));
const encode=a=>Buffer.from(a.map(x=>JSON.stringify(x)+'\n').join(''));
function changedHeaders(start){
  // A second invented history with the same post IDs and different
  // header lineage. No contract, signing, deployment or broadcast.
  const blocks=parse(files[0]),sets=parse(files[1]);
  let parent;
  for(const b of blocks){
    const n=Number(b.number);
    if(n<start)continue;
    const row=ordinary(b);
    if(n===start)b.extraData=row[12]=row[12]==='0x42'?'0x11':'0x42';
    else b.parentHash=row[0]=parent;
    parent=b.hash=hash(rlp(row.map(s=>data(s))));
    for(const tx of sets.flat())if(Number(tx.blockNumber)===n){
      tx.blockHash=parent;
      for(const log of tx.logs)if(Object.hasOwn(log,'blockHash'))log.blockHash=parent;
    }
  }
  return [[encode(blocks),encode(sets),files[2]],{...opts,tip:parent}];
}

test('rebuilds a public like and its original recipient across a later transfer',()=>{
  const early=timeline(files,opts,8),before=timeline(files,opts,11),after=timeline(files,opts);
  assert.deepEqual(early.byName('mist').incoming,[]);
  const a=before.byName('mist'),b=after.byName('mist');
  assert.notEqual(a.holderAtView,b.holderAtView);
  assert.deepEqual(a.incoming,b.incoming);
  const [like]=b.incoming;
  assert.equal(like.kind,'like');assert.equal(like.height,9);assert.equal(like.receiptIndex,0);
  assert.equal(like.recipientHolder,a.holderAtView);
  assert.equal(like.recipientEpoch,a.epochAtView);
  assert.equal(like.direct,String(1600n*10n**18n));assert.equal(b.earnedDirect,like.direct);
  assert.equal(like.actor,after.byName('fern').token);
  assert.equal(after.byName('fern').outgoing[0].post,like.post);
  assert.equal(b.posts[0].Writer,a.holderAtView);
  assert.equal(b.posts[0].holderAtView,b.holderAtView);
  assert.equal(b.posts[0].likes,1);assert.equal(b.posts[0].reCAWs,0);
  assert.equal(after.summary.failedThroughPoint,1);
  assert.equal(b.incoming.length,1);assert.equal(b.outgoing.length,1);
  assert.notEqual(after.byName('fern').outgoing[1].receiptIndex,b.outgoing[0].receiptIndex);
  assert.equal(after.summary.actionsCreditingDifferentHolderThanWriter,0);
});

test('an exact name, multilingual text and complete tags are local presentation choices',()=>{
  const t=timeline(files,opts);
  assert.deepEqual(t.find('@mist'),t.find('ＶＡＬＬＥＹ'));
  assert.deepEqual(t.find('@fern'),t.find('دریچه'));
  assert.equal(t.find('灯')[0].ID,t.find('@mist')[0].ID);
  assert.equal(t.find('灯')[0].Sequence,1);
  assert.deepEqual(t.find('#valley'),[]);
  assert(containsTag('fall #CAW, #灯 / #پرنده', '#caw'));
  assert(containsTag('fall #CAW, #灯 / #پرنده', '#灯'));
  assert(containsTag('fall #CAW, #灯 / #پرنده', '#پرنده'));
  assert(!containsTag('word#caw #caw2 #cawe', '#caw'));
  assert.throws(()=>t.find('#ca w'));
  assert.throws(()=>t.find('a'.repeat(2049)));
  assert.throws(()=>t.byName('unknown'));
  assert.deepEqual(t.find('@unknown'),[]);
  assert.throws(()=>t.byName('MIST'));
  assert.equal(t.summary.privateMessaging,false);
  assert.equal(t.summary.submissionEnabled,false);
});

test('a saved reference follows the original publication only while its block survives',()=>{
  const t=timeline(files,opts),p=t.find('valley')[0],ref=t.bookmark(p.ID);
  assert(!ref.includes(p.Body)&&!ref.includes(p.Writer)&&!ref.includes('mist'));
  assert.deepEqual(t.resolveBookmark(ref),{available:true,post:p});
  assert.equal(timeline(files,opts,7).resolveBookmark(ref).available,false);
  const [branch,pins]=changedHeaders(8);
  assert.throws(()=>timeline(branch,opts));
  const b=timeline(branch,pins);
  assert.equal(b.find('valley')[0].ID,p.ID);
  assert.deepEqual(b.resolveBookmark(ref),{available:false});
  assert.equal(timeline(...changedHeaders(9)).resolveBookmark(ref).available,true);
  assert.equal(t.resolveBookmark(ref.replace(opts.binding,'a'.repeat(64))).available,false);
  assert.throws(()=>t.resolveBookmark(ref+'/extra'));
  assert.throws(()=>t.bookmark('0x'+'0'.repeat(64)));
});

test('repeat archive rows do not multiply alerts and a missing or changed receipt never becomes a feed',()=>{
  const t=timeline([...files,...files],opts);
  assert.equal(t.byName('mist').incoming.length,1);
  assert.equal(t.summary.counts.like,1);
  const sets=parse(files[1]);
  const changed=sets.find(s=>Number(s[0]?.blockNumber)===9);
  changed[0].logs.pop();
  assert.throws(()=>timeline([files[0],encode(sets),files[2]],opts));
  assert.throws(()=>timeline([files[0],files[2]],opts,8));
  assert.throws(()=>timeline(files,{...opts,binding:'0'.repeat(64)}));
  const copy=t.byName('mist');
  copy.incoming[0].direct='0';copy.posts[0].Writer='modified';
  assert.notEqual(t.byName('mist').incoming[0].direct,'0');
  assert.notEqual(t.find('@mist')[0].Writer,'modified');
});

test('local queries are read from standard input. Failure leaks no query or partial result',()=>{
  const path=v=>fileURLToPath(new URL(v,import.meta.url));
  const run=(mode,q,...extra)=>spawnSync(process.execPath,[path('activity.mjs'),mode,'12','12',opts.tip,
    opts.binding,...['blocks','receipts','proofs'].map(k=>path('example/'+k+'.ndjson')),...extra],
    {input:q,timeout:10000,encoding:'utf8',env:{}});
  const brief=run('summary','');
  assert.equal(brief.status,0);assert(!/mist|fern|valley|0x/.test(brief.stdout));
  const found=JSON.parse(run('find','@mist\n').stdout).localResult[0];
  const link=JSON.parse(run('save',found.ID).stdout).localResult;
  assert.equal(JSON.parse(run('open',link).stdout).localResult.post.ID,found.ID);
  for(const r of [run('activity','unknown123'),run('find','two\nlines'),run('activity','mist','extra'),
    run('open','wrong'),run('find','x'.repeat(2054)),run('activity',Buffer.of(0xff))]){
    assert.equal(r.status,2);assert.equal(r.stdout,'');
    assert.match(r.stderr,/^INCOMPLETE/);assert(!/unknown123|mist|fern|two|wrong|xx/.test(r.stderr));
  }
});
