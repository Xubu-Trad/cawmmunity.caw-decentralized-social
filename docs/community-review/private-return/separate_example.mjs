// Single process, two serializations, two final holders. No outside source,
// witness records, real holder identities, usernames, credentials or traffic.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {constants,closeSync,linkSync,mkdirSync,mkdtempDisposableSync,openSync,
  readdirSync,readFileSync,renameSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fictional} from './replay-example.mjs';

const countCalls=process.argv.length===4&&process.argv[3]==='--privacy-test';
assert(countCalls||process.argv.length===3);
assert.equal(process.platform,'linux');
assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
const root=resolve(process.argv[2]);
const base=join(root,'release/sepolia/replay/block-range/logbook');
const {names,bytes,encode,digest,limits,commitment}=await import(pathToFileURL(join(base,'range-reader.mjs')).href);
const tool=join(import.meta.dirname,'check_separate.py');
const tmp=mkdtempDisposableSync('/dev/shm/caw-precheck-');
const audit=countCalls?(await import('./private_counts.mjs')).measure(tmp.path,'archive'):null;
const runReader=audit?.run??spawnSync;
const heights=[20,21,23,24,27,28,30];
const keys=[...names.map(n=>'ordinary/'+n),...heights.slice(0,-1).map(n=>'earlier/slots-'+n+'.ndjson')];
const results={matches:0,excluded:0,missing:0,resealed:0,disagree:0,unsafe:0};
const put=(d,key,b)=>writeFileSync(join(d,key),b,{mode:0o600,flag:'wx'});
const sub=(d,k)=>{const f=join(d,k);mkdirSync(f,{mode:0o700});return f};
const line=b=>Buffer.from(bytes(b)+'\n');
const altered=b=>{const x=Buffer.from(b);x[0]^=1;return x};
const cut=b=>Buffer.from(b.toString().trimEnd().split('\n').slice(1).join('\n')+'\n');

function make(id,sample,defect=''){
  const area=sub(tmp.path,id);
  const history=sub(area,'history'),outside=sub(area,'outside'),receipts=sub(area,'receipts');
  sub(history,'ordinary');sub(history,'earlier');
  const raw=sample.inputs.ordinary.slice();
  const previous=new Map(sample.earlier);
  let card=sample.inputs.card;
  if(defect==='first'){
    const c=JSON.parse(card);
    const tip=digest(['other earlier stop']),round=c.first[2];
    c.first=[20,tip,round,commitment({...limits('20',c.origin.slice(2),c.roles),tip:'0x'+tip},round)];
    card=encode(c);
  }
  if(defect==='crlf')raw[2]=Buffer.from(raw[2].toString().replaceAll('\n','\r\n'));
  for(const [i,file] of names.entries()){
    if(defect==='ordinary/'+file)raw[i]=i===0?encode('0x1'):cut(raw[i]);
    put(history,'ordinary/'+file,raw[i]);
  }
  for(const [h,file] of previous){
    const name='earlier/slots-'+h+'.ndjson';
    if(defect===name)previous.set(h,cut(file));
    put(history,name,previous.get(h));
  }
  // Even the negative controls get matching *file* receipts. Only a proof
  // replay can settle the supplied account and earlier-boundary claims.
  const seal=JSON.parse(sample.inputs.original);
  seal.backup=digest(['caw/held-range/1',names.map((n,i)=>[n,raw[i].length,bytes(raw[i])])]);
  if(defect==='result')seal.result=digest(['wrong replay result']);
  const original=encode(seal);
  const extra=JSON.parse(sample.inventory);
  extra.scope=digest(['caw/local-funded-edges/1','recording',bytes(card),bytes(original),heights]);
  extra.inventory=[...previous].map(([n,b])=>[n,b.length,bytes(b)]);
  if(defect==='compared')extra.compared=digest(['different accounts']);
  const inventory=encode(extra);
  if(!defect){
    assert(original.equals(sample.inputs.original));
    assert(inventory.equals(sample.inventory));
  }
  for(const [key,b] of Object.entries({card,original,inventory})){
    put(history,key,b);
    put(key==='card'?outside:receipts,key+'.pin',line(b));
  }
  return {history,outside,receipts};
}

