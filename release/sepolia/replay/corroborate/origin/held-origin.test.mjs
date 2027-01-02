// No live credentials, custody material or participants. The new outside
// note, control labels and current clock below are deliberately fictional.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,openSync,closeSync,
  writeFileSync,rmSync,chmodSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {encode,stamp} from './collect.mjs';
import {chain} from './common-window.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {readRetained,verifyRetained} from './turnover-guard.mjs';
import {supplied} from './period-1455/earlier.mjs';
import {readLater} from './first-cross.mjs';
import {rangeSample} from './range-replay.mjs';
import {example,replay} from './held-public.mjs';
import {preflight,deriveHeld,compareCandidate,starts} from './held-origin.mjs';

const slot=11918944,root='0xa8d33702ac778b35bb77d0aba1b8bfdbf3a204b79f3d7171cd0b5cb948c6ec0f';
const fake=n=>n.repeat(64);
function fixture(){
  const {record,boots,pair}=example();
  const note={schema:'caw/sepolia/outside-recent/1',chain,observedAt:pair[0].began-31,slot,root};
  const groups={schema:'caw/sepolia/local-control/1',chain,
    earlier:[fake('1')],fresh:[fake('2')],excluded:[fake('3')]};
  const now=Math.max(...pair.map(v=>v.end))+1;
  return {record,boots,pair,note,groups,now,bridge:null};
}
const verify=v=>deriveHeld(v.record,v.boots,v.bridge,v.pair,v.now);
const check=v=>preflight(v.record,v.note,v.groups,v.now);

test('a signed point is derived without the current claim or the other earlier intermediate file',async()=>{
  const result=await replay();
  assert.deepEqual(result.from,[11918048,11918368]);
  assert.deepEqual([result.slot,result.root,result.rotations,result.missingLookups],[slot,root,0,2]);
  assert.deepEqual(result.signatures,[11919010,11919009]);
  assert.deepEqual(result.votes,[454,454]);
  assert.equal(result.outsideNoteCompared,false);
  const {note}=fixture();
  const report=compareCandidate(result,note);
  assert.equal(report.scope,'RELATIVE_COMPARISON_ONLY');
  assert.equal(report.externalConfirmations,0);
  assert(Object.values(report).slice(2).every(x=>x===false));
  assert.throws(()=>compareCandidate(result,{...note,slot:slot+32}));
  assert.throws(()=>compareCandidate(result,{...note,root:'0x'+fake('d')}));
});

test('prior order, limits, outside clock and control declarations are mandatory',()=>{
  const good=fixture();
  assert.equal(check(good),stamp(slot)+1785);
  assert.equal(check({...good,now:stamp(slot)+1784}),stamp(slot)+1785);
  for(const change of [
    v=>v.record.chain=1,v=>v.record.points.reverse(),v=>v.record.points.pop(),
    v=>v.record.points[1]=v.record.points[0],v=>v.record.points[1].digest=fake('0'),
    v=>v.record.points[0].observedAt=stamp(v.record.points[0].slot)+1785,
    v=>v.note.chain=1,v=>v.note.name='never accepted',v=>v.note.observedAt=v.now+1,
    v=>v.note.observedAt=stamp(slot)+14,v=>v.now=stamp(slot)+1785,
    v=>v.note.root=v.record.points[1].root,
    v=>{v.note.slot+=160;v.note.observedAt=stamp(v.note.slot)+120;v.now=v.note.observedAt+10},
    v=>{v.note.slot=v.record.points[0].slot;v.note.observedAt=v.record.points[0].observedAt;v.now=v.note.observedAt+1},
    v=>v.groups.fresh=v.groups.earlier,v=>v.groups.excluded.push(v.groups.fresh[0]),
    v=>v.groups.earlier=[],v=>v.groups=null
  ]){
    const copy=structuredClone(good);
    change(copy);assert.throws(()=>check(copy));
  }
});

test('a coherent expired pair, stale observation, missing source or substituted earlier record stops',async()=>{
  const good=fixture();
  for(const change of [
    v=>v.now=stamp(slot)+1785,v=>v.now-=2,
    v=>v.boots.reverse(),v=>v.boots[0]=null,v=>v.record.points[1].digest=fake('9'),
    v=>v.record.points[1].root='0x'+fake('9'),v=>v.bridge=v.boots[1],
    v=>v.pair.pop(),v=>v.pair.reverse(),v=>v.pair[0].scope='replacement',
    v=>v.pair[1].end+=100,v=>v.pair[1].packet.arrived+=12,
    v=>v.pair[1].packet.seen+=15,v=>v.pair[0].packet.label='other',
    v=>v.pair[0].packet.update.data.finalized_header.beacon.slot='11918912'
  ]){
    const copy=structuredClone(good);
    change(copy);await assert.rejects(verify(copy));
  }
});

