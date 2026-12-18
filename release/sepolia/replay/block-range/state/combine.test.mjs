import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {examples,compare} from './combine-check.mjs';
import {combine} from './combine.mjs';
import {answer} from './project.mjs';
import {start,repair} from './plan.mjs';
import {fromProofs} from './account.mjs';
const rows=items=>Buffer.from(items.map(x=>JSON.stringify(x)+'\n').join(''));
const bytes=x=>Buffer.from(JSON.stringify(x)+'\n');
const all=examples(), {frame,pins,headers,roles}=all[1];
const queries=start(headers,roles,pins);
const first=answer(frame,pins,queries);
const fold=(raws,options=pins)=>combine(headers,roles,raws,options);

test('all public examples can move as ordinary proofs and reopen without a special reader',()=>{
  const report=compare();
  assert.equal(report.viewsRechecked,10);
  assert(report.cases.some(c=>c.compact.inputRecords>c.compact.outputRecords));
  for(const c of report.cases){
    if(c.compact.rounds>1) {
      assert(c.equalBundle);
      assert(c.compact.outputBytes<c.compact.inputBytes);
    }
  }
});
test('sort and deduplicate only after validating even the last repeated response',()=>{
  const twice=[first.raw,rows([...first.responses].reverse().map((result,i)=>({jsonrpc:'2.0',id:i,result})))];
  const packed=fold(twice);
  assert(packed.bytes.equals(fold([first.raw]).bytes));
  assert.equal(packed.summary.duplicatePaths,13);
  const bad=structuredClone(first.responses[0]);
  bad.storageProof[0].value='0xdead';
  assert.throws(()=>fold([...twice,bytes(bad)]));
  assert.throws(()=>fold([first.raw,Buffer.from('{"jsonrpc":"2.0","jsonrpc":"2.0","result":{}}')]),/DUPLICATE/);
});
test('different height, different pins, other program and a local-only marker all fail',()=>{
  const after=all.at(-1);
  assert.throws(()=>fold([first.raw,answer(after.frame,after.pins,start(after.headers,after.roles,after.pins)).raw]));
  assert.throws(()=>fold([first.raw],{...pins,tip:'0x'+'f0'.repeat(32)}));
  assert.throws(()=>fold([first.raw],{...pins,binding:'9'.repeat(64)}));
  assert.throws(()=>combine(headers,roles.slice().reverse(),[first.raw],pins));
  assert.throws(()=>fold([first.raw,bytes(['local-zero-v1',roles[0][0],'0x'+'00'.repeat(32),[]])]));
});
test('folding a partial proof cannot infer a missing role or a zero-stake path',()=>{
  for(const [idx,x] of all.entries()){
    const q=start(x.headers,x.roles,x.pins,{compact:true});
    const given=answer(x.frame,x.pins,q).responses;
    const partial=idx===0?structuredClone(given):given.filter((_,i)=>i!==1);
    if(idx===0)partial[2].storageProof.splice(1,1);
    const input=[rows(partial)];
    const {bytes}=combine(x.headers,x.roles,input,x.pins);
    assert.throws(()=>fromProofs(x.headers,x.roles,[bytes],x.pins));
    assert.deepEqual(repair(x.headers,x.roles,[bytes],x.pins),repair(x.headers,x.roles,input,x.pins));
  }
});
test('command-line omission guidance covers all four roles, single slots, and both modes without revealing inputs',t=>{
  const dir=mkdtempSync(join(tmpdir(),'offline-repair-'));
  const files=new Set();
  function put(name,data){const path=join(dir,name);files.add(path);writeFileSync(path,data);return path}
  t.after(()=>{for(const p of files)unlinkSync(p);rmdirSync(dir)});
  const roleFile=put('ordered.json',bytes(roles)),chain=put('blocks.ndjson',headers[0]);
  function call(which,mode,records,settings={}){
    const source=put('held.ndjson',records);
    const point={...pins,...settings};
    return spawnSync(process.execPath,[fileURLToPath(new URL('./'+which+'.mjs',import.meta.url)),
      ...(mode?[mode]:[]),String(point.point),String(point.end),point.tip,point.binding,roleFile,source,'--',chain],
      {input:pins.name+'\n',encoding:'utf8'});
  }
  for(const mode of ['proofs','trial-paths'])for(let i=0;i<5;i++){
    const partial=structuredClone(first.responses);
    if(i<4)partial.splice(i,1);else partial[1].storageProof.splice(0,1);
    const r=call('account',mode,rows(partial));
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,i<4?/Missing account proof/:/Missing storage proof/);
    assert(r.stderr.includes('plan.mjs '+(mode==='proofs'?'repair':'trial-repair')+' '));
    assert.doesNotMatch(r.stderr,/0x|mist|fern|\.ndjson|offline-repair-/);
  }
  const wrong={tip:'0x'+'66'.repeat(32)};
  const reject=call('account','proofs',first.raw,wrong);
  assert.equal(reject.status,1);
  assert.doesNotMatch(reject.stderr,/plan\.mjs|0x|mist|fern|\.ndjson/);
  const ok=call('combine',null,first.raw);
  assert.equal(ok.status,0);
  assert.equal(ok.stdout,fold([first.raw]).bytes.toString());
  const fail=call('combine',null,first.raw,wrong);
  assert.equal(fail.status,1);assert.equal(fail.stdout,'');
});
