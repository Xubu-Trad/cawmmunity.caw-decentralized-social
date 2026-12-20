// Synthetic, freely distributable coverage for the storage receiver.
// The invented captures have no executable transactions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,mkdirSync,chmodSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {encode,sample,put} from '../logbook/adopt-fixture.mjs';
import {verify,requests} from '../logbook/inventory.mjs';
import {recover} from '../logbook/recover.mjs';
import {mapping,data} from '../state/trie.mjs';
import {requested,select,run,exitKind,workerValue} from './proof-repair.mjs';

// The public checkout ships 11 and 12. Use the documented extended
// generator to include the later deposit, post and withdrawal.
const {files,options,table}=sample(process.env.CAW_INVENTED_LATER||null);
const packet=(point,mutate=()=>{})=>{
  const value=JSON.parse(table(point));
  value[4]=[];
  mutate(value);
  return Buffer.from(JSON.stringify(value));
};
const pins={...options,point:12};
const after=packet(12);
const opening=requests(files,[],pins);
const trial=recover(files,{...options,points:[11,12]});
const {ID,To,From}=trial.views.get(12).transfers.at(-1);
const key='0x'+mapping(data(ID,32),2n).toString('hex');
const [role]=pins.roles[1];
const request=opening.find(q=>q.params[0]===role);
const one={...request,params:[role,[key],request.params[2]]};
const query=encode([one]);

test('only the transferred owner slot leaves the receiver',()=>{
  const {raw,total,retainedZero}=select(after,pins,query);
  const proof=JSON.parse(raw);
  assert.equal(total,1);
  assert.equal(retainedZero,0);
  assert.equal(proof.address,role);
  assert.equal(proof.storageProof.length,1);
  assert.equal(proof.storageProof[0].key,key);
  assert.equal(BigInt(proof.storageProof[0].value),BigInt(To));
  assert.notEqual(BigInt(proof.storageProof[0].value),BigInt(From));
});

for(const point of options.points)test('rebuild the receipt inventory at '+point+' with one path missing',()=>{
  const here={...pins,point};
  const initial=requests(files,[],here);
  const omit=initial.find(q=>q.params[0]===role);
  const first=structuredClone(initial);
  first.find(q=>q.params[0]===role).params[1]=omit.params[1].filter(k=>k!==key);
  const proofs=[select(packet(point),here,encode(first)).raw];
  assert.throws(()=>verify(files,proofs,here),/missing/);
  const missing=requests(files,proofs,here);
  assert.equal(missing.length,1);
  assert.deepEqual(missing[0].params,[role,[key],omit.params[2]]);
  proofs.push(select(packet(point),here,encode(missing)).raw);
  const next=requests(files,proofs,here);
  if(next.length)proofs.push(select(packet(point),here,encode(next)).raw);
  assert.deepEqual(requests(files,proofs,here),[]);
  assert(verify(files,proofs,here).totalsMatch);
});

test('foreign and stale heights cannot select an owner',()=>{
  const earlier=requests(files,[],{...pins,point:11});
  assert.throws(()=>select(after,pins,encode(earlier)),/query pin/);
  assert.throws(()=>select(packet(11),pins,query));
  assert.throws(()=>select(after,{...pins,tip:'0x'+'00'.repeat(32)},query));
  assert.throws(()=>select(after,{...pins,binding:'0'.repeat(64)},query));
});

test('a change outside the requested slot also prevents output',()=>{
  const wrong=packet(12,v=>{
    const cell=v[3][0][2][0];
    cell[1]=cell[1]==='0x1'?'0x2':'0x1';
  });
  assert.throws(()=>select(wrong,pins,query),/storage root/);
  assert.throws(()=>select(packet(12,v=>v[2].pop()),pins,query));
  assert.throws(()=>select(packet(12,v=>v[4].push(['ignored'])),pins,query),/exclude publications/);
});

