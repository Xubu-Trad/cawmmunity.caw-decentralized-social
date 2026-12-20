// Paper data only. Match the whole-role recovery reported in issue #73.
// No live node, wallet, authority, or trusted account export.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {examples} from './combine-check.mjs';
import {start,repair,next} from './plan.mjs';
import {combine} from './combine.mjs';
import {fromProofs} from './account.mjs';
import {answer} from './project.mjs';

const list=examples();
const encode=rows=>Buffer.from(rows.map(x=>JSON.stringify(x)+'\n').join(''));
const fast={restoreStart:true};

function lost(x){
  const {headers,roles,frame,pins}=x;
  const initial=start(headers,roles,pins);
  const first=answer(frame,pins,initial);
  const held=encode(first.responses.filter((_,i)=>i!==2));
  return {initial,first,held};
}

test('restore a missing opening pool in one request and verify the same final view',()=>{
  for(const [i,x] of list.entries()){
    const {headers,roles,pins,frame}=x;
    const {initial,first,held}=lost(x);
    const expected=[first.raw];
    const path=next(headers,roles,expected,pins);
    if(path.length)expected.push(answer(frame,pins,path).raw);
    const full=fromProofs(headers,roles,expected,pins);
    assert.equal(full.status,'INCOMPLETE_HISTORY');
    for(const pack of [false,true])for(const restoreStart of [false,true]){
      const files=[pack?combine(headers,roles,[held],pins).bytes:held];
      const sizes=[], seen=new Set();
      while(true){
        const missing=repair(headers,roles,files,pins,{restoreStart});
        if(!missing.length)break;
        assert.equal(missing.length,1);
        const [address,keys,anchor]=missing[0].params;
        assert.equal(address,initial[2].params[0]);
        assert.deepEqual(anchor,initial[2].params[2]);
        assert.equal(anchor.requireCanonical,true);
        if(!sizes.length&&restoreStart)assert.deepEqual(missing[0].params,initial[2].params);
        for(const k of keys){assert(!seen.has(k));seen.add(k);}
        sizes.push(keys.length);
        assert(sizes.length<=3);
        files.push(answer(frame,pins,missing).raw);
        if(pack)files.splice(0,files.length,combine(headers,roles,files,pins).bytes);
      }
      const depth=i?path[0].params[1].length:0;
      if(i)assert([3,4].includes(depth));
      assert.deepEqual(sizes,i?(restoreStart?[8,depth]:[6,2,depth]):[restoreStart?8:6]);
      const view=fromProofs(headers,roles,files,pins);
      assert.deepEqual(view.account,full.account);
      assert.equal(view.status,'INCOMPLETE_HISTORY');
    }
  }
});

test('restore only missing keys, including when an unstaked proof is already present',()=>{
  for(const [i,x] of list.entries()){
    const {headers,roles,pins,frame}=x;
    const {initial,first}=lost(x);
    const pool=first.responses[2];
    for(const keep of [[1],[4],[1,4],[4,7],[0,2,3,5,6],[1,2,3,4,5,6,7]]){
      const partial=structuredClone(first.responses);
      partial[2].storageProof=keep.map(j=>pool.storageProof[j]);
      const files=[encode(partial)];
      const compact=start(headers,roles,pins,{compact:true})[2].params[1];
      const wanted=i===0&&keep.includes(1)?compact:initial[2].params[1];
      const sent=new Set(partial[2].storageProof.map(p=>p.key));
      const missing=repair(headers,roles,files,pins,fast);
      assert.equal(missing.length,1);
      assert.deepEqual(missing[0].params,[initial[2].params[0],
        wanted.filter(k=>!sent.has(k)),initial[2].params[2]]);
    }
    if(i===0){
      const zero=answer(frame,pins,start(headers,roles,pins,{compact:true})).raw;
      assert.deepEqual(repair(headers,roles,[zero],pins,fast),[]);
    }
  }
});

