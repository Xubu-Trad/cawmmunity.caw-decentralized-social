// All data here is invented. No contact with a live network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {check,unbonded} from './compact-check.mjs';
import {split} from './pieces.mjs';
import {answer} from './project.mjs';
import {fromProofs} from './account.mjs';
import {start,next,repair} from './plan.mjs';
import {word,mapping,hash,data} from './trie.mjs';

const light={compact:true};
const encode=rows=>Buffer.from(rows.map(row=>JSON.stringify(row)+'\n').join(''));
const read=key=>readFileSync(new URL('../logbook/example/'+key,import.meta.url));
const frame=read('after.json'),headers=[split(frame).headers];
const roles=JSON.parse(frame)[3].map(row=>row.slice(0,2));
const pins={...JSON.parse(read('pins.json')),name:'mist',point:12};
const idle=unbonded();
const keyCount=rows=>rows.reduce((n,r)=>n+r.params[1].length,0);

test('eleven authenticated positions suffice in this unstaked example with positive credit and earnings',()=>{
  const {headers:h,roles:r,frame:f,pins:p}=idle;
  const eleven=start(h,r,p,light),thirteen=start(h,r,p);
  assert.equal(keyCount(eleven),11);assert.equal(keyCount(thirteen),13);
  const small=answer(f,p,eleven),big=answer(f,p,thirteen);
  const view=fromProofs(h,r,[small.raw],p);
  assert.equal(view.checkedSlots,11);
  assert.deepEqual(view.account,{owner:'0x'+('1234'.padStart(40,'0')),Epoch:'1',tokenId:hash(Buffer.from('ash')),
    Stake:'0',Credit:'790',Pending:'0',Rewards:'9',Direct:'42'});
  assert.equal(view.status,'INCOMPLETE_HISTORY');
  assert.equal(view.publicationsRead,false);
  assert.equal(view.operatorIndependenceProved,false);
  assert.deepEqual(view.account,fromProofs(h,r,[big.raw],p).account);
  assert.deepEqual(next(h,r,[small.raw],p),[]);
  assert.deepEqual(repair(h,r,[small.raw],p),[]);
  assert.ok(small.raw.length<big.raw.length);
});

test('any missing position, including zero stake, stops the view and asks only for its own proof',()=>{
  const {headers:h,roles:r,frame:f,pins:p}=idle;
  const initial=start(h,r,p,light),full=answer(f,p,initial);
  const complete=fromProofs(h,r,[full.raw],p);
  let repairs=0;
  for(const {params:[address,keys,selector]} of initial)for(const key of keys){
    const surviving=encode(full.responses.map(row=>({...row,
      storageProof:row.storageProof.filter(k=>row.address!==address||k.key!==key)}))
      .filter(row=>row.storageProof.length));
    assert.throws(()=>fromProofs(h,r,[surviving],p));
    const ask=repair(h,r,[surviving],p);
    assert.equal(ask.length,1);
    assert.deepEqual(ask[0].params,[address,[key],selector]);
    const res=answer(f,p,ask);
    assert.deepEqual(fromProofs(h,r,[res.raw,surviving],p),complete);
    assert.deepEqual(repair(h,r,[res.raw,surviving],p),[]);
    repairs++;
  }
  assert.equal(repairs,11);
});

test('no inferred zero or route on absent, unverified, unregistered or mixed proofs',()=>{
  const p={...idle.pins},first=start(idle.headers,roles,p,light);
  const {responses}=answer(idle.frame,p,first);
  const key='0x'+mapping(data(hash(Buffer.from(p.name))),2n).toString('hex');
  const entry=responses[2].storageProof.find(k=>k.key===key);
  assert.equal(entry.value,'0x0');
  entry.value='0x1';
  assert.throws(()=>repair(idle.headers,roles,[encode(responses)],p));
  assert.throws(()=>repair(idle.headers,roles,[answer(frame,pins,start(headers,roles,pins,light)).raw],p));
  const missing={...p,name:'elsewhere'};
  const unregistered=answer(idle.frame,missing,start(idle.headers,roles,missing,light));
  assert.throws(()=>repair(idle.headers,roles,[unregistered.raw],missing),/unregistered/);
  assert.throws(()=>start(headers,roles,p,light),/missing header 12/);
  assert.throws(()=>start(idle.headers,roles.toReversed(),p,light));
});

