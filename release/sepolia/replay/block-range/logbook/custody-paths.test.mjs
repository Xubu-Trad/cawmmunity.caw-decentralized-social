import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempDisposableSync,renameSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {rawData,endpoint} from './custody-archive-fixture.mjs';
import {sample,replies} from './custody-sample.mjs';
import {main as intake} from './custody-intake.mjs';
import {main as held} from './custody-holder.mjs';
import {allTrialViews} from './recover.mjs';
import {collectPaths,verifyPaths} from './custody-paths.mjs';
import {run} from './custody-round.mjs';
import {buildWithPaths,buildWithState} from './custody.mjs';

const src=rawData('example'),pins=JSON.parse(readFileSync(new URL('example/pins.json',import.meta.url)));
const h=allTrialViews(src.raw,pins);
const query=replies(src),calls=[],pack=x=>Buffer.from(JSON.stringify(x)+'\n');
const proofs=[];
for(const n of src.points){
  const runProof=await collectPaths(h,n,'paths',async req=>{
    calls.push(req);
    return (await query.get(req.params[2].blockHash)(req)).result;
  });
  proofs.push(runProof.packet);
}
const [first,last]=proofs;
const round='aa'.repeat(32),kind='example-paths';
const {fingerprint}=await sample(['observer',round]);

test('proof acquisition covers both names, all publications, supply and liabilities before any selection',()=>{
  assert.equal(calls.length,12);
  assert(calls.every(q=>q.method==='eth_getProof'&&q.params[1].length<=16&&
    q.params[2].requireCanonical&&q.params[1].every(x=>/^0x[0-9a-f]{64}$/.test(x))));
  assert.doesNotMatch(JSON.stringify(calls),/mist|fern/);
  const x=verifyPaths(h,11,'paths',first);
  assert(x.accountStorageCompared&&x.liabilitiesChecked&&x.supplyChecked);
  assert.equal(x.checkedSlots,36);assert.equal(x.posts,2);
  assert.equal(x.names,2);assert.equal(x.queriedName,false);
  assert(!x.walletNonceCompared&&!x.proofOfEveryStorageKey);
});

test('wrong height, record type, duplicate fields and invalid encoding are refused',()=>{
  const bad=text=>assert.throws(()=>verifyPaths(h,11,'paths',text));
  bad(last);bad(src.frames[0]);bad(Buffer.concat([first,Buffer.from(' ')]));
  bad(Buffer.from(first.toString().replace('"address":','"address":5,"address":')));
  bad(Buffer.concat([Buffer.from([0xff]),first]));
  bad(Buffer.alloc(1048577));
  assert.throws(()=>verifyPaths(h,11,'legacy-zero',first));
  assert.throws(()=>verifyPaths(h,11,'unknown',first));
});

test('every requested key, response, value, role and reward branch must be present and valid',()=>{
  const wrong=f=>{
    const [s,k,n,sets]=JSON.parse(last);
    const p=sets[0][0].storageProof;
    f(sets,p);
    assert.throws(()=>verifyPaths(h,12,'paths',pack([s,k,n,sets])));
  };
  wrong(x=>x.pop());
  wrong(x=>x[0].reverse());
  wrong(x=>x[0].pop());
  wrong(x=>x[0].push(x[0][0]));
  wrong(x=>{x[0][0].balance='0xffff'});
  wrong(x=>{x[0][0].unknown='test'});
  wrong((x,p)=>{p[1]=p[0]});
  wrong((x,p)=>{p[0].key='0x'+'aa'.repeat(32)});
  wrong((x,p)=>{p[0].value='0xffff'});
  wrong((x,p)=>{p[0].proof=[]});
  wrong((x,p)=>{p[0].reference='ignored'});
});

test('a changed replayed author, stake or external holding cannot pass with unchanged proofs',()=>{
  function reject(f){
    const altered=structuredClone(h.views.get(12));
    const names=[...altered.records.values()];f(altered,names);
    assert.throws(()=>verifyPaths({...h,views:new Map([[12,altered]])},12,'paths',last));
  }
  reject((v,n)=>{n[0].Stake='9001'});
  reject((v,n)=>{n.find(x=>x.posts?.length).posts[0].Writer='0x'+'00'.repeat(20)});
  reject(v=>{v.holders.set(v.holders.keys().next().value,9001n)});
  reject(v=>{v.pool.totalCredit='7000'});
});

test('a different evidence policy cannot join the pre-cutoff agreement',()=>{
  const x=buildWithPaths(src.raw,pins,proofs,'paths');
  const y=buildWithState(src.raw,pins,src.frames);
  const a=run(x,'offer','a',round,[]).offer,b=run(y,'offer','b',round,[]).offer;
  assert.notEqual(x.receipt.commitment,y.receipt.commitment);
  assert.throws(()=>run(x,'confirm','a',round,[a,b]));
  assert.throws(()=>buildWithPaths(src.raw,pins,proofs,'legacy-zero'));
});

