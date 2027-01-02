// Simulated interruptions. No network traffic or participant inputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtempDisposableSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {hash} from './collect.mjs';

const tool=new URL('./public-pair.mjs',import.meta.url).href;
const script=`
  import fs from 'node:fs';
  import {syncBuiltinESMExports} from 'node:module';
  const [url,kind,step]=process.argv.slice(1),sync=fs.fsyncSync;
  let dirs=0;
  fs.fsyncSync=fd=>{
    if(!fs.fstatSync(fd).isDirectory())return sync(fd);
    dirs++;
    if(dirs===2&&step==='error')throw Error();
    sync(fd);
    if(dirs===1&&step==='early')process.exit(42);
    if(dirs===2&&step==='late')process.exit(43);
    if(dirs===2&&step==='change')fs.writeFileSync('READ-FIRST.txt','changed');
    if(dirs===1&&step==='collision')fs.writeFileSync('boundary-publicnode.json','keep');
  };
  syncBuiltinESMExports();
  const {writePublicPair}=await import(url);
  const path=n=>kind==='early'?n+'-early':'boundary-'+n;
  const pair=['publicnode','lodestar'].map(n=>JSON.parse(fs.readFileSync(new URL('direct-example/'+path(n)+'.json',url))));
  if(step==='swapped')pair.reverse();
  try{
    const result=writePublicPair(kind,pair);
    if(dirs!==2)process.exit(4);
    console.log(JSON.stringify(result));
  }catch{process.exitCode=2}
`;
function call(dir,kind,step='ok'){
  const run=spawnSync(process.execPath,['--input-type=module','-e',script,tool,kind,step],{
    cwd:dir,encoding:'utf8',timeout:15000});
  assert.equal(run.stderr,'');assert(!run.error&&!run.signal);
  if(run.status!==0)assert.equal(run.stdout,'');
  return run;
}
function view(dir){
  return Object.fromEntries(readdirSync(dir).sort().map(k=>[k,hash(readFileSync(join(dir,k)))]));
}
function fresh(fn){
  const d=mkdtempDisposableSync(join(tmpdir(),'public-outputs-'));
  try{return fn(d.path)}finally{d.remove()}
}

test('both public downloads leave a permanent caution, reject replacement and identify the exact bytes',()=>{
  for(const kind of ['boundary','early'])fresh(dir=>{
    const r=call(dir,kind);
    assert.equal(r.status,0);
    const names=['publicnode','lodestar'].map(n=>kind==='early'?n+'-early.json':'boundary-'+n+'.json');
    const v=view(dir);
    assert.equal(Object.keys(v).length,3);
    const note=readFileSync(join(dir,'READ-FIRST.txt'),'utf8');
    assert.match(note,/exit 0/);assert.match(note,/終了コード/);
    assert.deepEqual(JSON.parse(r.stdout),{pins:names.map(n=>v[n]),directorySynced:true,originalSaveProved:false});
    assert.equal(call(dir,kind).status,2);
    assert.deepEqual(view(dir),v);
  });
});
test('interrupted and failed final directory sync can leave identical downloads without a successful process report',()=>{
  const valid=fresh(dir=>{assert.equal(call(dir,'boundary').status,0);return view(dir)});
  for(const [step,code] of [['early',42],['late',43],['error',2],['change',2]])fresh(dir=>{
    assert.equal(call(dir,'boundary',step).status,code);
    const files=view(dir);
    if(step==='early')assert.deepEqual(Object.keys(files),['READ-FIRST.txt']);
    else if(step==='change')assert.notDeepEqual(files,valid);
    else assert.deepEqual(files,valid);
  });
});
test('unrelated files, reversed routes and collisions during the save stop without overwriting data',()=>{
  fresh(dir=>{
    assert.equal(call(dir,'boundary','swapped').status,2);
    assert.deepEqual(readdirSync(dir),[]);
    writeFileSync(join(dir,'existing'),'preserve');
    assert.equal(call(dir,'boundary').status,2);
    assert.deepEqual(readdirSync(dir),['existing']);
    assert.equal(readFileSync(join(dir,'existing'),'utf8'),'preserve');
  });
  fresh(dir=>{
    assert.equal(call(dir,'boundary','collision').status,2);
    assert.equal(readFileSync(join(dir,'boundary-publicnode.json'),'utf8'),'keep');
  });
});
