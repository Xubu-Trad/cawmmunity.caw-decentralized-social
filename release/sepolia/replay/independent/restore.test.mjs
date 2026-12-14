import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,readFileSync,rmSync,writeFileSync,existsSync} from 'node:fs';
import {extract} from './extract.mjs';
import {fixtures} from './fixtures.mjs';
import {unpack,restore} from './restore.mjs';
import {verifyLink} from './anchor.mjs';
import {recover} from './recover.mjs';

const beacon='0xed2e6e28caefa37b65bce61616ad553996d3c1a7a049ed1d1fef562f4a184a67';
const execution='0x1b8ceb9465d35b130e664f1d39b40d411f132e1598f59b6c5d57a9d3f089ff33';
const file=new URL('./link.json',import.meta.url);
const batches=process.env.CAW_BATCHES;
const json=path=>JSON.parse(readFileSync(path));
const local=name=>fileURLToPath(new URL(name,import.meta.url));

test('rebuild from pinned stateless inputs with no original RPC body, receipts or witness',
  {skip:!batches},async t=>{
    const dir=mkdtempSync(join(tmpdir(),'caw-eest-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const controls=join(dir,'controls');
    const link=await verifyLink(beacon,execution,file);
    execFileSync(process.execPath,[local('./sepolia-examples.mjs'),link.startingRoot,controls]);
    for(const [n,pin] of Object.entries(fixtures)){
      const batch=join(batches,pin.batch);
      const input=join(dir,n+'.json'),bad=join(dir,n+'-bad.json');
      const target=join(dir,n),proof=join(controls,n,'finality.json');
      await extract(n,batch,input);
      const bytes=readFileSync(input);
      const {execution:header}=json(proof);
      const {body,witness}=unpack(bytes,header);
      const earlier=n==='12332195';
      assert.deepEqual([body.transactions.length,witness.state.length,witness.codes.length,witness.headers.length],
        earlier?[105,4305,169,1]:[117,5868,206,1]);
      bytes[bytes.length-128]^=1;
      writeFileSync(bad,bytes);
      assert.throws(()=>unpack(bytes,header));
      await assert.rejects(extract(n,bad,target));
      assert.equal(existsSync(target),false);
      const report=await restore(beacon,execution,file,proof,input,target);
      assert.equal(report.hash,link.blocks[n]);
      assert.equal(report.receiptsRoot,header.receiptsRoot);
      assert.equal(report.stateRoot,header.stateRoot);
      assert.deepEqual([report.successful,report.reverted],earlier?[101,4]:[114,3]);
      const request=earlier?
        {kind:'transaction',sender:'0x8d1914de684e60af618920cdb0e9db157f520735',
          signingHash:'0x4371ac6dc80983f80e121b6371ecd6ab1e06917c58623178e9ab764c4eaad102'}:
        json(join(controls,'selector-76.json'));
      const r=await recover('replay',beacon,execution,file,request,[join(dir,'missing'),target]);
      assert.equal(r.executionReplayed,true);
      assert.equal(r.attempts[1].result,'PASS_WITHIN_SCOPE');
      assert.equal(r.transactionIndex,earlier?0:76);
      assert.equal(r.status,earlier?'SUCCESS':'REVERTED');
      assert.equal(r.signingEnabled,false);
      assert.equal(r.initialTrustEstablished,false);
    }
  });
