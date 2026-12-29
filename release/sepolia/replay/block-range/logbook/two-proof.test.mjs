import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,mkdirSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {rawData} from './custody-archive-fixture.mjs';
import {replies} from './custody-sample.mjs';
import {main as outside} from './custody-reference.mjs';
import {nextPaths} from './custody-paths.mjs';
import {allTrialViews,bindingOf} from './recover.mjs';
import {plan,index,repair} from './row-index.mjs';
import {put,encode,one,bytes} from './range-reader.mjs';
import {context,profile} from './range-pair.mjs';
import {project} from './reading-model.mjs';
import {restore} from './two-proof.mjs';

async function example(job){
  const temp=mkdtempDisposableSync(join(realpathSync(tmpdir()),'two-states-'));
  try{
    const s=rawData('example'),end=s.end,round='b'.repeat(64);
    const folder=join(temp.path,'held'),key=k=>join(folder,k+'.ndjson');
    mkdirSync(folder,{mode:0o700});
    const parent=join(temp.path,'parent'),programs=join(temp.path,'programs');
    put(parent,Buffer.from(s.parts.blocks.get(1)[0].parentHash.slice(2)));
    put(programs,encode(s.roles));
    put(join(folder,'chain-id.json'),encode('0xaa36a7'));
    for(const [i,k] of ['blocks','receipts','proofs'].entries())put(key(k),s.raw[i]);
    const {fingerprint:reference}=await outside(['reference','example',round,programs,'-',
      'records',key('blocks'),key('proofs')]);
    const history=allTrialViews(s.raw,{end,binding:bindingOf(s.roles),tip:s.parts.blocks.get(end)[0].hash});
    for(const n of s.points){
      const repliesAt=replies(s).get(s.parts.blocks.get(n)[0].hash);
      const data=[];
      for(let i=0;i<3;i++){
        const group=nextPaths(history,n,'paths',data);
        if(group.complete)break;
        for(const req of group.missing)data.push((await repliesAt(req)).result);
      }
      put(key('slots-'+n),Buffer.concat(data.map(encode)));
    }
    const args={linked:false,legacy:false,n:String(end),parent,programs,round,reference,folder};
    return await job(changes=>restore({...args,...changes}),key,temp.path);
  }finally{temp.remove()}
}

test('reopen six responses with both storage heights before choosing a name',()=>example(async open=>{
  const a=await open(),b=await open();
  assert.deepEqual(a.receipt,b.receipt);
  assert.deepEqual(a.book,b.book);
  assert.deepEqual(a.report.checkedStorageHeights,[11,12]);
  assert.equal(a.report.independentCustody,false);
  assert(!a.report.transactionAssociation&&!a.report.publicFinality&&!a.report.eligibleForWitness);
  assert.throws(()=>a.byName('gone'));
  const m=project(a.book,b.byName('mist'),a.binding);
  const first=m.posts.find(x=>x.sequence===1);
  assert.notEqual(first.originalWriter,first.currentHolder);
  assert.equal(first.currentHolder,m.owner);
  assert.equal(m.linked,false);
  assert(m.actions.every(x=>x.network===null));
  assert.deepEqual(m.checked,[11,12]);
}));

test('earlier and later storage are independently required even after a successful opening',()=>example(async(open,key)=>{
  const a=await open();
  for(const [bad,good] of [[11,12],[12,11]]){
    const file=key('slots-'+bad),intact=one(file,2<<20);
    writeFileSync(file,one(key('slots-'+good),2<<20));
    await assert.rejects(open());
    writeFileSync(file,intact.subarray(intact.indexOf(10)+1));
    await assert.rejects(open());
    writeFileSync(file,intact);
    assert.deepEqual((await open()).receipt,a.receipt);
  }
}));

test('a valid reply in a new byte order needs a new private seal',()=>example(async(open,key)=>{
  const a=await open(),file=key('slots-12');
  const raw=one(file,2<<20).toString().trim().split('\n');
  writeFileSync(file,raw.reverse().join('\n')+'\n');
  const b=await open();
  assert.notEqual(b.receipt.archive,a.receipt.archive);
  assert.equal(b.receipt.result,a.receipt.result);
  writeFileSync(file,raw.concat(raw[0]).join('\n')+'\n');
  await assert.rejects(open());
}));

test('another parent, reference, work profile or omitted signed archive cannot be substituted',()=>example(async(open,_key,folder)=>{
  const bad=join(folder,'changed');
  put(bad,Buffer.from('f'.repeat(64)));
  for(const change of [{parent:bad},{round:'e'.repeat(64)},{reference:'f'.repeat(64)},
    {legacy:true},{linked:true},{binary:'ignored'},{n:'012'},{n:'170'}])await assert.rejects(open(change));
}));

test('new proof profiles cannot reuse another evidence plan or qualify a legacy rehearsal',()=>{
  const modes=['practice','reopened','linked-practice','linked-reopened','two-practice','two-reopened',
    'two-linked-practice','two-linked-reopened','legacy-practice','legacy-linked-practice'];
  const plans=modes.map(k=>context(k,'f'.repeat(40),170,'a'.repeat(64),'b'.repeat(64)));
  assert.equal(new Set(plans).size,modes.length);
  for(const [mode,n] of [['two-reopened',12],['two-linked-reopened',12],['legacy-reopened',170],
    ['legacy-linked-reopened',170],['two-linked-practice',14],['legacy-practice',12],['linked-two-practice',170]])
    assert.throws(()=>profile(mode,n));
});

test('rebuild both proof heights from different damaged disks without a new seal',()=>example(async(open,key,folder)=>{
  const original=await open();
  const seal=encode(original.receipt),held=plan(seal,bytes(seal));
  const parts=[encode('0xaa36a7'),...['blocks','receipts','proofs','slots-11','slots-12']
    .map(k=>one(key(k),2<<20))];
  const list=index(held,parts);
  const a=parts.with(2,null).with(4,null),b=parts.with(0,null).with(1,null).with(5,null);
  const combine=(left,right)=>repair(held,list,bytes(list),left,right);
  for(const lost of [a,b])assert(!combine(lost,lost).parts);
  assert(!combine(a,b.with(4,parts[5])).parts);
  const result=combine(a,b);
  assert.equal(result.report.both,4);
  assert(result.report.complete&&!result.report.semanticReplay&&!result.report.independentCustody);
  const dst=join(folder,'replacement');
  mkdirSync(dst,{mode:0o700});
  held.files.forEach((name,i)=>put(join(dst,name),result.parts[i]));
  const after=await open({folder:dst});
  assert.deepEqual(after.receipt,original.receipt);
  assert.deepEqual(after.book,original.book);
  assert.deepEqual(after.report.checkedStorageHeights,[11,12]);
  assert.deepEqual(after.byName('mist'),original.byName('mist'));
}));
