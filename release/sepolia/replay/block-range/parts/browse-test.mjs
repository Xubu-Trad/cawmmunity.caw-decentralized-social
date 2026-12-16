// Query the actual replays and compare every published historical point.
// The reference JSON is an assertion target. No read path consumes it.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {mkdtempSync,writeFileSync,rmSync,copyFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {readRecord} from './capture.mjs';
import {open} from './browse.mjs';

const [checker,lock,folder,anchor,expected,...extra]=process.argv.slice(2);
assert(!extra.length&&expected);
const read=(at,input=folder,tip=anchor)=>open(checker,lock,input,170,tip,at);
const old=read(19),now=read(20),later=read(97);
const a=old.account('nightjar'),b=now.account('nightjar');
assert.notEqual(a.owner,b.owner);
assert.equal(a.Epoch,'1');assert.equal(b.Epoch,'2');
assert.equal(a.Credit,b.Credit);assert.equal(a.Stake,b.Stake);
const original=old.find('@nightjar')[0];
assert.equal(original.author,a.owner);
assert.deepEqual(now.post(original.id),original);
assert.equal(later.find('@NightJar')[0].id,original.id);
assert(later.find(original.body).some(p=>p.id===original.id&&p.author===a.owner));
assert.equal(later.info.posts,3);
assert.equal(later.info.usernames,2);
assert.equal(later.account('daybreak').tokenId!==a.tokenId,true);
assert.throws(()=>later.account('unknown'));
assert.throws(()=>later.account('constructor'));
assert.throws(()=>later.post('0x'+'00'.repeat(32)));
assert.throws(()=>later.find(' '));
assert.throws(()=>later.find('x'.repeat(421)));
assert.throws(()=>read(171));
assert.throws(()=>read(97,folder,'0x'+'00'.repeat(32)));

const empty=mkdtempSync(join(tmpdir(),'untrusted-index-'));
try{
  writeFileSync(join(empty,'complete.json'),JSON.stringify(later.info));
  writeFileSync(join(empty,'index.json'),JSON.stringify({name:'injected'}));
  assert.throws(()=>read(97,empty));
  copyFileSync(join(folder,'blocks.rlp'),join(empty,'blocks.rlp'));
  assert.throws(()=>read(97,empty));
  symlinkSync(join(folder,'end.nodes'),join(empty,'end.nodes'));
  assert.throws(()=>read(97,empty));
}finally{rmSync(empty,{recursive:true,force:true})}

const ref=readRecord(expected);
assert.equal(ref.terminalHash,anchor);
assert.equal(ref.accountViews.length,11);
assert.equal(new Set(ref.accountViews.map(x=>x.height)).size,11);
for(const {height,sha256} of ref.accountViews){
  const got=read(height);
  assert.equal(got.info.comparison,sha256);
  assert.equal(got.info.directContractProofsAtSelection,height===170?4:0);
  assert.equal(got.info.terminal,later.info.terminal);
}
console.log(JSON.stringify({...later.info,viewsCompared:11,search:true,writerPreserved:true,
  missingSourceRejected:true,untrustedSummaryRejected:true,missingPostRejected:true},null,2));
