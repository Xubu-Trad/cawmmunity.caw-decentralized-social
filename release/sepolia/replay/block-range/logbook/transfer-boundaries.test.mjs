import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,bytes,encode} from './range-reader.mjs';
import {successive} from './photo-example.mjs';
import {observation,prepare} from './transfer-boundaries.mjs';

const examples=new Map();
function stop(n,branch='a'){
  const key=n+branch;
  if(!examples.has(key))examples.set(key,successive(n,branch));
  return examples.get(key);
}
function watch({settings,held,round,reference}){
  const [,headers,,programs]=held;
  const tip=JSON.parse(headers.toString().trim().split('\n').at(-1)).hash.slice(2);
  const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
  return {settings,tip,round,reference,headers,programs,seal};
}
function trial(n=17,branch='a',start=11){
  const end=stop(n,branch),card=observation(watch(stop(start)),watch(end));
  return {card,outside:bytes(card),original:end.seal,retained:bytes(end.seal),ordinary:end.held};
}
function earlier(keys){
  return new Map(keys.map(n=>[n,stop(n).held[4]]));
}
function repack(b){
  return Buffer.concat(b.toString().trim().split('\n').reverse().map((line,i)=>
    encode({id:i+81,jsonrpc:'2.0',result:JSON.parse(line)})));
}
const challenge='c'.repeat(64);

test('derive both sides of each handoff from receipts before choosing an account',()=>{
  const input=trial(),p=prepare(input);
  assert.deepEqual(p.required,[11,12,15,16]);
  const files=earlier(p.required);
  const card=p.inventory(files);
  const restored=p.restore(files,card,bytes(card));
  const {summary:s}=restored;
  assert.equal(s.names,2);
  assert.equal(s.posts,3);
  assert.equal(s.receipts,24);
  assert.equal(s.positiveFiveComponentTransfers,2);
  assert.deepEqual(s.heights,[11,12,15,16,17]);
  assert.deepEqual(s.checkedSlots,[36,36,39,39,39]);
  for(const flag of ['selectorToProvider','transactionReplay','transactionAssociation',
    'originAuthenticated','preOutageCustodyProved','independentCustody','builderOutageProved',
    'eligibleForWitness','signingEnabled','publicFinality','release'])assert.equal(s[flag],false);
  assert.doesNotMatch(JSON.stringify(s),/mist|fern|0x/i);
  const {view:v}=restored.page(()=>'mist');
  assert.deepEqual(v.checkpoints.map(a=>a.epoch),['1','2','2','3','3']);
  for(const i of [0,2]){
    const before=v.checkpoints[i],after=v.checkpoints[i+1];
    assert.notEqual(before.owner,after.owner);
    for(const field of ['credit','stake','direct','rewards','pending']){
      assert.equal(before[field],after[field]);
      assert.ok(BigInt(after[field])>0n);
    }
  }
  assert.equal(v.owner,v.checkpoints[4].owner);
  assert.ok(v.posts.some(post=>post.originalWriter===v.checkpoints[0].owner&&post.currentHolder===v.owner));
  assert.ok(v.actions.some(row=>row.recipientAtAction===v.checkpoints[1].owner&&row.recipientNow===v.owner));
  assert.throws(()=>restored.page(()=>'fern'));
  assert.throws(()=>restored.page(()=>'missing'));
  assert.throws(()=>p.state(17));
  assert.throws(()=>p.state(13));
});

test('a terminal transfer reuses the terminal proof only once',()=>{
  const input=trial(12),p=prepare(input);
  assert.deepEqual(p.required,[11]);
  const paths=earlier(p.required),receipt=p.inventory(paths);
  const a=p.restore(paths,receipt,bytes(receipt));
  assert.deepEqual(a.summary.heights,[11,12]);
  assert.deepEqual(a.summary.checkedSlots,[36,36]);
});

test('reject an older whole set under the later retained pin and a same-height fork',()=>{
  const early=trial(14),late=trial(),fork=trial(17,'b');
  // A genuine earlier archive IS valid under its own genuine old observation.
  assert.deepEqual(prepare(early).required,[11,12]);
  assert.deepEqual(prepare(fork).required,[11,12,15,16]);
  assert.throws(()=>prepare({...early,outside:late.outside}));
  assert.throws(()=>prepare({...early,card:late.card,outside:late.outside}));
  assert.throws(()=>prepare({...fork,card:late.card,outside:late.outside}));
  assert.throws(()=>prepare({...late,retained:early.retained}));
  assert.throws(()=>prepare(trial(17,'a',12)));
  assert.throws(()=>observation(watch(stop(16,'b')),watch(stop(17))));
  assert.throws(()=>observation(watch(stop(14)),watch(stop(14))));
  const card=JSON.parse(late.card);
  card.first[1]='e'.repeat(64);
  const raw=encode(card);
  assert.throws(()=>prepare({...late,card:raw,outside:bytes(raw)}));
  assert.throws(()=>prepare({...late,ordinary:late.ordinary.slice(0,-1)}));
});

test('one missing, reused, forked or malformed proof disqualifies even an unrelated selection',()=>{
  const p=prepare(trial()),files=earlier(p.required);
  const card=p.inventory(files);
  for(const n of p.required){
    const broken=new Map(files);broken.delete(n);
    assert.throws(()=>p.restore(broken,card,bytes(card)));
    const lines=files.get(n).toString().trim().split('\n');
    for(const value of [Buffer.from(lines.slice(1).join('\n')),Buffer.from([...lines,lines[0]].join('\n')),
      Buffer.from('{"jsonrpc":"2.0","error":{},"result":[]}\n'),Buffer.of(255),stop(17).held[4]]){
      broken.set(n,value);
      assert.throws(()=>p.inventory(broken));
    }
  }
  assert.throws(()=>p.inventory(new Map(files).set(16,stop(16,'b').held[4])));
  assert.throws(()=>p.inventory(new Map(files).set(17,stop(17).held[4])));
  assert.throws(()=>p.restore(files,card,challenge));
});

test('holder receipts cover original bytes, challenged comparison covers account histories',()=>{
  const input=trial(),p=prepare(input),a=earlier(p.required);
  const b=new Map([...a].map(([n,file])=>[n,repack(file)]));
  const aReceipt=p.inventory(a),bReceipt=p.inventory(b);
  assert.ok(!aReceipt.equals(bReceipt));
  assert.throws(()=>p.restore(b,aReceipt,bytes(aReceipt)));
  const left=p.restore(a,aReceipt,bytes(aReceipt)),right=p.restore(b,bReceipt,bytes(bReceipt));
  assert.equal(left.compare(challenge),right.compare(challenge));
  assert.notEqual(left.compare(challenge),left.compare('b'.repeat(64)));
  assert.throws(()=>left.compare(input.outside));
  assert.throws(()=>left.compare(bytes(aReceipt)));
  assert.throws(()=>left.compare('0'.repeat(64)));
});
