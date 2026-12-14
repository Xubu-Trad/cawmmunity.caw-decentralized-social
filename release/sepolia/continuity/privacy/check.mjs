// Offline source inventory only. No downloads, test execution or release transitions.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync} from 'node:fs';
import {posix} from 'node:path';

const root=new URL('../../../../',import.meta.url);
const base='release/sepolia/continuity/privacy/';
const read=path=>{
  assert.equal(posix.normalize(path),path);
  assert.match(path,/^[a-zA-Z0-9_][a-zA-Z0-9_./-]+$/);
  assert.ok(!path.split('/').includes('..'));
  const url=new URL(path,root);
  assert.ok(lstatSync(url).isFile(),path);
  return readFileSync(url);
};
const inventory=JSON.parse(read(base+'inventory.json'));
assert.equal(inventory.schema,'caw-privacy-inventory/1');
assert.equal(inventory.baseline,'8e00a687ed3d9e5116eaa01de0e3aec54cb39a55');
assert.equal(inventory.publicAcceptance,'NOT_RUN');

const text=read(base+'README.md').toString('utf8');
assert.ok(text.includes(inventory.baseline) && text.includes('Public acceptance NOT_RUN'));
const sources=new Set([base+'README.md',base+'check.mjs']);
const links=/\[([^\]\n]+)\]\(([^)\n]+)\)/g;
function target(link){
  assert.match(link,/^(?:\.\.\/){2,4}[\w./-]+$/);
  const key=posix.join(base,link);
  assert.ok(Object.hasOwn(inventory.files,key),'Unpinned '+key);
  sources.add(key);
  return key;
}
for(const [,label,link] of text.matchAll(links))target(link);
const ids=new Set();
for(const row of text.split('\n').filter(s=>s.startsWith('| R')&&/^\| R\d/.test(s))){
  const columns=row.slice(1,-1).split('|').map(s=>s.trim());
  assert.equal(columns.length,7);
  const [id,severity,owner,status,harm,followup,check]=columns;
  assert.ok(!ids.has(id) && /^R\d{2}$/.test(id));
  ids.add(id);
  assert.ok(['High','Critical'].includes(severity) && ['PARTIAL','OPEN'].includes(status));
  assert.ok(owner && harm && followup);
  const named=[...check.matchAll(links)];
  assert.equal(named.length,1,id+' requires a named local check');
  const [,name,path]=named[0];
  const file=target(path);
  assert.match(file,/(?:test-|\.test\.|funded-rehearsal\.mjs$)/);
  assert.ok(name.length>=10 && read(file).toString('utf8').includes(name),id+' test marker drift');
}
assert.deepEqual([...ids],Array.from({length:14},(_,i)=>'R'+String(i+1).padStart(2,'0')));
for(const group of ['Username NFT','Available balance, stake, earnings','Posts and references',
  'Likes, reCAWs, follows','Transaction in flight','Invitations, reader keys and messages',
  'Private history handoff','Pictures and indexes']){
  assert.ok(text.includes('| '+group+' |'),group);
}
assert.deepEqual([...sources].sort(),Object.keys(inventory.files).sort());
for(const file of sources)assert.equal(createHash('sha256').update(read(file)).digest('hex'),
  inventory.files[file],file+' changed. Review scope and evidence again.');
console.log(JSON.stringify({scope:'privacy source inventory only',files:sources.size,risks:ids.size,
  result:'PASS_WITHIN_SCOPE',liveOperatorsReviewed:false,behaviorTestsRun:false,publicAcceptance:'NOT_RUN'}));
