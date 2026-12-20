import assert from 'node:assert/strict';
import test from 'node:test';
import {address} from '../../pilot/roots.mjs';
import {later} from './acquire-accounts.mjs';
import {missing} from './shuffled-pilot.mjs';
import {mkdtempDisposableSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {parseFill,refill,writer,priorRows} from './refill.mjs';

const d=n=>n.toString(16).padStart(64,'0');
const first={height:later,hash:'0x'+d(1),stateRoot:'0x'+d(2)};
const second={height:later+400,hash:'0x'+d(3),stateRoot:'0x'+d(4)};
const args=['--repair-online','publicnode','partial','repair','--join',d(9),'body','receipts',
  'verify','8','tenderly','policy','history','one',d(1),'two',d(2),'three',d(3),d(31),
  'four',d(4),d(41),'five',d(5),d(51),'six',d(6),'seven',d(7),d(71),'eight',d(8),d(81)];

test('refill requires a separate destination, retained history and a named public service',()=>{
  assert.equal(parseFill(args).cold,false);
  const start=args.with(0,'--start-online').with(2,'tenderly');
  assert.equal(parseFill(start).cold,true);
  for(const a of [args.with(0,'--get'),args.with(1,'https://other.invalid'),args.with(3,'./partial'),
    args.with(3,'./body'),args.with(2,'receipts'),args.with(4,'--fetch'),args.with(8,'current'),
    args.slice(0,-1),start.with(2,'publicnode'),start.with(2,'none')])assert.throws(()=>parseFill(a));
});
test('the only initial requests are for the public pilot, at the two authenticated hashes',async()=>{
  assert.deepEqual(missing([],first,second),[first,second].map(({height,hash})=>
    ({height,hash,role:'pilot',target:address})));
  const calls=[];
  await assert.rejects(()=>refill([],first,second,async(m,p)=>{
    calls.push([m,p]);
    return m==='eth_chainId'?'0xaa36a7':{address,accountProof:[]};
  }),/unknown or ambiguous/);
  assert.deepEqual(calls,[['eth_chainId',[]],['eth_getProof',[address,[],{blockHash:first.hash,requireCanonical:true}]]]);
});
test('unexpected evidence, wrong network or wrong address cannot trigger a different target',async()=>{
  let count=0;
  for(const rows of [Array(8),Array(9),[null],[{address:'0x01'}]]){
    await assert.rejects(()=>refill(rows,first,second,async()=>++count));
  }
  assert.equal(count,0);
  await assert.rejects(()=>refill([],first,second,async()=>{count++;return '0x1'}));
  assert.equal(count,1);
  await assert.rejects(()=>refill([],first,second,async m=>{
    count++;return m==='eth_chainId'?'0xaa36a7':{address:'0x'+'00'.repeat(20)};
  }),/unexpected account/);
  assert.equal(count,3);
});

test('resuming requires a separate copy and reuses only ordinary proof candidates',()=>{
  const next=['--resume-online','tenderly','panda','prior','new',...args.slice(4)];
  const p=parseFill(next);
  assert.equal(p.saved,'prior');assert.equal(p.out,resolve('new'));assert.equal(p.other,'panda');
  for(const v of [next.with(4,'./prior'),next.with(3,'body'),next.with(1,'panda'),
    next.with(2,'unlisted'),next.slice(1)])assert.throws(()=>parseFill(v));
});
test('a partial staging file never counts, final rows cannot be overwritten or linked to another path',()=>{
  const dir=mkdtempDisposableSync(join(tmpdir(),'caw-refill-'));
  try{
    const out=join(dir.path,'attempt'),save=writer(out);
    assert.throws(()=>writer(out));
    assert.throws(()=>priorRows(out));
    const candidates=join(out,'candidates');
    writeFileSync(join(candidates,'.partial-incomplete'),'not a row');
    assert.throws(()=>priorRows(out));
    save({n:1},0);
    assert.throws(()=>save({n:2},0));
    assert.deepEqual(priorRows(out),[{n:1}]);
    assert.throws(()=>save({n:3},8));
    assert.throws(()=>save({n:3},'../somewhere'));
    symlinkSync(join(candidates,'0.json'),join(candidates,'1.json'));
    assert.throws(()=>priorRows(out));
  }finally{dir.remove()}
});