function check({history,outside,receipts},kind,source=root,extra=['--archive-only']){
  const handles=[];
  try{
    for(const d of [receipts,outside])handles.push(d?openSync(d,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW):'ignore');
    const r=runReader('python3',['-I','-B',tool,source,...extra],{cwd:history,encoding:'utf8',
      stdio:['ignore','pipe','pipe',...handles],timeout:90000});
    const ok=kind==='matches';
    assert.equal(r.status,ok?0:2,kind+' '+results[kind]);
    assert.equal(r.stderr,'');
    assert.equal(r.stdout,ok?
      'ARCHIVE ONLY. Proofs, two ledgers and four post IDs agree. Original save unconfirmed. No origin, custody, witness, outage or finality proved.\n':
      'INCONCLUSIVE. Keep records local. Stop and review privately.\n');
    results[kind]++;
  }finally{for(const fd of handles)if(typeof fd==='number')closeSync(fd)}
}

try{
  const first=await fictional(root),different=await fictional(root,'b');
  const a=make('a',first),b=make('b',different),c=make('another-encoding',first,'crlf');
  const left=first.page(()=>'mist').view,right=different.page(()=>'mist').view;
  assert.notEqual(left.owner,right.owner);
  for(const k of ['credit','stake','direct','rewards','pending'])
    assert.deepEqual(left.checkpoints.map(x=>x[k]),right.checkpoints.map(x=>x[k]));
  assert(left.posts.some(p=>p.originalWriter!==p.currentHolder));
  assert(left.actions.some(a=>a.recipientAtAction&&a.recipientAtAction!==a.recipientNow));
  const one=JSON.parse(first.inputs.card),two=JSON.parse(different.inputs.card);
  assert.deepEqual(one.first,two.first);assert.notDeepEqual(one.last,two.last);
  assert.notDeepEqual(readFileSync(join(a.receipts,'original.pin')),readFileSync(join(c.receipts,'original.pin')));
  check(a,'matches');check(b,'matches');
  check({...c,outside:a.outside},'matches');
  check({...c,receipts:a.receipts},'disagree');
  check({...b,outside:a.outside},'disagree');
  check({...a,outside:b.outside},'disagree');
  check({...b,receipts:a.receipts},'disagree');
  check({...a,outside:null},'excluded');
  check({...a,receipts:null},'excluded');
  check(a,'excluded',sub(tmp.path,'missing-source'));
  check(a,'excluded',root,['unexpected']);
  check(a,'excluded',root,[]);
  check(a,'excluded',root,['--witness-record']);
  check(a,'excluded',root,['--archive-only','--witness-record']);
  put(a.history,'answer',Buffer.from('unexpected later record'));
  check(a,'excluded');unlinkSync(join(a.history,'answer'));
  for(const key of [...keys,'card','original','inventory','card.pin','original.pin','inventory.pin']){
    const dir=key==='card.pin'?a.outside:key.endsWith('.pin')?a.receipts:a.history;
    const file=join(dir,key),safe=join(tmp.path,'away');
    const data=readFileSync(file);
    renameSync(file,safe);
    check(a,'missing');
    put(dir,key,altered(data));check(a,'disagree');unlinkSync(file);
    renameSync(safe,file);
  }
  check({...a,outside:a.receipts},'unsafe');
  check({...a,receipts:a.history},'unsafe');
  const nested=sub(a.history,'nested');
  put(nested,'card.pin',readFileSync(join(a.outside,'card.pin')));
  check({...a,outside:nested},'unsafe');
  renameSync(nested,join(tmp.path,'moved-out'));
  const shared=join(tmp.path,'shared');
  linkSync(join(a.receipts,'original.pin'),shared);check(a,'unsafe');unlinkSync(shared);
  const alias=sub(tmp.path,'alias');
  symlinkSync(join(a.outside,'card.pin'),join(alias,'card.pin'));
  check({...a,outside:alias},'unsafe');
  put(a.receipts,'extra',Buffer.from('unexpected'));
  check(a,'unsafe');unlinkSync(join(a.receipts,'extra'));
  for(const key of [...keys,'first','result','compared']){
    check(make('invalid-'+results.resealed,first,key),'resealed');
  }
  check(a,'matches');
  assert.deepEqual(results,{matches:4,excluded:8,missing:17,resealed:14,disagree:21,unsafe:6});
  audit?.report();
  console.log('Fictional, one operator. No witness or custody evidence.',JSON.stringify(results));
}finally{tmp.remove()}
