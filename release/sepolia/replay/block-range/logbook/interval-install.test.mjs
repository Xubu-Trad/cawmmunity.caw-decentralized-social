// Only the generated local control below uses a fault in a child process.
// The collector and reader have no kill switch or test-only acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {networkInterfaces,tmpdir} from 'node:os';
import {mkdirSync,mkdtempDisposableSync,readdirSync} from 'node:fs';
import {storeLocation} from './private-files.mjs';
import {names,openParts,encode,anchor,digest,put,rebuild} from './range-reader.mjs';
import {pieces} from './segment-control.mjs';
import {inputPin,validatePlan} from './interval-route.mjs';
import {intake} from './interval-intake.mjs';

const worker=`
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
const [url,when,...args]=process.argv.slice(1);
const rename=fs.renameSync;
fs.renameSync=(from,to)=>{
  if(!to.endsWith('/raw/11'))throw Error('unexpected install');
  if(when==='before')process.exit(71);
  rename(from,to);
  process.exit(72);
};
syncBuiltinESMExports();
const {intake}=await import(url);
await intake(args);
throw Error('missing stop');
`;
const asPin=s=>Buffer.from(s+'\n');
test('a process stopped on either side of installation leaves no partial interval in the reader folder',async()=>{
  assert.equal(process.platform,'linux');
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const lots=pieces([11,12]);
  const points=lots.map(({held,...point})=>point);
  const {settings,held,reference,round}=lots[0],last=lots[1].reference;
  const opts={...settings,tip:anchor(settings,held[1],held[3]).tip};
  const id=inputPin(points,last,[]);
  for(const when of ['before','after']){
    const temp=mkdtempDisposableSync(join(tmpdir(),'install-band-'));
    try{
      const path=n=>join(temp.path,n);
      const make=n=>{mkdirSync(path(n),{mode:0o700});return path(n)};
      const raw=make('raw'),pointsDir=make('points');
      const write=(f,s)=>put(path(f),asPin(s));
      write('latest',last);
      write('points/parent',settings.origin.slice(2));
      put(path('points/roles.json'),encode(settings.roles));
      for(const point of points){
        write('points/'+point.settings.end+'.round',point.round);
        write('points/'+point.settings.end+'.ref',point.reference);
      }
      const cache=storeLocation(path('cache'),asPin(validatePlan(points,last)),true);
      storeLocation(path('cache/.prior-11'),asPin(id),true);
      storeLocation(path('cache/11'),asPin(digest(['caw/range-extension/1',opts,id])),true);
      make('cache/11/ordinary');
      names.forEach((n,i)=>put(path('cache/11/ordinary/'+n),held[i]));
      const args=['install','offline','11,12',pointsDir,path('latest'),raw,cache,'11'];
      const url=new URL('./interval-intake.mjs',import.meta.url);
      const result=spawnSync(process.execPath,['--input-type=module','-e',worker,url.href,when,...args],
        {stdio:['ignore','pipe','pipe'],env:{},timeout:60000,maxBuffer:8192});
      assert.equal(result.error,undefined);
      assert.equal(result.signal,null);
      assert.equal(result.status,when==='before'?71:72);
      if(when==='before'){
        assert.deepEqual(readdirSync(raw),[]);
        assert.equal((await intake(args)).last,11);
      }
      assert.deepEqual(readdirSync(raw),['11']);
      const actual=rebuild(openParts(path('raw/11')),settings,round,reference);
      assert.deepEqual(actual.book,rebuild(held,settings,round,reference).book);
      await assert.rejects(intake(args));
    }finally{temp.remove()}
  }
});
