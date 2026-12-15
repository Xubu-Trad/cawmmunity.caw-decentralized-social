import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,readdirSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {archive} from './archive.mjs';

const tool=fileURLToPath(new URL('archive.mjs',import.meta.url));
const root='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const source=process.env.CAW_PORTABLE_BLOCK;
const options={skip:source?false:'Set CAW_PORTABLE_BLOCK to the four source files for block 12333044.'};
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'caw-archive-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('no default endpoint or accidental funded fallback',async t=>{
  const destination=join(temp(t),'none');
  for(const args of [
    ['collect','beacon',root,'missing',destination],
    ['verify','beacon',root,'missing','https://example.com'],
    ['rebuild','funded',root,'missing','record',destination],
    ['collect','funded',root,'missing','record',destination,'https://example.com'],
    ['bad','beacon',root,'missing']
  ]){
    const cli=spawnSync(process.execPath,[tool,...args],{encoding:'utf8',input:'{"digest":"private","digest":"other"}'});
    assert.equal(cli.status,1);
    assert.equal(cli.stdout,'');
    assert.match(cli.stderr,/^INCOMPLETE/);
    assert.doesNotMatch(cli.stderr,/private|example.com/);
    assert.equal(existsSync(destination),false);
  }
});

test('standalone copy verifies offline and rejects a substituted proof',options,async t=>{
  const destination=join(temp(t),'portable');
  const old=globalThis.fetch;
  let requests=0;
  globalThis.fetch=async()=>{requests++;throw Error('Offline');};
  t.after(()=>{globalThis.fetch=old;});
  const packet=await archive({mode:'rebuild',root,source,destination});
  assert.deepEqual(readdirSync(destination).sort(),
    ['beacon-reads.json','block.json','finality.json','receipts.json','witness.json']);
  assert.equal(packet.receiptsReplayed,117);
  assert.equal(packet.block,12333044);
  assert.equal(packet.details.previousTime,1797117024);
  assert.equal(packet.details.timestamp,1797215316);
  assert.equal(packet.details.beaconStorageVerified,true);
  assert.equal(packet.reads,2);
  for(const flag of ['signingEnabled','deploymentEnabled','initialTrustEstablished','freshAuthority',
    'publicCawDeploymentVerified'])assert.equal(packet[flag],false);
  const offline=await archive({mode:'verify',root,source:destination});
  assert.deepEqual(offline.details,packet.details);
  assert.equal(offline.transcriptSha256,packet.transcriptSha256);
  assert.deepEqual(offline.attempts,[]);
  const tape=join(destination,'beacon-reads.json');
  const rows=JSON.parse(readFileSync(tape));
  rows[1].response=rows[0].response;
  writeFileSync(tape,JSON.stringify(rows));
  await assert.rejects(archive({mode:'verify',root,source:destination}));
  assert.equal(requests,0);
});

test('wrong checkpoint or incomplete witness prevents all external reads',options,async t=>{
  const dir=temp(t);
  const destination=join(dir,'none');
  for(const name of ['finality','block','receipts']){
    copyFileSync(join(source,name+'.json'),join(dir,name+'.json'));
  }
  writeFileSync(join(dir,'witness.json'),'{}');
  const old=globalThis.fetch;
  let requests=0;
  globalThis.fetch=async()=>{requests++;throw Error('Offline');};
  t.after(()=>{globalThis.fetch=old;});
  const opts={mode:'collect',root,source,destination,providers:['https://example.com']};
  await assert.rejects(archive({...opts,root:'0x'+'11'.repeat(32)}));
  await assert.rejects(archive({...opts,source:dir}));
  assert.equal(existsSync(destination),false);
  assert.equal(requests,0);
});
