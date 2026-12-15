import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyLink} from './anchor.mjs';
import {recover} from './recover.mjs';

const beacon='0xed2e6e28caefa37b65bce61616ad553996d3c1a7a049ed1d1fef562f4a184a67';
const execution='0x1b8ceb9465d35b130e664f1d39b40d411f132e1598f59b6c5d57a9d3f089ff33';
const start='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const file=new URL('./link.json',import.meta.url);
const original=readFileSync(file,'utf8');
const {samples}=JSON.parse(readFileSync(new URL('../recovery/sepolia.json',import.meta.url)));

test('derive the older root and two targets without any archive',async()=>{
  const link=await verifyLink(beacon,execution,file);
  assert.equal(link.startingRoot,start);
  assert.equal(link.slot,11771904);
  assert.equal(link.checkpoint,11790368);
  assert.equal(link.initialTrustEstablished,false);
  assert.deepEqual(link.route,[12333258,12325067,12316876,12315964]);
  assert.equal(link.blocks[12333044],'0xb15385f8e82e943ef3bc0d79d754b78daf1d172f109715ff2a5bbf43565c17c4');
  assert.equal(link.blocks[12332195],'0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5');
});

test('neither pin can be supplied by the proof bundle',async()=>{
  for(const [b,e] of [[start,execution],[beacon,start],[undefined,execution],[beacon,undefined]])
    await assert.rejects(verifyLink(b,e,file));
});

test('reject changed SSZ branch, headers, windows, storage proofs or child',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-link-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'input.json');
  for(const alter of [
    x=>x.bootstrap.data.header.execution_branch[0]=start,
    x=>x.headers[1].stateRoot=start,
    x=>x.headers[3].parentBeaconBlockRoot=beacon,
    x=>x.proofs[0].accountProof.pop(),
    x=>x.proofs[0].storageProof[1].value=start,
    x=>x.proofs[1]=x.proofs[0],
    x=>x.proofs[2].storageProof[0].proof.pop(),
    x=>x.headers.pop(), x=>x.proofs.push(x.proofs[0]),
    x=>x.slot+=32, x=>x.child++, x=>x.targets[0]-=8191,
    x=>x.targets.push(x.targets[1]), x=>x.startingRoot=start
  ]){
    const link=JSON.parse(original);
    alter(link);
    writeFileSync(path,JSON.stringify(link));
    await assert.rejects(verifyLink(beacon,execution,path),String(alter));
  }
});

test('no mode downgrade, external selector substitution or funded inclusion',async()=>{
  const request=samples[0].request;
  for(const [mode,value] of [['auto',request],['inclusion',{kind:'funded'}],
    ['replay',{...request,verified:true}],['inclusion',{...request,sender:'0x12'}]])
    await assert.rejects(recover(mode,beacon,execution,file,value,['unused']),/Incomplete recovery/);
});

const legacy={kind:'transaction',sender:'0x8d1914de684e60af618920cdb0e9db157f520735',
  signingHash:'0x4371ac6dc80983f80e121b6371ecd6ab1e06917c58623178e9ab764c4eaad102'};
const {CAW_EARLY:early,CAW_LATE:late,CAW_OTHER:other,CAW_RESTORED:restored}=process.env;
const run=(mode,request,dirs)=>recover(mode,beacon,execution,file,request,dirs);
test('historical block with 105 receipts and two committee rotations',{skip:!early},async()=>{
  const report=await run('inclusion',legacy,[early]);
  assert.equal(report.transactionIndex,0);
  assert.equal(report.receiptsVerified,105);
  assert.equal(report.rotations,2);
  assert.equal(report.executionReplayed,false);
  assert.equal(report.initialTrustEstablished,false);
});
test('restore from either supplied archive after an outage or an invalid answer',
  {skip:!late || !other},async t=>{
    const dir=mkdtempSync(join(tmpdir(),'caw-replace-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    for(const name of ['block','receipts','finality']){
      const item=JSON.parse(readFileSync(join(late,name+'.json')));
      if(name==='receipts')item[76].status='0x1';
      writeFileSync(join(dir,name+'.json'),JSON.stringify(item));
    }
    for(const [i,{request,expected}] of samples.entries()){
      const report=await run('inclusion',request,[i?dir:join(dir,'unavailable'),i?other:late]);
      assert.deepEqual(report.attempts.map(x=>x.result),['INCOMPLETE','PASS_WITHIN_SCOPE']);
      assert.equal(report.transactionIndex,expected.index);
      assert.equal(report.status,expected.status);
      assert.equal(report.receiptsVerified,117);
      assert.equal(report.executionReplayed,false);
      assert.equal(report.signingEnabled,false);
      assert.equal(report.operatorIndependenceEstablished,false);
    }
    await assert.rejects(run('inclusion',legacy,[late]),/Unresolved/);
    await assert.rejects(run('replay',samples[0].request,[late,other]),/Unresolved/);
});
test('require a complete archive for replay, then match both receipt outcomes',
  {skip:!restored || !late},async()=>{
    for(const {request,expected} of samples){
      const r=await run('replay',request,[late,restored]);
      assert.deepEqual(r.attempts.map(x=>x.result),['INCOMPLETE','PASS_WITHIN_SCOPE']);
      assert.equal(r.status,expected.status);
      assert.equal(r.transactionIndex,expected.index);
      assert.equal(r.executionReplayed,true);
      assert.equal(r.receiptsVerified,117);
      assert.equal(r.publicCawDeploymentVerified,false);
    }
  });
