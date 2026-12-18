import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {unbonded} from './compact-check.mjs';
import {answer} from './project.mjs';
import {fromTables,fromProofs,fromTrialProofs} from './account.mjs';
import {trialRound} from './trial-rpc.mjs';
import {start} from './plan.mjs';
import {split} from './pieces.mjs';

const pack=rows=>Buffer.from(rows.map(r=>JSON.stringify(r)+'\n').join(''));
function fixture(retainZero=true){
  const x=unbonded({retainZero});
  const q=start(x.headers,x.roles,x.pins);
  const a=q.map(request=>{
    const responses=answer(x.frame,x.pins,[request]).responses;
    const result=responses.find(row=>!Array.isArray(row));
    for(const row of responses.filter(r=>Array.isArray(r))){
      const [tag,address,key,proof]=row;
      assert.equal(tag,'local-zero-v1');
      assert.equal(address,result.address);
      result.storageProof.push({key,value:'0x0',proof});
    }
    return {jsonrpc:'2.0',id:request.id,result};
  });
  return {...x,q,a};
}
function run(x){
  return trialRound(x.headers,x.roles,x.pins,pack(x.q),pack(x.a));
}
test('an explicit local trial accepts only a proved retained leaf. Exclusion stays ordinary',()=>{
  const x=fixture(),y=fixture(false);
  assert.throws(()=>fromProofs(x.headers,x.roles,[pack(x.a)],x.pins));
  const normalized=run(x);
  x.a.reverse();
  assert(run(x).equals(normalized));
  assert.throws(()=>fromProofs(x.headers,x.roles,[normalized],x.pins));
  const view=fromTrialProofs(x.headers,x.roles,[normalized],x.pins);
  assert.equal(view.trialZeroRecords,1);
  assert.equal(view.status,'INCOMPLETE_HISTORY');
  assert.equal(view.source,'TRIAL_PATHS');
  const {state}=split(x.frame);
  assert.deepEqual(view.account,fromTables([...x.headers,state],x.pins).account);
  assert(!run(y).includes('local-zero-v1'));
  const ordinary=fromProofs(y.headers,y.roles,[run(y)],y.pins);
  assert.deepEqual(view.account,ordinary.account);
  assert.equal(ordinary.source,'ETH_GET_PROOF');
});

test('a different block, account, round, key, value, proof or role cannot enter a local trial',()=>{
  const x=fixture();
  const wrong='0x'+'0b'.repeat(32);
  const zero=r=>r.a[2].result.storageProof.at(-1);
  const used=zero(x);
  assert.equal(used.value,'0x0');
  assert(used.proof.length>0);
  for(const change of [
    r=>r.pins.tip=wrong, r=>r.pins.binding='c'.repeat(64),
    r=>r.roles.reverse(), r=>r.q[0].params[2].blockHash=wrong,
    r=>r.q[0].params[2].requireCanonical=false,
    r=>r.q[2].params[1][0]=wrong, r=>r.q[1].params[2].height=12,
    r=>r.q[2].params[1].push(used.key), r=>r.q[1].method='eth_chainId',
    r=>r.q[1].id=r.q[0].id, r=>r.a[2].id=r.a[3].id,
    r=>r.a.push(r.a[2]),r=>r.a.pop(),r=>r.a[3].result.balance='0xf',
    r=>r.a[2].error={},r=>r.a[1].result.codeHash=wrong,
    r=>zero(r).value='0x1',r=>zero(r).extra=true,
    r=>zero(r).proof.pop(),r=>zero(r).key=r.a[2].result.storageProof[0].key,
    r=>r.a[2].result.storageProof[0].value='0x0',
    r=>zero(r).proof.push('0x80'),r=>r.a[2].result.storageHash=wrong,
    r=>r.a[0].result.address=r.roles[1][0],r=>zero(r).proof=Array(65).fill('0x'+'aa'.repeat(1024))
  ]){
    const r=structuredClone(x);r.headers=x.headers;
    change(r);
    assert.throws(()=>run(r),String(change));
  }
  const duplicate=Buffer.from(pack(x.a).toString().replace('"id":','"id":1,"id":'));
  assert.throws(()=>trialRound(x.headers,x.roles,x.pins,pack(x.q),duplicate));
});

test('local converter requires explicit selection, rejects damaged last reply without writing earlier private evidence',t=>{
  const temp=mkdtempDisposableSync(join(tmpdir(),'trial-answers-'));
  t.after(()=>temp.remove());
  const x=fixture(),{point,end,tip,binding}=x.pins;
  const record=(key,b)=>writeFileSync(join(temp.path,key),b,{mode:0o600});
  record('roles',JSON.stringify(x.roles));
  record('asks',pack(x.q));
  record('answers',pack(x.a));
  record('blocks',x.headers[0]);
  const invoke=mode=>spawnSync(process.execPath,[fileURLToPath(new URL('./trial-rpc.mjs',import.meta.url)),
    mode,String(point),String(end),tip,binding,'roles','asks','answers','--','blocks'],
    {cwd:temp.path,windowsHide:true,timeout:30000});
  const selected='--local-zero-v1';
  const ok=invoke(selected);
  assert.equal(ok.status,0,ok.stderr.toString());
  assert(ok.stdout.equals(run(x)));
  const wrong=invoke('proofs');
  assert.equal(wrong.status,2);
  assert.equal(wrong.stdout.length,0);
  x.a.at(-1).result.storageProof[0].proof=[];
  record('answers',pack(x.a));
  const rejected=invoke(selected);
  assert.equal(rejected.status,2);
  assert.equal(rejected.stdout.length,0);
  assert.doesNotMatch(rejected.stderr.toString(),/0x|trial-answers-|ash/);
});