test('both formats can be collected without a Go install and reopened using outside input',async()=>{
  const dir=mkdtempDisposableSync(join(tmpdir(),'holder-'));
  try{
    const list=[];
    for(const mode of ['records','held']){
      const root=join(dir.path,mode);
      const x=await sample(['holder',round,mode,fingerprint,root]);
      assert(x.recheckedFromDisk&&!x.priorBuilderSummaryUsed&&!x.fullStorageTablesRequired);
      assert.deepEqual(x.proofs.map(q=>q.slots),[36,36]);
      const options=[kind,mode,round,fingerprint,root];
      list.push((await held(['offer',mode==='records'?'a':'b',...options])).offer);
      await assert.rejects(held(['offer','a',...options,'unexpected']));
      await assert.rejects(held(['offer','a',kind,mode,'ab'.repeat(32),fingerprint,root]));
      const stop=join(root,'.complete');
      renameSync(stop,stop+'.held');
      await assert.rejects(held(['offer','a',...options]));
      renameSync(stop+'.held',stop);
      writeFileSync(stop,'0'.repeat(64));
      await assert.rejects(held(['offer','a',...options]));
    }
    assert.notEqual(...list);
  }finally{dir.remove()}
});

test('a changed final reference leaves no complete marker, can resume only under the same pins',async()=>{
  const dir=mkdtempDisposableSync(join(tmpdir(),'cutoff-'));
  try{
    const roles=join(dir.path,'roles'),root=join(dir.path,'store');
    writeFileSync(roles,JSON.stringify(src.roles),{mode:0o600});
    const options=[kind,'records',round,fingerprint,roles,root];
    const changed=structuredClone(src.parts);
    const source=replies(src);
    const call=source.get(pins.tip);
    source.set(pins.tip,async req=>{
      const result=await call(req);
      changed.blocks.get(12)[0].hash='0x'+'aa'.repeat(32);
      return result;
    });
    await endpoint(changed,source,async port=>assert.rejects(intake(['start',...options,port])));
    assert(existsSync(join(root,'paths-12.json'))&&!existsSync(join(root,'.complete')));
    await assert.rejects(intake(['reopen',...options]));
    await endpoint(src.parts,replies(src),async port=>{
      await assert.rejects(intake(['resume',kind,'held',...options.slice(2),port]));
      const ok=await intake(['resume',...options,port]);
      assert.equal(ok.additionalStorageRequests,0);
      await assert.rejects(intake(['resume',...options,port]));
    });
    assert((await intake(['reopen',...options])).offline);
  }finally{dir.remove()}
});

test('an individual with a separate backup pin restores the complete book without enrolling a peer',async t=>{
  const local=mkdtempDisposableSync(join(tmpdir(),'keeper-'));
  t.after(()=>local.remove());
  const both=[],saved=[];
  for(const mode of ['records','held']){
    const base=join(local.path,mode);
    await sample(['holder',round,mode,fingerprint,base]);
    const args=['solo',kind,mode,round,fingerprint,base];
    const {backupPin:pin}=await held(['backup-pin',...args]);
    assert.match(pin,/^[a-f0-9]{64}$/);
    await assert.rejects(held(['restore-alone',...args]));
    await assert.rejects(held(['restore-alone',...args,'a'.repeat(64)]));
    await assert.rejects(held(['answer',...args,pin]));
    if(saved.length)await assert.rejects(held(['restore-alone',...args,saved[0]]));
    saved.push(pin);
    const book=await held(['restore-alone',...args,pin]);
    assert.equal(book.allViewsReplayed,8);
    assert.equal(book.receiptCount,17);
    assert.equal(book.failedReceipts,1);
    assert.equal(book.accounts.length,2);
    assert.equal(book.posts.length,2);
    assert.deepEqual(book.checkedStorageHeights,[11,12]);
    assert(book.handoff.positiveComponentsPreserved&&book.handoff.priorWriterAndPostHeightPreserved);
    assert(book.privateOutput&&book.offlineReconstructionOnly);
    for(const k of ['peerChecked','independentCustody','preOutageCustodyProved','signingAuthorityRecovered',
      'walletNonceRecovered','publicFinality','initialTrustEstablished'])assert.equal(book[k],false);
    const final=h.views.get(12);
    assert.deepEqual(book.pool,final.pool);
    assert.deepEqual(book.transfers,final.transfers);
    for(const account of book.accounts){
      const record=final.records.get(account.history.token);
      const current=account.changes.at(-1);
      for(const k of ['owner','Epoch','Credit','Stake','Rewards','Pending','Direct'])
        assert.equal(record[k],current[k]);
      for(const id of account.history.postRefs)assert.equal(book.posts.filter(p=>p.ID===id).length,1);
    }
    both.push(book);
    const storage=join(base,'paths-11.json');
    renameSync(storage,storage+'.missing');
    await assert.rejects(held(['restore-alone',...args,pin]));
  }
  assert.notEqual(saved[0],saved[1]);
  assert.deepEqual(both[0],both[1]);
});