test('a signed packet needs its own proof and the earlier reader cannot silently change periods',async()=>{
  const v=fixture(),held=v.record.points.map((p,i)=>({...p,bootstrap:v.boots[i]}));
  assert.deepEqual(starts(held,null,slot),held);
  assert.throws(()=>starts(held,null,1455*8192));
  assert.throws(()=>starts(held,null,1456*8192+64));
  assert.throws(()=>starts(held,v.boots[0],1455*8192+64));
  const bad=structuredClone(v);
  bad.pair[0].packet.update.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96);
  await assert.rejects(verify(bad));
  const missing=structuredClone(v);
  missing.pair[1].pages.pop();
  await assert.rejects(verify(missing));
});

test('the private check returns one fixed line, rechecks inputs, refuses aliases and never creates a result file',()=>{
  const base=mkdtempSync(join(tmpdir(),'held-origin-')),cwd=join(base,'empty');
  const url=new URL('./held-origin.mjs',import.meta.url);
  const v=fixture(),items=[v.record,v.note,v.groups,...v.boots,null,...v.pair];
  const files=items.map((_,i)=>join(base,'example-'+i));
  const ok='Two retained points agree with the proposed history. Full continuity, origin and custody remain unconfirmed.\n';
  const bad='INCOMPLETE. No checkpoint accepted. Keep your existing records. Do not restart through the first-use procedure.\n';
  mkdirSync(cwd,{mode:0o700});
  function run({paths=files,extra=false,positive=false,edit=-1,expired=false}={}){
    const fds=paths.map((p,i)=>openSync(p,i===edit?'r+':'r'));
    try{
      const clock=expired?stamp(slot)+1785:v.now;
      // Advance the fictional calendar using elapsed time. A host wall-clock
      // correction must not move a historical positive-control fixture.
      const script='const tick=process.hrtime.bigint,t=tick();Date.now=()=>'+clock*1000+'+Number((tick()-t)/1000000n);'+
        'process.argv=[process.execPath,'+JSON.stringify(fileURLToPath(url))+(extra?', "dummy"':'')+'];'+
        'await import('+JSON.stringify(url.href)+');';
      const result=spawnSync(process.execPath,['--input-type=module','-e',script],{
        encoding:'utf8',cwd,timeout:150000,stdio:[fds[0],'pipe','pipe',...fds.slice(1)]});
      assert.equal(result.status,positive?0:2);
      assert.equal(result.stdout,positive?ok:'');
      assert.equal(result.stderr,positive?'':bad);
      assert.deepEqual(readdirSync(cwd),[]);
    }finally{fds.forEach(fd=>closeSync(fd))}
  }
  try{
    items.forEach((v,i)=>writeFileSync(files[i],encode(v),{mode:0o600}));
    const before=files.map(f=>readFileSync(f));
    run({positive:true});
    run({expired:true});
    run({extra:true});
    run({edit:2});
    run({paths:[...files.slice(0,-1),files[6]]});
    chmodSync(files[5],0o644);run();chmodSync(files[5],0o600);
    linkSync(files[2],join(base,'same'));run();unlinkSync(join(base,'same'));
    assert.deepEqual(files.map(f=>readFileSync(f)),before);
    writeFileSync(files[1],encode({...v.note,observedAt:v.note.observedAt+1}));run();
    writeFileSync(files[1],encode({...v.note,root:'0x'+fake('e')}));run();
  }finally{rmSync(base,{recursive:true,force:true})}
});

test('both old branches prove the same successor without trusting the proposed new header',()=>{
  const held=[readLater('publicnode').packet.tip,rangeSample('publicnode').packet.tip].map(bootstrap=>{
    const {root,slot}=bootstrapPin(bootstrap);
    return {slot,root,bootstrap};
  });
  assert.deepEqual(held.map(h=>h.slot),[11918816,11918944]);
  const next=supplied().answers[0].step.data.next_sync_committee;
  const roots=verifyRetained(held,next);
  assert.deepEqual(readRetained(held,next),roots);
  assert.equal(roots[1],'0x92f1c6560350741e8531133d79fea89e9f668106e4aafacb434820ac1fd92775');
  assert.throws(()=>starts(held,null,11919424));
  for(const wrong of [held[0].bootstrap.data.current_sync_committee,
    {...next,pubkeys:next.pubkeys.slice().reverse()}]){
    assert.throws(()=>verifyRetained(held,wrong));
    assert.throws(()=>readRetained(held,wrong));
  }
});