test('fresh process tells a recoverable gap from invalid proofs, even after a valid duplicate',t=>{
  const dir=mkdtempSync(join(tmpdir(),'first-round-'));
  const paths=new Set();
  const put=(name,raw)=>{
    const p=join(dir,name);
    paths.add(p);
    writeFileSync(p,raw,{mode:0o600});
    return p;
  };
  t.after(()=>{for(const p of paths)unlinkSync(p);rmdirSync(dir);});
  for(const x of [list[1],list[4]]){
    const {headers,roles,pins,frame}=x;
    const {initial,first,held}=lost(x);
    const compact=answer(frame,pins,start(headers,roles,pins,{compact:true})).raw;
    function run(mode,proof,tip=pins.tip){
      const ret=spawnSync(process.execPath,[fileURLToPath(new URL('./plan.mjs',import.meta.url)),
        mode,String(pins.point),String(pins.end),tip,pins.binding,put('roles',JSON.stringify(roles)),
        put('held',proof),'--',put('headers',headers[0])],
        {input:pins.name+'\n',encoding:'utf8',timeout:20000});
      assert.ifError(ret.error);
      assert.doesNotMatch(ret.stderr,/0x|fern|mist|first-round-|ndjson/);
      if(ret.status!==0){assert.equal(ret.status,1);assert.equal(ret.stdout,'');}
      return ret;
    }
    for(const mode of ['next','trial-next']){
      for(const [raw,detail] of [[held,'account'],[compact,'storage']]){
        const r=run(mode,raw);
        assert.equal(r.status,1);
        assert(r.stderr.includes('Missing '+detail+' proof'));
        assert(r.stderr.includes('plan.mjs '+(mode==='next'?'repair':'trial-repair')+' again'));
      }
    }
    const rapid=run('repair-start',held);
    assert.equal(rapid.status,0);
    assert.deepEqual(JSON.parse(rapid.stdout).params,initial[2].params);
    const duplicate=structuredClone(first.responses[1]);
    duplicate.storageProof[0].value='0xdead';
    for(const mode of ['next','repair-start','trial-next']){
      for(const r of [run(mode,Buffer.concat([held,encode([duplicate])])),run(mode,held,'0x'+'ff'.repeat(32))]){
        assert.equal(r.status,1);
        assert.doesNotMatch(r.stderr,/repair|again|[Mm]issing/);
      }
    }
  }
});

test('both kinds of six-key partial pool reply need one pair, then the reward path',()=>{
  let runs=0;
  for(const {headers,roles,pins,frame} of list.slice(1)){
    const all=start(headers,roles,pins);
    const a=answer(frame,pins,all);
    const keys=all[2].params[1];
    const path=next(headers,roles,[a.raw],pins);
    const expected=fromProofs(headers,roles,[a.raw,answer(frame,pins,path).raw],pins);
    for(const omit of [[6,7],[4,7]])for(const pack of [false,true])for(const restoreStart of [false,true]){
      const rows=structuredClone(a.responses);
      const absent=omit.map(i=>keys[i]);
      rows[2].storageProof=rows[2].storageProof.filter(p=>!absent.includes(p.key));
      assert.equal(rows[2].storageProof.length,6);
      const files=[encode(rows)];
      if(pack)files[0]=combine(headers,roles,files,pins).bytes;
      assert.throws(()=>fromProofs(headers,roles,files,pins),/missing holding path/);
      const ask=repair(headers,roles,files,pins,{restoreStart});
      assert.equal(ask.length,1);
      assert.deepEqual(ask[0].params,[roles[2][0],absent,all[2].params[2]]);
      const response=answer(frame,pins,ask);
      // Either value may arrive alone. Only the other one is needed.
      for(let i=0;i<2;i++){
        const partial=structuredClone(response.responses);
        const [missing]=partial[0].storageProof.splice(i,1);
        const again=repair(headers,roles,[...files,encode(partial)],pins,{restoreStart});
        assert.deepEqual(again.map(q=>q.params[1]),[[missing.key]]);
      }
      files.push(response.raw);
      const rest=repair(headers,roles,files,pins,{restoreStart});
      assert.deepEqual(rest.map(q=>q.params),path.map(q=>q.params));
      files.push(answer(frame,pins,rest).raw);
      assert.deepEqual(repair(headers,roles,files,pins,{restoreStart}),[]);
      assert.deepEqual(fromProofs(headers,roles,files,pins),expected);
      runs++;
    }
  }
  assert.equal(runs,32);
});
