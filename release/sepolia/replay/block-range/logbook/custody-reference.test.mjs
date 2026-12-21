import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {example,serve} from './rehearsal.mjs';
import {unpack} from './recover.mjs';
import {data as bytes,hash,rlp} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {main,sample} from './custody-reference.mjs';

const file=k=>fileURLToPath(new URL(k,import.meta.url));
const [files,pins]=example(),round='1b'.repeat(32);
const [headers,receipts,proofs]=['blocks','receipts','proofs'].map(n=>file('example/'+n+'.ndjson'));
const setup=t=>{
  const dir=mkdtempDisposableSync(join(tmpdir(),'witness-'));
  t.after(()=>dir.remove());
  const save=(k,b)=>{const f=join(dir.path,k);writeFileSync(f,b,{mode:0o600,flag:'wx'});return f};
  const roles=save('roles',JSON.stringify(pins.roles));
  const ref=['reference','example',round,roles,'-'];
  return {dir,roles,save,ref,rows:[...ref,'records',headers,proofs]};
};

test('separate loopback observer and offline headers agree without any receipts or holder queries',async t=>{
  const {ref,roles}=setup(t),rpc=await serve(unpack(files,12),0);
  try{
    const value=await main([...ref,'--local',new URL(rpc.url).port]);
    assert.deepEqual(rpc.counts,{headers:13,proofs:4,receipts:0});
    assert.equal(rpc.requests,19);
    assert(!value.matchedOutsideValue&&!value.independentCustody);
    assert(!('tip' in value)&&!('binding' in value));
    const paired=await main(['match','example',round,roles,value.fingerprint,'records',proofs,headers]);
    assert(paired.matchedOutsideValue&&paired.privateOutput&&paired.end===12);
    assert.equal(paired.tip,pins.tip);
    assert.equal(paired.binding,pins.binding);
    assert(!paired.authenticatedChannelProved&&!paired.publicFinality&&!paired.roleSemanticsProved);
    assert.doesNotMatch(JSON.stringify(paired),/mist|fern|Writer|credit|Epoch|Direct|Stake|0x[a-f0-9]{40}"/);
  }finally{await rpc.stop()}
});

test('an invented retained directory needs no receipt to compare the observer value',async t=>{
  const {rows,dir}=setup(t);
  const x=await main(rows);
  const p=spawnSync(process.execPath,[file('custody-practice.mjs'),'--prepare-held'],
    {cwd:dir.path,env:{TMPDIR:dir.path},encoding:'utf8'});
  assert.equal(p.status,0);
  const folder=p.stdout.trim();
  assert(folder.startsWith(dir.path+'/'));
  const approved=await main(['match','example',round,join(folder,'roles'),x.fingerprint,
    'held',join(folder,'partial')]);
  assert(approved.matchedOutsideValue&&!approved.transactionHistoryChecked);
  assert.equal(approved.tip,pins.tip);
});

test('different round, binding or candidate history cannot release the expected pins',async t=>{
  const {rows,save,roles}=setup(t);
  const {fingerprint}=await main(rows);
  const reverse=save('other',JSON.stringify([...pins.roles].reverse()));
  const ask=['match','example',round,roles,fingerprint,'records',headers,proofs];
  for(const [i,bad] of [[1,'trial'],[2,'2c'.repeat(32)],[3,reverse],[4,'-'],[4,'3b'.repeat(32)]]){
    const args=ask.with(i,bad);
    await assert.rejects(main(args));
    const r=spawnSync(process.execPath,[file('custody-reference.mjs'),...args],{encoding:'utf8'});
    assert.equal(r.status,2);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,/^INCOMPLETE/);
    assert(!r.stderr.includes(fingerprint)&&!r.stderr.includes(roles));
  }
});

test('observers reject ambiguous data, missing headers, proof damage and unrequested transports',async t=>{
  const {ref,save}=setup(t);
  const lines=f=>readFileSync(f,'utf8').trim().split('\n');
  const h=lines(headers),p=lines(proofs);
  const broken=JSON.parse(p[0]);broken.accountProof=[];
  const choices=[[h.slice(1),p],[[h[0],...h],p],[h,[p[0],...p.slice(0,-1)]],
    [h,[JSON.stringify(broken),...p.slice(1)]],[[...h,'[]'],p]];
  for(const [i,[a,b]] of choices.entries()){
    const bad=(n,l)=>save(n+i,l.join('\n')+'\n');
    await assert.rejects(main([...ref,'records',bad('h',a),bad('p',b)]));
  }
  await assert.rejects(main([...ref,'records',headers,receipts]));
  for(const port of ['-1','65536','http://example.invalid','0','443','127.0.0.1:8545'])
    await assert.rejects(main([...ref,'--local',port]));
});

test('read-only sampling stops if the chain changes even at the same height',async()=>{
  const data=unpack(files,12),block=data.blocks.get(12)[0];
  const fields=ordinary(block);
  fields[12]=block.extraData==='0xab'?'0xac':'0xab';
  const alternative={...block,extraData:fields[12],hash:hash(rlp(fields.map(x=>bytes(x))))};
  ordinary(alternative);
  let reads=0;
  const rpc=async(m,p)=>{
    if(m==='eth_chainId')return '0xaa36a7';
    if(m==='eth_getProof')return data.proofs.find(x=>x.address===p[0]);
    assert.equal(m,'eth_getBlockByNumber');assert.equal(p[1],false);
    if(Number(p[0])===12&&++reads===2)return alternative;
    return data.blocks.get(Number(p[0]))[0];
  };
  await assert.rejects(sample(rpc,12,pins.roles),/moving history/);
  assert.equal(reads,2);
});
