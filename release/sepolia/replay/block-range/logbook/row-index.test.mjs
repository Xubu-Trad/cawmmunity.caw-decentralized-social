import test from 'node:test';
import assert from 'node:assert/strict';
import {bytes,digest,encode,names,rebuild} from './range-reader.mjs';
import {photoExample} from './photo-example.mjs';
import {reversed} from './photo-setup.mjs';
import {plan,index,repair,layoutFor} from './row-index.mjs';

const data=photoExample(),one=data.held,other=reversed(one);
const parse=raw=>JSON.parse(raw.toString('utf8'));
const lines=raw=>raw.toString('utf8').trimEnd().split('\n');
const open=parts=>rebuild(parts,data.settings,data.round,data.reference);
function saved(tmp){
  const receipt=encode(open(tmp).receipt);
  const source=plan(receipt,bytes(receipt)),layout=index(source,tmp),pin=bytes(layout);
  return (left,right)=>repair(source,layout,pin,left,right);
}
const alternate=(buf,right)=>{
  const rows=lines(buf);
  const subset=rows.filter((_,i)=>(i%2===0)===right);
  return subset.length?Buffer.from(subset.join('\n')+'\n'):null;
};
function originalSubset(parts,pick){
  return parts.map((b,i)=>{
    const list=lines(b).filter((_,j)=>pick(i,j));
    return list.length?Buffer.from(list.join('\n')+'\n'):null;
  });
}
const key=plan(data.seal,bytes(data.seal)),layout=index(key,one),pin=bytes(layout);
const restore=(a,b)=>repair(key,layout,pin,a,b);
const none=one.map(()=>null);

test('two incomplete copies with different order and RPC wrapping restore the same private bytes',()=>{
  const left=originalSubset(one,(i,j)=>(i+j)%2===0);
  const opposite=originalSubset(one,(i,j)=>(i+j)%2!==0);
  const reserve=opposite.map((b,i)=>b===null?null:i===0?b:reversed([one[0],b])[1]);
  assert(!restore(left,none).parts);
  assert(!restore(none,reserve).parts);
  const expected=open(one),newer=saved(other);
  for(const [run,original] of [[restore,one],[newer,other]]){
    for(const [a,b] of [[left,reserve],[reserve,left]]){
      const {report,parts}=run(a,b);
      assert(report.complete&&!report.semanticReplay&&!report.independentCustody&&!report.selectedNameRequested);
      assert.equal(report.expected,38);assert.equal(report.both,0);
      assert(report.firstOnly&&report.reserveOnly&&report.rewrapped>0);
      assert.deepEqual(parts,original);
      const after=open(parts);
      assert.deepEqual(after.book,expected.book);
      assert.equal(after.receipt.result,expected.receipt.result);
      const {activity,account}=after.byName('mist');
      assert.equal(activity.credit,41900n.toString()+'0'.repeat(18));
      assert.equal(activity.stake,'100'+'0'.repeat(18));
      assert.equal(activity.earnedDirect,'1600'+'0'.repeat(18));
      assert.equal(activity.rewards,'5400'+'0'.repeat(18));
      assert.equal(activity.pending,'0');
      assert.equal(activity.holderAtView,account.owner);
      assert.notEqual(activity.posts.find(p=>p.Sequence===1).Writer,account.owner);
      assert.equal(activity.posts.find(p=>p.Sequence===3).Writer,account.owner);
      assert.equal(activity.incoming[0].recipientHolder,activity.posts.find(p=>p.Sequence===1).Writer);
      assert.equal(activity.incoming[0].recipientEpoch,'1');
      assert.equal(activity.epochAtView,'2');
    }
  }
});