test('request limits, aliases, extra selectors and duplicate fields',()=>{
  for(const proposal of [
    [{...one,id:'1'}],[{...one,error:{}}],[{...one,method:'eth_getCode'}],
    [one,one],[one,{...one,id:one.id+1}],
    [{...one,params:[role,[key,key],one.params[2]]}],
    [{...one,params:[role,[],one.params[2]]}],
    [{...one,params:[role,['0x1'],one.params[2]]}],
    [{...one,params:[role,[key],'latest']}],
    [{...one,params:[role,[key],{...one.params[2],requireCanonical:false}]}],
    [{...one,params:[role,[key],{...one.params[2],blockNumber:'0xc'}]}],
    Array(17).fill(one)
  ])assert.throws(()=>requested(encode(proposal)));
  assert.throws(()=>requested(Buffer.from(query.toString().replace('{"jsonrpc"','{"id":18,"jsonrpc"'))));
  assert.throws(()=>requested(Buffer.alloc(65537)));
  assert.throws(()=>requested(Buffer.from([0xff])));
});

test('a malformed final query never returns the valid first part',()=>{
  const bad={...one,id:one.id+1,params:['0x'+'44'.repeat(20),[key],one.params[2]]};
  assert.throws(()=>select(after,pins,encode([one,bad])),/role keys/);
});

test('the receiver refuses aliases, loose permissions, unknown inputs and existing outputs',()=>{
  const folder=mkdtempDisposableSync(join(tmpdir(),'slot-test-'));
  try{
    const job=folder.path,args=['--answer',job,'12','14',pins.tip,pins.binding];
    const input=join(job,'incoming');
    mkdirSync(input,{mode:0o700});
    const queries=join(job,'queries.ndjson');
    put(queries,query);
    chmodSync(queries,0o644);
    assert.throws(()=>run(args),/private local input/);
    chmodSync(queries,0o600);
    put(join(job,'answer.ndjson'),Buffer.from('existing'));
    assert.throws(()=>run(args),/fresh destination/);
    put(join(input,'table.json'),Buffer.from('other'));
    assert.throws(()=>run(args),/unexpected archive input/);
    symlinkSync(input,join(job,'alias'));
    assert.throws(()=>run(['--plan',join(job,'alias'),'12','14',pins.tip,pins.binding]),/private local input/);
  }finally{folder.remove()}
});

test('a timeout, signal, missing runner or partial response cannot satisfy a refusal check',()=>{
  const refusal={status:2,stdout:Buffer.alloc(0),stderr:Buffer.from('INCOMPLETE. Invalid input.')};
  assert.equal(exitKind(refusal),2);
  assert.equal(exitKind({status:0}),0);
  for(const override of [{signal:'SIGTERM'},{error:{code:'ETIMEDOUT'}},{status:null},
    {error:{code:'ENOENT'}},{status:1},{status:3},{stdout:Buffer.from('{}')},{stderr:Buffer.alloc(0)}]){
    assert.equal(exitKind({...refusal,...override}),3);
  }
});

test('a clean exit with a truncated or wrong worker response remains an interruption',()=>{
  const parsed=(s,mode='--plan',extra={})=>workerValue({status:0,stdout:Buffer.from(s),...extra},mode);
  assert.deepEqual(parsed('[]'),[]);
  assert.deepEqual(parsed(JSON.stringify([{block:5,hash:options.tip}])),[{block:5,hash:options.tip}]);
  for(const bad of ['','{}','false','[{}]','[{"block":2}','[{"block":1,"hash":2}]']){
    assert.throws(()=>parsed(bad));
  }
  assert.throws(()=>parsed('[]','--project'));
  assert.throws(()=>parsed('["caw/local-storage/1",[],[],[],[]]','--rebuild'));
  assert.throws(()=>parsed([255]));
  assert.throws(()=>parsed('[]','--plan',{stderr:Buffer.from('runtime failed')}));
  assert.throws(()=>parsed('[]','--plan',{signal:'SIGTERM'}));
});
