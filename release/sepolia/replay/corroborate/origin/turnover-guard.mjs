// A retained pair has veto power only. A current observation independent
// of these inputs and of the proof source is still necessary on first use.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {fileURLToPath} from 'node:url';
import {startCommittee} from '../../../observer/finality.mjs';
import {fields,tree} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {beacon,encode,stamp} from './collect.mjs';
import {period,chain,uint,boundary} from './common-window.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {retainedRoster,rosterRoot} from './public-committee.mjs';

const file=s=>fileURLToPath(new URL(s,import.meta.url));
const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
const shape=(o,keys)=>assert(fields(o,keys));
const cfg={cwd:file('../../onboard/chain/'),timeout:90000,killSignal:'SIGKILL',
  stdio:['pipe','pipe','pipe'],maxBuffer:4096};
function run(args,input){
  offline();
  assert(input.length<=1048576);
  return decode(execFileSync('go',['run','-mod=readonly',...args],{...cfg,input,
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
}

export function verifyRetained(held,next){
  offline();
  assert(held.length===2&&held[0].slot<held[1].slot&&held[0].root!==held[1].root);
  const prior=period(held[0].slot);
  const earlier=held.map(({slot,root,bootstrap})=>{
    assert(boundary(slot)&&period(slot)===prior&&beacon(root));
    const pin=bootstrapPin(bootstrap);
    assert(pin.slot===slot&&pin.root===root);
    return retainedRoster(bootstrap,slot,root,next);
  });
  assert.deepEqual(earlier[0].current_sync_committee,earlier[1].current_sync_committee);
  const roots=[rosterRoot(earlier[0].current_sync_committee),rosterRoot(next)];
  assert.notEqual(roots[0],roots[1]);
  return roots;
}

// Geth reconstructs the sibling proof from the branch and header at each
// retained root. It never receives the JS result or the proposed new root.
export function readRetained(held,next){
  assert(held.length===2);
  const record=({slot,root,bootstrap:{data:b}})=>({slot,root,header:b.header,
    current:b.current_sync_committee,branch:b.current_sync_committee_branch});
  const input=encode({older:record(held[0]),newer:record(held[1]),next,period:period(held[0].slot)});
  return run([file('./roster/verify.go')],input);
}

function bindPrior(p,held,row,when){
  const {base,step}=row;
  shape(row,'label step base');
  shape(step,'version data');
  shape(step.data,'attested_header finalized_header finality_branch sync_aggregate signature_slot next_sync_committee next_sync_committee_branch');
  const n=Number(step.data.finalized_header.beacon.slot),sig=Number(step.data.signature_slot);
  const origin=tree(step.data.finalized_header.beacon);
  const stored=bootstrapPin(base);
  assert(period(n)===p&&n===stored.slot&&origin===stored.root&&n<sig&&sig<held[0].slot);
  assert(step.data.next_sync_committee_branch[0]===step.data.attested_header.execution_block_hash);
  assert.deepEqual(base.data.header,step.data.finalized_header);
  // The provider's old update may start well into a period. Its bootstrap
  // cannot choose either roster. Both later held states must commit to both.
  const next=step.data.next_sync_committee;
  const roots=verifyRetained(held,next);
  assert.deepEqual(readRetained(held,next),roots);
  retainedRoster(base,n,origin,next);
  assert.deepEqual(base.data.current_sync_committee,held[0].bootstrap.data.current_sync_committee);
  const {rotation,next:keys}=startCommittee(origin,base).advance(step,when-15);
  assert(rotation.from===p&&rotation.to===p+1&&rotation.finalizedRoot===origin&&
    rotation.finalizedSlot===n&&rotation.signatureSlot===sig&&rotation.participants>=342);
  return {rotation,roots,keys};
}

export function inspectPrior(held,set){
  offline();
  shape(set,'scope chain period began end answers');
  const {period:p,began,end,answers}=set;
  assert(set.chain===chain&&set.scope==='OUTGOING_PUBLIC_RECORD_ONLY'&&p===period(held[0].slot));
  assert(uint(began)&&uint(end)&&began<=end&&end-began<=90&&
    stamp(held[1].slot)+15<=began&&end+15<stamp((p+1)*8192));
  assert.deepEqual(answers.map(x=>x.label),['publicnode','lodestar']);
  const rows=answers.map(row=>bindPrior(p,held,row,began));
  assert.deepEqual(rows[0].roots,rows[1].roots);
  assert.deepEqual(answers[0].step.data.next_sync_committee,answers[1].step.data.next_sync_committee);
  return rows;
}

// Recompute the predecessor from the retained pair on every use. The next
// light-client update must also verify through Geth from each old root.
// The historical transition is only a key proof, never an accepted tip.
export function crossCheck(held,set,expected,packets){
  const rows=inspectPrior(held,set);
  assert(packets.length===2&&boundary(expected.slot)&&period(expected.slot)===set.period+1);
  assert(beacon(expected.root)&&beacon(expected.hash)&&beacon(expected.stateRoot)&&uint(expected.height));
  const results=rows.map(({keys,roots},i)=>{
    const p=packets[i],{step,label}=set.answers[i];
    assert(p.label===label&&p.began>set.end+30&&p.steps.length===2);
    assert.deepEqual(p.steps.at(-1),step);
    assert(uint(p.seen)&&uint(p.began)&&p.began<=p.seen&&p.seen-p.began<=90);
    const now=p.seen-15;
    // The separately supplied steps must agree on the proved successor.
    const t=keys.verify(p.update,p.execution,now);
    assert(t.finalizedSlot===expected.slot&&t.finalizedBeaconRoot===expected.root&&
      t.executionHash===expected.hash&&t.executionBlock===expected.height&&
      t.stateRoot===expected.stateRoot&&t.signatureSlot>t.finalizedSlot&&
      period(t.finalizedSlot)===set.period+1&&t.participants>=342);
    const end=bootstrapPin(p.tip);
    assert(end.slot===t.finalizedSlot&&end.root===t.finalizedBeaconRoot);
    assert.equal(rosterRoot(p.tip.data.current_sync_committee),roots[1]);
    for(const old of held){
      const input=Buffer.concat([Buffer.from(old.slot+'\n'+old.root+'\n'),
        ...[old.bootstrap.data,step.data,p.update.data].map(encode)]);
      const g=run(['.','--stdin-root'],input);
      assert(g.Start===old.slot&&g.Source===old.root&&g.Rotations===1&&
        g.Slot===t.finalizedSlot&&g.Beacon===t.finalizedBeaconRoot&&g.MinParticipants>=342&&
        g.SignatureSlot===t.signatureSlot&&g.Participants===t.participants);
    }
    return {slot:t.finalizedSlot,root:t.finalizedBeaconRoot,height:t.executionBlock,
      hash:t.executionHash,stateRoot:t.stateRoot,signatureSlot:t.signatureSlot,participants:t.participants};
  });
  return results;
}
