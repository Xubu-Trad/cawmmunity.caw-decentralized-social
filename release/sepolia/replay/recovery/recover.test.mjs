import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {consumeProofs,recoverFromArchives} from './recover.mjs';

const root='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const archive=process.env.CAW_CAPTURE;
const local=process.env.CAW_RECOVERY_DATA;
// Independent inputs for the historical Sepolia example. Signed hashes are
// assertions only. Never give those to the search as hints.
const cases=[
  [0,'0x8d1914de684e60af618920cdb0e9db157f520735','0x4371ac6dc80983f80e121b6371ecd6ab1e06917c58623178e9ab764c4eaad102','0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430'],
  [1,'0xc216ed2d6c295579718dbd4a797845cda70b3c36','0xd55b6d756eeadfda0ef8393c7dfcc0ca2dea150b61359bbbe72c07317e20327d','0x85cc82c21e31a9c59b53fae7610a20686cf3f044ca11a45406b9a03b855e543a'],
  [2,'0x3181df039dfd36cdebe0c65fb48ee9737537084a','0x1f843afa8ec819f7fbf6f5e796519ab885705c3f97973e0fa0d6a12e547f4f1e','0xfb5db558f63496e03497e343d5ff31bd6baad95ed473ee0773594fc1df036e22'],
  [17,'0xdce48cab3fc51d9eae7cec3fc5e35c1fb40e7fc3','0x852a7ff401868996be5790518ecbd07a2c62b9d62dc5e406b9917f37856fa07d','0xdf56667dbcb607fe9f9cc9bdb88516340e561ca868d494a6048cbab858c81ba1'],
  [82,'0x3a394166e48829c4ac5baa45ae20bce78ee5582f','0x2f86b2a570c6b66c24763f0b81940cf3ddc8f9e7b926c527460a0162ab94610d','0xfeddbed75e044d67f39d8bdb6e3b29152642aee2a0030db831fdbde28b4aa66b']
];
const request=([,sender,signingHash])=>({kind:'transaction',sender,signingHash});
const first=request(cases[0]);

test('control values are separate from archive instructions',async()=>{
  for(const bad of [{...first,sender:'alice'}, {...first,kind:'untrusted'},
    {...first,transactionHash:cases[0][3]}, {...first,verified:true}, {...first,signingHash:null}]){
    await assert.rejects(recoverFromArchives(root,bad,['.']),/Incomplete/);
  }
  await assert.rejects(recoverFromArchives(root,first,Array(5).fill('.')),/Incomplete/);
  const cli=fileURLToPath(new URL('./recover.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[cli,root,'.'],{input:'{"kind":"secret","kind":"transaction"}',encoding:'utf8'});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/INCOMPLETE/);
  assert.doesNotMatch(result.stderr,/secret/);
});

test('proof reads are exact, ordered, complete and read-only',async()=>{
  const row={request:['eth_getProof',['a']],response:'example'};
  const get=rpc=>rpc('eth_getProof',['a']);
  assert.equal(await consumeProofs([row],get),'example');
  for(const bad of [[],[row,row],[{...row,verified:true}],[{...row,request:['eth_getProof',['b']]}]]){
    await assert.rejects(consumeProofs(bad,get));
  }
  await assert.rejects(consumeProofs([{request:['other',[]],response:true}],rpc=>rpc('other',[])));
});

for(const row of cases)test('find and replay Sepolia 12332195 #'+row[0],{skip:!archive},async()=>{
  const result=await recoverFromArchives(root,request(row),[archive]);
  assert.equal(result.block,12332195);
  assert.equal(result.transactionIndex,row[0]);
  assert.equal(result.transactionHash,row[3]);
  assert.equal(result.sender,row[1]);
  assert.equal(result.status,row[0]===82?'REVERTED':'SUCCESS');
  if(row[0]===82)assert.equal(result.logCount,0);
  assert.equal(result.rotations,2);
  assert.equal(result.receiptsVerified,105);
  assert.equal(result.executionReplayed,true);
  assert.equal(result.lightClientFinalityRelativeToRoot,true);
  assert.equal(result.initialTrustEstablished,false);
  assert.equal(result.funded,undefined);
  assert.equal(result.signingEnabled,false);
  assert.equal(result.deploymentEnabled,false);
});

test('wrong root, different sender and different digest remain unresolved',{skip:!archive},async()=>{
  await assert.rejects(recoverFromArchives(first.signingHash,first,[archive]),/Unresolved/);
  await assert.rejects(recoverFromArchives(root,{...first,sender:cases[1][1]},[archive]),/Unresolved/);
  await assert.rejects(recoverFromArchives(root,{...first,signingHash:cases[1][2]},[archive]),/Unresolved/);
});

test('damaged or missing archives cannot be spliced together',{skip:!archive},async t=>{
  const copy=omit=>{
    const dir=mkdtempSync(join(tmpdir(),'caw-archive-test-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    for(const f of ['block.json','finality.json','receipts.json','witness.json']){
      if(f!==omit)copyFileSync(join(archive,f),join(dir,f));
    }
    return dir;
  };
  const missing=copy('witness.json'),other=copy('receipts.json');
  await assert.rejects(recoverFromArchives(root,first,[missing,other]),/Unresolved/);
  const corrupt=copy(),path=join(corrupt,'receipts.json');
  const rows=JSON.parse(readFileSync(path));
  assert.equal(rows[82].status,'0x0');
  rows[82].status='0x1';
  writeFileSync(path,JSON.stringify(rows));
  writeFileSync(join(corrupt,'report.json'),'{"executionReplayed":true}');
  await assert.rejects(recoverFromArchives(root,first,[corrupt]),/Unresolved/);
  const recovered=await recoverFromArchives(root,first,[missing,corrupt,archive]);
  assert.deepEqual(recovered.attempts.map(r=>r.result),['INCOMPLETE','INCOMPLETE','PASS_WITHIN_SCOPE']);
  assert.equal(recovered.transactionHash,cases[0][3]);
});

test('a public transfer cannot establish a local funded call',{skip:!local||!archive},async()=>{
  const record=join(local,'deployment.json');
  const digest=JSON.parse(readFileSync(join(local,'controls.json'))).saved.publish;
  const lookup={kind:'funded',digest,deploymentSha256:createHash('sha256').update(readFileSync(record)).digest('hex')};
  await assert.rejects(recoverFromArchives(root,lookup,[archive],record),/Unresolved/);
  await assert.rejects(recoverFromArchives(root,{...lookup,deploymentSha256:root.slice(2)},[archive],record),/Incomplete/);
});
