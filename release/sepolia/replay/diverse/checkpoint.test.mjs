import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {copyFileSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {acquire,external} from './checkpoint.mjs';
import {restore} from '../onboard/recover.mjs';

const example=fileURLToPath(new URL('./live/',import.meta.url));
const id='87fd8b88f49d184d5fbede51043d21bf87030214f05771f1f7f60ff359737e49';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(dir,name)=>JSON.parse(readFileSync(join(dir,name)));
function workspace(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-external-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for(const name of ['external.json','receipt.json','link.json'])copyFileSync(join(example,name),join(dir,name));
  return dir;
}
function save(dir,name,value){
  const data=JSON.stringify(value)+'\n';
  writeFileSync(join(dir,name),data);
  return sha(data);
}

test('the archived WebPKI observation is bound to its external fingerprint, receipt and exact link',async t=>{
  const dir=workspace(t);
  const result=await external(dir,id);
  assert.equal(result.checkpoint,11792960);
  assert.equal(result.beacon,'0x98d97ff4e9f9c286b2f809e86e25a03a80876a61b3cdaf381f18c30adf429a9d');
  assert.deepEqual(result.route,[12335737,12327546,12319355,12315964]);
  assert.equal(result.operatorIndependenceEstablished,false);
  assert.equal(result.signingEnabled,false);
  assert.equal(result.offlineTlsProof,false);
  await assert.rejects(external(dir,'0'.repeat(64)));
  writeFileSync(join(dir,'link.json'),' ',{flag:'a'});
  await assert.rejects(external(dir,id));
  copyFileSync(join(example,'link.json'),join(dir,'link.json'));
  writeFileSync(join(dir,'receipt.json'),' ',{flag:'a'});
  await assert.rejects(external(dir,id));
});

test('reject divergent roots, stale links, optimistic or noncanonical headers and reused TLS identities',async t=>{
  const dir=workspace(t);
  for(const change of [
    r=>r.authorities[1].origin=r.authorities[0].origin,
    r=>r.authorities[1].spkiSha256=r.authorities[0].spkiSha256,
    r=>r.archive=r.authorities[0].origin,
    r=>r.genesisResponses[2].data.genesis_time='0',
    r=>r.genesisResponses[0].data.genesis_validators_root='0x'+'00'.repeat(32),
    r=>r.statements[0].data.finalized.epoch='368531',
    r=>r.statements[1].data.finalized.root=r.statements[1].data.current_justified.root,
    r=>r.statements[1].execution_optimistic=true,
    r=>r.statements[0].finalized=false,
    r=>r.header.execution_optimistic=true,
    r=>r.header.finalized=false,
    r=>r.header.data.canonical=false,
    r=>r.header.data.header.message.state_root='0x'+'00'.repeat(32),
    r=>r.header.data.header.message.slot='11792961',
    r=>r.at-=3601,
    r=>r.at+=3601
  ]){
    const record=read(example,'external.json');
    change(record);
    // Even giving the modified file its new hash cannot reconcile bad evidence.
    const digest=save(dir,'external.json',record);
    assert.notEqual(digest,id);
    await assert.rejects(external(dir,digest),String(change));
  }
});

test('old enrollment window is checked at collection, replay cannot renew it',async t=>{
  const dir=workspace(t);
  const record=read(dir,'external.json'), receipt=read(dir,'receipt.json');
  // Keep the two recorded times mutually consistent. The actual slot is old.
  record.at=receipt.when=1655733600+11792960*12+3601;
  t.mock.method(Date,'now',()=>1000*(record.at+10));
  record.receiptSha256=save(dir,'receipt.json',receipt);
  await assert.rejects(external(dir,save(dir,'external.json',record)));
  assert.equal((await external(example,id)).checkpoint,11792960);
});

test('offline by default and reject malformed pins or HTTP before connecting',async t=>{
  const dir=workspace(t);
  const record=read(example,'external.json');
  const args=['--online',dir,...record.authorities.flatMap(x=>[x.origin,x.spkiSha256]),
    record.consensus,record.execution,record.archive,'11771904','12315964','12332195'];
  for(const [n,value] of [[0,'--observe'],[2,'http://example.test'],[3,'bad'],[4,args[2]],[5,args[3]],[10,args[8]],[12,'-1']]){
    const expected=n===2?/Incomplete acquisition/:/Incomplete external checkpoint/;
    await assert.rejects(acquire(args.with(n,value)),expected);
  }
});

const archives=process.env.CAW_EXTERNAL_ARCHIVES;
test('recheck both public targets after a failed archive using the retained external pin',
  {skip:!archives && 'set CAW_EXTERNAL_ARCHIVES to the two rebuilt Sepolia directories'},async()=>{
    const {file,receipt,fingerprint}=await external(example,id);
    for(const [block,digest] of [
      [12332195,'b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd'],
      [12333044,'659c6370228ea87041b4f4f4f105db8eb65ed3db99ed9ccd7c2af035e32c76a7']
    ]){
      const answer=await restore({file,receipt,fingerprint,block,
        archives:[join(archives,'missing'),join(archives,String(block))]});
      assert.equal(answer.transcriptSha256,digest);
      assert.deepEqual(answer.attempts,['INCOMPLETE','PASS_WITHIN_SCOPE']);
      assert.equal(answer.executionReplayed,true);
      assert.equal(answer.summary.beaconStorageVerified,true);
    }
  });