test('each missing record is fatal even if another source repeats all surviving records',()=>{
  let removed=0;
  for(const [i,file] of one.entries())for(let j=0;j<lines(file).length;j++){
    const damaged=originalSubset(one,(f,k)=>i!==f||j!==k);
    const lost=restore(damaged,damaged);
    assert.equal(lost.report.missingByFile[i],1);
    assert.equal(lost.report.both,37);
    assert(!lost.report.complete&&lost.parts===undefined);
    removed++;
  }
  assert.equal(removed,38);
  const s=restore(one,other);
  assert.equal(s.report.both,38);
  assert.equal(s.report.rewrapped,0);
  for(const [i,file] of other.entries()){
    const list=lines(file);list[0]=JSON.stringify({foreign:true});
    const substitute=other.with(i,Buffer.from(list.join('\n')+'\n'));
    const failed=restore(one,substitute);
    assert.equal(failed.report.unmatched,1);assert.equal(failed.report.missing,0);
    assert(!failed.parts&&!failed.report.complete);
  }
  const shift=none.with(2,alternate(one[1],false));
  assert(restore(one,shift).report.unmatched>0);
});

test('the original receipt rules out changed indexes even when all requested records are supplied',()=>{
  const flip=fn=>{
    const x=parse(layout);fn(x);
    const y=encode(x);assert.throws(()=>repair(key,y,bytes(y),one,other));
  };
  for(const fn of [x=>x.layout.reverse(),x=>x.layout.pop(),x=>x.layout[1].reverse(),
    x=>x.layout[2][0][1]=9,x=>x.layout[3].push(x.layout[3][0]),
    x=>x.layout[4][0][1]='url',x=>x.layout[4][0][1]=2147483648,x=>x.layout[0][0][1]=0,
    x=>x.layout[4][0].push('extra'),x=>x.schema='ok',x=>x.extra=1,
    x=>x.receipt='1'.repeat(64)])flip(fn);
  const small=parse(layout);small.layout[1].shift();const truncated=encode(small);
  assert(!repair(key,truncated,bytes(truncated),one,other).parts);
  assert.throws(()=>layoutFor(key,layout,bytes(data.seal)));
  assert.throws(()=>plan(data.seal,pin));
  assert.throws(()=>index(key,other));
  assert.throws(()=>index(key,one.slice(1)));
  assert.throws(()=>restore(one,other.slice(1)));
  assert.throws(()=>restore(one,one.with(1,Buffer.concat([one[1],one[1]]))));
  for(const x of ['\n','{}','{"a":1,"a":1}\n',' { }\n','{"jsonrpc":"2.0","error":"x"}\n',
    '{"jsonrpc":"2.0","id":0,"result":null}\n','{"jsonrpc":"2.0","id":"account","result":1}\n',
    '{"jsonrpc":"2.0","id":0,"result":[],"other":1}\n','{}\r\n']){
    assert.throws(()=>restore(one,none.with(1,Buffer.from(x))));
  }
  const blob=Buffer.alloc((1<<20)+1,32);
  blob[blob.length-1]=10;
  assert.throws(()=>restore(one,none.with(1,blob)));
  assert.throws(()=>restore(one,none.with(0,Buffer.alloc(65))));
});

test('earlier and later storage are separate inventories and linked bodies remain required',()=>{
  // Shape check only. The two-proof tests also exercise actual proofs.
  const raw=[...one.slice(0,4),encode({earlier:1}),encode({later:2})];
  const labels=[...names.slice(0,4),'slots-11.ndjson','slots-12.ndjson'];
  const archive=digest(labels.map((k,i)=>[k,raw[i].length,bytes(raw[i])]));
  const issued={schema:'caw/two-proof-seal/1',policy:'paths',reference:data.reference,round:data.round,
    parent:data.settings.origin,heights:[11,12],history:bytes(data.seal),archive,bodies:'6'.repeat(64),result:pin};
  const select=entry=>{const packet=encode(entry);return plan(packet,bytes(packet))};
  const active=select(issued),L=index(active,raw);
  const look=(a,b)=>repair(active,L,bytes(L),a,b);
  assert.deepEqual(look(raw.with(4,null),raw.with(5,null)).parts,raw);
  assert(!look(raw.with(4,null),raw.with(4,raw[5])).parts);
  assert.throws(()=>index(select({...issued,heights:[97,170]}),raw));
  assert.throws(()=>layoutFor(select({...issued,bodies:null}),L,bytes(L)));
  for(const item of [{policy:'legacy-zero'},{extra:true},{bodies:5},{heights:[12,11]},{schema:'ok'},
      {archive:123},{round:null},{history:'a'}])assert.throws(()=>select({...issued,...item}));
});
