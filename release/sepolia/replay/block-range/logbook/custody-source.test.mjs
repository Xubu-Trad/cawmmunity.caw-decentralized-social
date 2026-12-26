import assert from 'node:assert/strict';
import test from 'node:test';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {writeFileSync,mkdtempDisposableSync,realpathSync,readdirSync,existsSync,
  readFileSync,symlinkSync,renameSync,linkSync} from 'node:fs';
import {record} from './custody-source.mjs';
import {endpoint,rawData} from './custody-archive-fixture.mjs';
import {replies} from './custody-sample.mjs';

function setup(t){
  const root=mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-recorder-'));
  t.after(()=>root.remove());
  const source=rawData('example'),answers=replies(source);
  const work=join(root.path,'archive'),out=join(work,'ordinary'),roles=work+'-roles';
  writeFileSync(roles,JSON.stringify(source.roles),{mode:0o600});
  const run=(op,port,style='block',programs=roles,folder=work)=>
    record([op,'example-paths',style,programs,folder,port]);
  return {work,out,run,roles,fixture:cb=>endpoint(source.parts,answers,cb),source};
}

test('only an explicit local source and a new private directory',async t=>{
  const {work,out,roles,run,fixture}=setup(t);
  for(const port of ['localhost','https://example.org','/tmp/socket','08080','22','65536','80?name']){
    await assert.rejects(run('start',port));
  }
  await fixture(async(port,s)=>{
    for(const call of [()=>run('repair',port),()=>run('start',port,'delegate'),
        ()=>run('start',port,'block',roles,work+'/../leak'),()=>run('resume',port),
        ()=>record(['start','example-paths','block',roles,work,port,'mist']),
        ()=>record(['start','unknown','single',roles,work,port])]){
      await assert.rejects(call());
    }
    assert(!existsSync(out)&&!existsSync(work)&&s.count===0);
  });
});

test('a changed source at the last read leaves nothing for a holder',async t=>{
  const {out,fixture,run}=setup(t);
  await fixture(async(port,s)=>{
    let changed=false;
    s.observe=q=>{
      if(s.storage>0&&q.method==='eth_chainId'){
        changed=true;throw Error('source unavailable');
      }
    };
    await assert.rejects(run('start',port));
    assert(changed&&!existsSync(out));
  });
  const report=await fixture((port,s)=>{s.single=true;return run('resume',port,'single')});
  assert.deepEqual(report.fetched,[0,0]);
  assert.equal(report.receipts,17);
  assert.equal(report.ordinaryFiles,6);
  const before=readFileSync(join(out,'proofs.ndjson'));
  await fixture(async(port,s)=>{
    for(const op of ['start','resume'])await assert.rejects(run(op,port));
    assert.equal(s.count,0);
  });
  assert.deepEqual(readFileSync(join(out,'proofs.ndjson')),before);
});

test('altered, linked and conflicting retained answers cannot complete a resumed export',async t=>{
  const {out,source,fixture,run,work,roles}=setup(t);
  await fixture(async(port,s)=>{
    s.observe=q=>{
      if(q.params[2]?.blockHash===source.parts.blocks.get(12)[0].hash)throw Error('stop');
    };
    await assert.rejects(run('start',port));
  });
  const proof=join(work,readdirSync(work).find(s=>s.startsWith('proof-11-')));
  const saved=work+'-saved';
  renameSync(proof,saved);
  const refuse=async()=>{
    await fixture(async port=>{await assert.rejects(run('resume',port))});
    assert(!existsSync(out));
  };
  writeFileSync(proof,'{}',{mode:0o600});
  await refuse();
  renameSync(proof,work+'-bad');
  symlinkSync(saved,proof);
  await refuse();
  renameSync(proof,work+'-link');
  linkSync(saved,proof);
  await refuse();
  writeFileSync(roles,JSON.stringify([...source.roles].reverse()),{mode:0o600});
  await refuse();
});

test('losing a receipt leaves a recoverable partial receipt set',async t=>{
  const {out,fixture,run}=setup(t);
  await fixture(async(port,s)=>{
    s.denyReceipt=10;
    await assert.rejects(run('start',port));
    assert.equal(s.storage,0);
    assert(!existsSync(out));
  });
  await fixture(async(port,s)=>{
    s.single=true;
    const got=await run('resume',port,'single');
    assert(got.names===2&&got.posts===2&&got.reverted===1);
    assert(s.receipts>0&&s.receipts<17);
    assert.equal(s.refused,0);
    assert.deepEqual(readdirSync(out).sort(),['blocks.ndjson','chain-id.json','proofs.ndjson',
      'receipts.ndjson','slots-11.ndjson','slots-12.ndjson']);
  });
});
