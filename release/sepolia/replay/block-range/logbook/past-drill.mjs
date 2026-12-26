// Optional room rehearsal. Only the invented public history. No remote inputs.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdirSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {observe} from './watch-core.mjs';
import {unpack} from './recover.mjs';
import {encode,names,put,privateDir} from './range-reader.mjs';
import {fixture} from './splice-fixture.mjs';

assert(process.platform==='linux'&&process.argv.length===3);
assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolate first');
const base=process.argv[2];
privateDir(base);
assert.equal(realpathSync(base),base);
assert.deepEqual(readdirSync(base),[]);
const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const {earlier,later}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));


const room=fileURLToPath(new URL('./range-room.py',import.meta.url));
function keep(name,value){
  const path=join(base,name);
  put(path,Buffer.isBuffer(value)?value:Buffer.from(value+'\n'));
  return path;
}
function directory(name){
  const path=join(base,name);
  mkdirSync(path,{mode:0o700});return path;
}
const {blocks,proofs}=unpack([later.held[1],later.held[3]],12);
const w=await observe({settings:later.settings,round:later.round,tip:blocks.get(12)[0].hash.slice(2)},
  null,async (method,[p,k])=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber')return blocks.get(Number(p))[0];
    assert.equal(method,'eth_getProof');assert.deepEqual(k,[]);
    return proofs.find(r=>r.address===p);
  });
assert.equal(w.reference,later.reference);
const fixed=[keep('parent',earlier.settings.origin.slice(2)),keep('roles',encode(earlier.settings.roles))];
const next=['12',keep('tip',w.tip),keep('next-round',later.round),keep('next-ref',later.reference),
  keep('next-seal',w.seal),keep('headers',w.headers),keep('programs',w.programs)];
function pack(label,x,parts=x.held){
  const folder=directory(label);
  names.forEach((n,i)=>put(join(folder,n),parts[i]));
  return [String(x.settings.end),...fixed,keep(label+'-round',x.round),keep(label+'-ref',x.reference),
    folder,keep(label+'-receipt',x.seal)];
}
const old=pack('held',earlier);
const mixed=later.held.slice();
mixed[2]=earlier.held[2];
const wrong=pack('no-last-receipt',later,mixed);
const repaired=pack('renewed',later);
function run(label,name,options,watch,expected){
  const out=directory(label);
  const result=spawnSync('python3',['-I','-B',room,watch?'past-page':'page',...options,out,...(watch??[])],
    {input:name+'\n',timeout:90000,encoding:'utf8',env:{PATH:process.env.PATH}});
  assert.equal(result.status,expected,'unexpected reader status '+label);
  assert(!/mist|fern|[0-9a-f]{40}/.test(result.stdout+result.stderr));
  if(expected===2){
    assert(!result.stdout&&result.stderr.includes('INCOMPLETE'));
    assert.deepEqual(readdirSync(out),[]);return;
  }
  const report=JSON.parse(result.stdout);
  const leaf=watch?'past-only.html':'private.html';
  assert.deepEqual(readdirSync(out),[leaf]);
  if(watch){
    assert.equal(report.scope,'PAST_ONLY_INCOMPLETE');assert.equal(report.verifiedThrough,11);
    assert.equal(report.observedThrough,12);assert.equal(report.completeRecovery,false);
  }else assert.equal(report.blocks,12);
}
run('damaged','mist',wrong,null,2);
run('cutoff','mist',old,next.slice(0,-1),2);
run('bad-reference','mist',old,next.with(3,keep('different','a'.repeat(64))),2);
run('wrong-name','sample',old,next,2);
for(const name of ['mist','fern']){
  run(name+'-prior',name,old,next,3);
  run(name+'-full',name,repaired,null,0);
}
console.log('Invented room only. Four refusals, two incomplete pages and two full controls.');