test('positive stake requests depth and index, then asks only for the remaining reward path',()=>{
  const initial=start(headers,roles,pins,light);
  const a=answer(frame,pins,initial);
  assert.throws(()=>next(headers,roles,[a.raw],pins),/missing holding path/);
  const lookup=repair(headers,roles,[a.raw],pins);
  assert.equal(lookup.length,1);assert.equal(keyCount(lookup),2);
  assert.deepEqual(lookup[0].params[1],[
    mapping(data(hash(Buffer.from(pins.name))),8n),word(10n)].map(k=>'0x'+k.toString('hex')));
  const meta=answer(frame,pins,lookup);
  for(const i of [0,1]){
    const rows=structuredClone(meta.responses);
    const lost=rows[0].storageProof.splice(i,1)[0];
    const pending=repair(headers,roles,[encode(rows),a.raw],pins);
    assert.equal(keyCount(pending),1);assert.equal(pending[0].params[1][0],lost.key);
  }
  const b=repair(headers,roles,[a.raw,meta.raw],pins);
  assert.ok(keyCount(b)>0);
  const rewards=answer(frame,pins,b);
  // A partial copy of the reward tree may arrive before the path metadata.
  const files=[rewards.raw,a.raw];
  assert.deepEqual(repair(headers,roles,files,pins),lookup);
  files.push(meta.raw);
  assert.deepEqual(repair(headers,roles,files,pins),[]);
  const view=fromProofs(headers,roles,files,pins);
  assert.equal(view.account.Pending,'5400'+'0'.repeat(18));
  assert.equal(view.status,'INCOMPLETE_HISTORY');
});

test('fast and compact have different round costs and verify identical amounts in all five invented views',()=>{
  const v=check(['example']);
  assert.equal(v.views.length,5);
  const [idle,...funded]=v.views;
  assert.deepEqual(idle.compact.slots,[11]);
  for(const row of funded){
    assert.deepEqual(row.compact.slots,[11,2,row.fast.slots[1]]);
    assert.equal(row.fast.unique,row.compact.unique);
  }
});

test('restart on disk with eleven proofs and no request for a redundant round',()=>{
  const root=mkdtempSync(join(tmpdir(),'caw-compact-')),created=[];
  const put=(n,s)=>{const p=join(root,n);writeFileSync(p,s,{flag:'wx',mode:0o600});created.push(p);return p;};
  try{
    const {headers:h,pins:p,frame:f}=idle;
    const manifest=put('roles',JSON.stringify(roles)),blocks=put('headers',h[0]);
    const run=(script,mode,args)=>spawnSync(process.execPath,[
      fileURLToPath(new URL('./'+script+'.mjs',import.meta.url)),mode,String(p.point),String(p.end),p.tip,p.binding,
      manifest,...args],{input:p.name+'\n',encoding:'utf8',timeout:30000});
    const a=run('plan','compact',[blocks]);
    assert.equal(a.status,0);
    const questions=a.stdout.trim().split('\n').map(x=>JSON.parse(x));
    assert.equal(keyCount(questions),11);
    const evidence=put('evidence',answer(f,p,questions).raw);
    const b=run('plan','repair',[evidence,'--',blocks]);
    assert.equal(b.status,0);assert.equal(b.stdout,'');
    const result=run('account','proofs',[evidence,'--',blocks]);
    assert.equal(result.status,0);
    assert.equal(JSON.parse(result.stdout).status,'INCOMPLETE_HISTORY');
  }finally{
    for(const p of created)unlinkSync(p);
    rmdirSync(root);
  }
});
