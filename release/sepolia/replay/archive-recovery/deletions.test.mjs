import assert from 'node:assert/strict';
import {test} from 'node:test';
import {word} from '../../observer/state.mjs';
import {missingNode,verdict} from './deletions.mjs';
import {changed,comparison,trials} from './storage.mjs';
import {restore} from './recover.mjs';
import {anchor} from '../onboard/history.mjs';

const root='0x'+'4a'.repeat(32),a='0x'+'11'.repeat(20);
function encoded(ok){
  const out=Buffer.alloc(43);
  out.write(root.slice(2),0,'hex');
  out[32]=ok;
  out.writeBigUInt64LE(11155111n,33);
  out.writeUInt16LE(0x1501,41);
  return out;
}
test('require a binary payload verdict for the same request and chain',()=>{
  assert.equal(verdict(encoded(0),root),false);
  assert.equal(verdict(encoded(1),root),true);
  for(const idx of [0,33,41]){
    const input=encoded(0);
    input[idx]^=1;
    assert.throws(()=>verdict(input,root));
  }
  for(const input of [Buffer.alloc(0),encoded(0).slice(0,-1),encoded(2),encoded(1).toString('hex')]){
    assert.throws(()=>verdict(input,root));
  }
});

test('only a specifically omitted Geth commitment counts as a missing node',()=>{
  const failure={status:1,signal:null,stdout:Buffer.alloc(0),
    stderr:Buffer.from('dberr: missing trie node '+root.slice(2)+' (path 0a03)')};
  const omitted=[{hash:root,path:'a3'}];
  assert.equal(missingNode(failure,omitted),'a3');
  assert.throws(()=>missingNode(failure,[]));
  for(const change of [{status:0},{signal:'SIGKILL'},{stdout:'partial'},{stderr:'other error'}]){
    assert.throws(()=>missingNode({...failure,...change},omitted));
  }
});

const plans={plan:[{hash:root,address:a}]};
const listed=['access-list','write-first','clear-first','after-each-index'];
const completed=(mask,trace=root)=>listed.map(order=>({mask,order,...(
  order==='after-each-index'?{steps:2,trace}:{})}));
const stopped=listed.map(order=>({mask:0,order,missing:root}));
test('trials require every mask and ordering with a successful full plan',()=>{
  const good=[...stopped,...completed(1)];
  assert.equal(trials(plans,good).reference.steps,2);
  for(const changed of [good.slice(1),[...good,good[0]],stopped,good.map(x=>({...x,missing:root})),
    good.map(x=>({...x,order:'extra'})),good.map(x=>x.mask?x:{...x,missing:word(1)})]){
    assert.throws(()=>trials(plans,changed));
  }
});
test('a matching final state cannot excuse a different intermediate digest',()=>{
  trials(plans,[...completed(0),...completed(1)]);
  assert.throws(()=>trials(plans,[...completed(0,word(1)),...completed(1)]));
  assert.throws(()=>trials(plans,[...completed(0),...completed(1).map(x=>({...x,steps:3}))]));
});

test('infer same-slot controls separately and check final values',()=>{
  const entry=['0x02',[['0x01','0x02'],['0x02','0x']]];
  const p={...plans,data:{body:{transactions:['a','b']}},rows:[[a,[entry]],['b',[entry]],['c',[]]]};
  assert.deepEqual(comparison(p),[0,1]);
  const row=x=>[a,['0','0',root,root],[[word(2),word(x)]]];
  const {counts,sample}=changed(p,[[row(1)],[row(0)]],[0]);
  assert.deepEqual(counts,{accounts:1,words:1,changes:1,deletions:1});
  assert.deepEqual(sample[0].all.map(x=>x.index),[1,2]);
  assert.throws(()=>changed(p,[[row(1)],[row(2)]],[0]));
  assert.throws(()=>changed(p,[[row(1)],[row(0)]],[0,0]));
  const swapped=structuredClone(p);
  swapped.rows[0][1][0][1].reverse();
  assert.throws(()=>changed(swapped,[[row(1)],[row(2)]],[0]));
});

test('explicit archive-only replay cannot be combined with a proof directory',async()=>{
  const r=await restore({start:anchor,source:'x',destination:'y',archiveOnly:true,proofs:['z']});
  assert.equal(r.result,'INCOMPLETE');
  assert.equal(r.stages.retainedExecution,'NOT_RUN');
  assert.equal(r.publicActivation,false);
  assert.equal(r.executionVerified,false);
});
