import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {answer} from '../state/project.mjs';
import {inventoryRequests} from '../state/plan.mjs';
import {reconcile,headerFrames} from './reconcile.mjs';
import {requests,verify} from './inventory.mjs';
import {inventory} from './inventory-check.mjs';
import {recover} from './recover.mjs';

const load=f=>readFileSync(new URL('example/'+f,import.meta.url));
const files=['blocks','receipts','proofs'].map(k=>load(k+'.ndjson'));
const pins={...JSON.parse(load('pins.json')),point:12};
const image=load('after.json');
const first=requests(files,[],pins);
const base=answer(image,pins,first);
const rest=requests(files,[base.raw],pins);
const route=answer(image,pins,rest);
const all=[base.raw,route.raw],roles=base.roles;
const encode=rows=>Buffer.from(rows.map(v=>JSON.stringify(v)+'\n').join(''));

test('one roster derived from receipts with no selection can be read for either name after disconnection',()=>{
  const {paths,report}=inventory(files,pins,q=>answer(image,pins,q),false);
  assert.equal(report.registeredAtPoint,2);
  assert.equal(report.repairPositions,4);
  assert.equal(report.allReceiptNamesCompared,true);
  assert.equal(report.independentCustody,false);
  assert.equal(report.publicFinality,false);
  const a=reconcile(files,paths,{...pins,name:'mist',roles});
  const b=reconcile(files,paths,{...pins,name:'fern'});
  assert.notEqual(a.account.owner,b.account.owner);
  assert.notEqual(a.account.tokenId,b.account.tokenId);
  assert.equal(a.account.Epoch,'2');
  assert.equal(a.proof.checkedSlots,report.checkedSlots);
  assert.equal(b.proof.checkedSlots,report.checkedSlots);
  assert.equal(a.ownership.at(-1).kind,'handoff');
  assert.equal(a.ownership.at(-1).To,a.account.owner);
});

test('neither preferred name nor cursor can change a batch. Both stages pin a single root',()=>{
  for(const name of ['mist','fern','unregistered']){
    const choice={...pins,name,cursor:1};
    assert.deepEqual(requests(files,[],choice),first);
    assert.deepEqual(requests(files,[base.raw],choice),rest);
    assert.ok(!JSON.stringify(first).includes(name));
    assert.ok(!JSON.stringify(rest).includes(name));
  }
  for(const q of [...first,...rest]){
    assert.equal(q.method,'eth_getProof');
    assert.deepEqual(q.params[2],{blockHash:pins.tip,requireCanonical:true});
    assert.ok(q.params[1].length<=16);
  }
  assert.deepEqual(requests(files,all.toReversed(),pins),[]);
  assert.deepEqual(verify(files,all,pins),verify(files,[route.raw,base.raw,route.raw],pins));
});

test('an omitted proof for either name stops the whole check and requests the precise gap',()=>{
  const n=first.flatMap(r=>r.params[1]).length+rest.flatMap(r=>r.params[1]).length;
  const rows=[...base.responses,...route.responses];
  let replaced=0;
  for(const record of rows)for(const cell of record.storageProof){
    const kept=encode(rows.map(r=>({...r,storageProof:r.storageProof.filter(p=>p!==cell)})));
    assert.throws(()=>verify(files,[kept],pins));
    const ask=requests(files,[kept],pins);
    assert.equal(ask.length,1);
    assert.deepEqual(ask[0].params,[record.address,[cell.key],{blockHash:pins.tip,requireCanonical:true}]);
    const updated=answer(image,pins,ask);
    assert.equal(verify(files,[updated.raw,kept],pins).checkedSlots,n);
    replaced++;
  }
  assert.equal(replaced,n);
});

test('changed pin, missing receipts, bad membership, older views and malformed programs fail before any partial success',()=>{
  for(const key of ['tip','binding']){
    const p={...pins,[key]:(key==='tip'?'0x':'')+'f'.repeat(64)};
    assert.throws(()=>requests(files,[],p));
    assert.throws(()=>verify(files,all,p));
  }
  for(const partial of [[files[0],files[2]],[files[0],files[1]],[]]){
    assert.throws(()=>requests(partial,[],pins));
    assert.throws(()=>verify(partial,all,pins));
  }
  const rows=structuredClone(base.responses);
  rows[0].accountProof.pop();
  assert.throws(()=>requests(files,[encode(rows)],pins));
  const prior={...pins,point:11};
  assert.throws(()=>requests(files,all,prior));
  assert.throws(()=>verify(files,all,prior));
  assert.throws(()=>verify(files,[],pins));
});

test('stake must agree before requesting a reward branch and oversized inventories fail without truncation',()=>{
  const history=recover(files,{...pins,points:[pins.point]});
  const headers=headerFrames(history,pins.point);
  const book=history.views.get(12).records;
  assert.deepEqual(inventoryRequests(headers,roles,[],pins,new Map(Array.from(book).reverse())),first);
  const record=book.values().next().value;
  record.Stake='0';
  assert.throws(()=>inventoryRequests(headers,roles,[base.raw],pins,book),/stake mismatch/);
  assert.throws(()=>inventoryRequests(headers,roles,[],pins,new Map()),/inventory size/);
  const tooMany=new Map(Array.from({length:170},(_,i)=>[i,{}]));
  assert.throws(()=>inventoryRequests(headers,roles,[],pins,tooMany),/inventory size/);
});

test('fresh CLI processes require no name or state dump before the final disconnected lookup',()=>{
  const dir=mkdtempSync(join(tmpdir(),'roster-')),created=[];
  const save=(f,s)=>{
    const file=join(dir,f);
    writeFileSync(file,s,{flag:'wx',mode:0o600});created.push(file);return file;
  };
  try{
    const input=files.map((f,i)=>save('source-'+i,f));
    const run=(script,args,choice='')=>spawnSync(process.execPath,[
      fileURLToPath(new URL(script+'.mjs',import.meta.url)),args[0],'12','12',pins.tip,pins.binding,...args.slice(1)],
      {encoding:'utf8',timeout:30000,input:choice});
    const plan=proofs=>{
      const result=run('inventory',['plan',...input,'--',...proofs]);
      assert.equal(result.status,0);
      return result.stdout.trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
    };
    const p1=save('first',answer(image,pins,plan([])).raw);
    const partial=run('inventory',['check',...input,'--',p1]);
    assert.equal(partial.status,2);assert.equal(partial.stdout,'');
    assert.doesNotMatch(partial.stderr,/mist|fern|0x|roster-/);
    const p2=save('second',answer(image,pins,plan([p1])).raw);
    const proofs=[p2,p1];
    assert.deepEqual(plan(proofs),[]);
    const checked=run('inventory',['check',...input,'--',...proofs]);
    assert.equal(checked.status,0);
    assert.doesNotMatch(checked.stdout,/mist|fern|0x|roster-/);
    assert.equal(JSON.parse(checked.stdout).registeredAtPoint,2);
    const roleFile='-'; // derive the four verified roles under the external pin
    for(const name of ['mist','fern']){
      const result=run('reconcile',['proofs',roleFile,'-',...input,'--',...proofs],name+'\n');
      assert.equal(result.status,0);
      assert.equal(JSON.parse(result.stdout).proof.holdingsMatch,true);
    }
  }finally{
    for(const f of created)unlinkSync(f);
    rmdirSync(dir);
  }
});
