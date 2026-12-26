// Linux, Node 24, disconnected network namespace.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,mkdtempDisposableSync,existsSync,statSync} from 'node:fs';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {fixture} from './splice-fixture.mjs';
import {names,bytes,encode,put,one,openParts,rebuild} from './range-reader.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const isolated=process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal);

test('cold restart uses only the earlier files and the suffix, with a separate receipt digest',
  {skip:isolated?false:'start in an offline Linux namespace',timeout:120000},()=>{
    const work=mkdtempDisposableSync(join(tmpdir(),'caw-split-'));
    try{
      const {earlier:a,later:b,tail}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
        ['before.json','after.json'].map(file));
      const loc=s=>join(work.path,s);
      const keep=(s,v)=>{put(loc(s),Buffer.isBuffer(v)?v:Buffer.from(v));return loc(s)};
      function files(s,data){
        mkdirSync(loc(s),{mode:0o700});
        for(const [i,k] of names.entries())put(join(loc(s),k),data[i]);
        return loc(s);
      }
      const input=['11','12',keep('parent',a.settings.origin.slice(2)),keep('roles',encode(a.settings.roles)),
        keep('first-round',a.round),keep('first-ref',a.reference),files('old',a.held),keep('old-seal',a.seal),
        keep('next-round',b.round),keep('next-ref',b.reference),files('new',tail),loc('retained')];
      function invoke(status,...args){
        const r=spawnSync(process.execPath,[fileURLToPath(new URL('./splice-files.mjs',import.meta.url)),...args],
          {env:{},encoding:'utf8',timeout:20000});
        assert.equal(r.status,status,r.stderr);
        assert(!/mist|fern|0x[0-9a-f]{40}/i.test(r.stdout+r.stderr));
        if(status){assert(!r.stdout);assert.match(r.stderr,/INCOMPLETE/);return;}
        assert(!r.stderr);
        return JSON.parse(r.stdout);
      }
      const held=invoke(0,'record',...input);
      const prior=one(loc('retained'),2048);
      assert.equal(statSync(loc('retained')).mode&0o777,0o600);
      const ref=keep('pin',bytes(prior)),bad=keep('incorrect','1'.repeat(64));
      invoke(2,'record',...input);
      invoke(2,'restore',...input,bad,loc('wrong'));
      invoke(2,'restore',...input,ref,loc('bad'),'unused-argument');
      assert(!existsSync(loc('bad'))&&!existsSync(loc('wrong')));
      const out=loc('out'),complete=invoke(0,'restore',...input,ref,out);
      assert.equal(complete.phase,'REOPENED_FOR_PRIVATE_READING');
      assert.equal(held.phase,'PRE_CUTOFF_RECORD_ONLY');
      assert.equal(complete.transferredEarlierWriters,1);
      invoke(2,'restore',...input,ref,out);
      assert(prior.equals(one(loc('retained'),2048)));
      const original=rebuild(b.held,b.settings,b.round,b.reference);
      const restored=rebuild(openParts(join(out,'ordinary')),b.settings,b.round,b.reference);
      assert(one(join(out,'receipt'),1024).equals(encode(restored.receipt)));
      assert.deepEqual(restored.book,original.book);
      assert.deepEqual(restored.byName('mist'),original.byName('mist'));
      assert.deepEqual(restored.byName('fern'),original.byName('fern'));
    }finally{work.remove()}
  });
