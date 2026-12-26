import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build} from './custody.mjs';
import {main,run} from './custody-round.mjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
const rows=['blocks.ndjson','receipts.ndjson','proofs.ndjson'].map(x=>path('example/'+x));
const raw=rows.map(p=>readFileSync(p));
const pins={...JSON.parse(readFileSync(path('example/pins.json'))),control:'example'};
const right=build(raw,pins),left=build(raw.slice().reverse(),pins);
const round='12'.repeat(32),q='34'.repeat(32),newer='56'.repeat(32);
const ap=run(left,'offer','a',round,[]).offer,bp=run(right,'offer','b',round,[]).offer;
const ab=[ap,bp];
const {seal}=run(left,'confirm','a',round,ab);
const cut=[...ab,seal,q];
const ra=run(left,'answer','a',round,cut).response,rb=run(right,'answer','b',round,cut).response;
const cli=(op,side,fields,paths=rows)=>[op,side,round,'example',pins.tip,pins.binding,'example',...fields,'--','records',...paths];
test('prospective exchange survives different archive ordering, without asserting identity',async()=>{
  assert.notEqual(ap,bp);assert.notEqual(ra,rb);
  assert.equal((await main(cli('offer','a',[],rows.slice().reverse()))).offer,ap);
  assert.equal((await main(cli('confirm','b',ab))).seal,seal);
  assert.equal((await main(cli('answer','b',cut))).response,rb);
  for(const [side,peer] of [['a',rb],['b',ra]]){
    const result=await main(cli('check',side,[...cut,peer]));
    assert.equal(result.scope,'INVENTED_CONTROL');
    assert(result.otherResponseMatches);
    assert.doesNotMatch(JSON.stringify(result),/mist|fern|0x|A light|recovered|response":/);
    for(const k of ['originalOutageReproduced','independentCustody','priorPossessionProved',
      'independentOperationProved','identityProved','timeProved','builderAbsenceProved','publicFinality'])
      assert.equal(result[k],false);
    const view=await main(cli('restore',side,[...cut,peer]));
    assert(view.privateOutput&&view.recovered.privateOutput);
    assert(view.recovered.changes.some(change=>change.height===12));
  }
});
test('wrong order, mixed rounds, wrong pins, reused fields, self-response and absent inputs stop before output',async()=>{
  const no=(op,side,fields,id=round)=>assert.throws(()=>run(right,op,side,id,fields));
  no('offer','x',[]);no('offer','a',[],'0'.repeat(64));no('offer','b',[q]);
  no('confirm','b',[bp,ap]);no('confirm','a',[ap,ap]);no('confirm','a',ab,newer);
  no('answer','a',[...ab,newer,q]);no('answer','a',[...ab,seal,seal]);no('answer','b',[...ab,seal,round]);
  no('restore','a',[...cut,ra]);no('restore','b',[...cut,rb]);
  no('restore','a',[...ab,seal,newer,rb]);no('restore','b',[...cut,ra],newer);
  const missing=cli('check','b',[...cut,ra],rows.slice(1));
  await assert.rejects(main(missing));
  const wrong=cli('confirm','a',ab);wrong[5]=newer;await assert.rejects(main(wrong));
  const foreign=cli('confirm','a',ab);foreign[3]='trial';await assert.rejects(main(foreign));
  const badMode=cli('confirm','a',ab);badMode[10]='url';await assert.rejects(main(badMode));
  await assert.rejects(main(cli('answer','a',cut,[])));
  await assert.rejects(main(cli('restore','a',cut)));
});
test('CLI with only one party or missing material emits no private result or location',()=>{
  const call=argv=>spawnSync(process.execPath,[path('custody-round.mjs'),...argv],{encoding:'utf8',timeout:30000});
  const ok=call(cli('check','a',[...cut,rb]));
  assert.equal(ok.status,0);
  assert(JSON.parse(ok.stdout).otherResponseMatches);
  for(const args of [cli('restore','a',[...cut,ra]),cli('restore','a',[...cut,rb],rows.slice(0,2))]){
    const res=call(args);
    assert.equal(res.status,2);assert.equal(res.stdout,'');
    assert.match(res.stderr,/^INCOMPLETE/);assert.doesNotMatch(res.stderr,/ndjson|0x|mist|fern|\.js/);
  }
});

test('fresh pre-cutoff read rechecks retained seal and inputs without generating a challenge',async()=>{
  for(const side of ['a','b']){
    const report=await main(cli('ready',side,[...ab,seal]));
    assert.equal(report.stage,'LOCAL_PRE_CUTOFF_CHECK_ONLY');
    assert(report.retainedSealMatches);
    for(const field of ['otherStorageChecked','outageObserved','challengeIssued','timeProved',
      'independentOperationProved','independentCustody'])assert.equal(report[field],false);
    assert.doesNotMatch(JSON.stringify(report),/mist|fern|0x|[a-f0-9]{64}|recovered|response":/);
  }
  for(const fields of [ab,[...ab,newer],cut,[...cut,rb]])
    await assert.rejects(main(cli('ready','a',fields)));
  await assert.rejects(main(cli('ready','a',[...ab,seal],rows.slice(0,2))));
});
