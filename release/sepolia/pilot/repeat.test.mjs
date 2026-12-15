import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {match,repeat,separate} from './repeat.mjs';

const reference=()=>JSON.parse(readFileSync(new URL('./results/execution.json',import.meta.url)));
const fresh=t=>{
  const dir=mkdtempSync(join(tmpdir(),'caw-reproduction-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
};

test('execution tape keeps the history branch and excludes all account snapshots',t=>{
  const dir=fresh(t),tape=join(dir,'copy');
  const write=(name,obj)=>writeFileSync(join(dir,name+'.json'),JSON.stringify(obj));
  const history={chainId:'0xaa36a7',ring:{block:12339359}};
  write('proof',{...history,before:{wei:'1'},after:{wei:'3'},latest:{wei:'6'},extra:'omit'});
  write('block',{height:1});
  write('receipts',[{height:1}]);
  separate(dir,tape);
  assert.deepEqual(readdirSync(tape).sort(),['block.json','history.json','receipts.json']);
  assert.deepEqual(JSON.parse(readFileSync(join(tape,'history.json'))),history);
  assert.throws(()=>separate(dir,tape),{code:'EEXIST'});
  write('proof',{chainId:history.chainId});
  assert.throws(()=>separate(dir,join(dir,'second')),/block history/);
});

test('binary provenance stays explicit and cannot override a different engine result',()=>{
  const x=reference(),pin=x.binarySha256;
  assert.equal(match(x,pin).sameBinary,true);
  const other='c'.repeat(64);
  assert.throws(()=>match(x,other),/binary pin/);
  x.binarySha256=other;
  const actual=match(x,other);
  assert.equal(actual.sameBinary,false);
  assert.equal(actual.referenceBinarySha256,pin);
  assert.equal(actual.localBinarySha256,other);
  for(const key of ['requestRoot','stateRoot','receiptsRoot','transactionsRoot','validationResult','scope']){
    assert.throws(()=>match({...x,[key]:'changed'},other));
  }
  x.receipts.matched--;
  assert.throws(()=>match(x,other));
});

test('missing engine or unrecognized input history gives no completion report',async t=>{
  const dir=fresh(t),work=join(dir,'out'),batch=join(dir,'missing');
  await assert.rejects(repeat(dir,batch,work,{}),/pinned execution/);
  writeFileSync(join(dir,'SHA256SUMS'),'not the selected history\n');
  await assert.rejects(repeat(dir,batch,work,{binary:'unused',binarySha256:'a'.repeat(64),
    eels:{source:'unused',python:'unused'}}),/input index/);
  assert.deepEqual(readdirSync(dir),['SHA256SUMS']);
});
