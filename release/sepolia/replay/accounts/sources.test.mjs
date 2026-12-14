import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {derive,inspect,locate,sample,verifySource} from './sources.mjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
const configFile=path('./operators.example.json');
const config=JSON.parse(readFileSync(configFile));
const data=JSON.parse(readFileSync(path('./record/source.json')));
const pin='97571f9a5d23fd918ee75c5096b39eb7ef908910c0acdc26eb7402ccf6c5af74';
const configSha256='2b7da3daeb7d88a62e0892862a12a49dbd959b66c6968a17322bda0e4d312e11';
const sourceSha256='bc078bbf116f7ceb5d50fa300f5df0015f4d28130546c55455e5895e034f5ac1';
const pins={configFile,pin,sourceSha256,configSha256,dir:path('./record'),periods:process.env.CAW_PERIODS};
const wrong='0'.repeat(64);

test('derive only from the selected child of the exact epoch boundary',()=>{
  const p=derive(config,data);
  assert.equal(p.slot,11794848);
  assert.equal(p.root,data.child.parentBeaconBlockRoot);
  assert.equal(p.prior.slot,11794304);
  assert.deepEqual(p,JSON.parse(readFileSync(path('./record/policy.json'))));
});

for(const [title,edit] of [
  ['altered discovery URL',x=>x.recent.url+='?new=1'],
  ['redirected comparator',x=>x.older.url=x.recent.url],
  ['third discovery source',x=>x.fallback=x.older],
  ['reused key',x=>x.authorities[0].spki=x.older.spki],
  ['malformed key',x=>x.recent.spki='0xbeef'],
  ['missing authority',x=>x.authorities.pop()],
  ['duplicate authority',x=>x.authorities[0].origin=x.authorities[1].origin],
  ['reused archive',x=>x.archive=x.execution],
  ['host alias',x=>x.archive=x.execution+'.'],
  ['new path',x=>x.execution+='/rpc']
])test('reject '+title,()=>{
  const input=structuredClone(config);
  edit(input);
  assert.throws(()=>inspect(input));
});

for(const [title,edit] of [
  ['wrong chain',x=>x.chain='0x1'],
  ['unexpected evidence field',x=>x.link='other'],
  ['invalid tip',x=>x.tip.hash='0x'+wrong],
  ['changed beacon root',x=>x.child.parentBeaconBlockRoot=x.earlier.root],
  ['same-height child',x=>x.child=x.epoch],
  ['skipped epoch',x=>x.epoch=x.child],
  ['old tip',x=>x.at+=7200],
  ['tip in future',x=>x.at=Number(x.tip.timestamp)-1],
  ['old comparator',x=>x.earlier.slot-=8192],
  ['identical comparator',x=>x.earlier.root=x.child.parentBeaconBlockRoot],
  ['unaligned comparator',x=>x.earlier.slot--],
  ['future comparator',x=>x.earlier.slot+=1024]
])test('stop before enrollment on '+title,()=>{
  const evidence=structuredClone(data);
  edit(evidence);
  assert.throws(()=>derive(config,evidence));
});

test('bounded child search tolerates unrelated missed slots',async()=>{
  for(let skip=0;skip<57;skip++){
    const slots=Array.from({length:128},(_,i)=>256+i).filter(s=>s<322 || s>=322+skip);
    const numbers=slots.map((slotNumber,i)=>({number:i+500,slotNumber}));
    let calls=0;
    const result=await locate(numbers.at(-1),async n=>{calls++;return numbers[n-500]});
    assert.equal(result.slotNumber,321);
    assert.ok(calls<=7);
  }
});
test('no child or wrong returned height stops search',async()=>{
  const tip={number:590,slotNumber:383};
  await assert.rejects(locate(tip,async number=>({number,slotNumber:number-207-(number<=528?1:0)})),/missing child/);
  await assert.rejects(locate(tip,async number=>({number:number+1,slotNumber:321})),/height/);
});
test('early failure never consults a backup route',async()=>{
  const calls=[];
  await assert.rejects(sample(config,configSha256,async (src,m)=>{calls.push(m);return '0x1'}),/wrong chain/);
  assert.deepEqual(calls,['eth_chainId']);
});
for(const key of ['configSha256','sourceSha256','pin'])test('out-of-band '+key+' is mandatory',async()=>{
  await assert.rejects(verifySource({...pins,[key]:wrong}),/separate digest/);
});
