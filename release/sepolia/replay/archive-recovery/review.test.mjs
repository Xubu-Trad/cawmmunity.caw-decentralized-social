import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {splitReview,selectBinary,diagnostic} from './review.mjs';
import {restore} from './recover.mjs';
import {anchor} from '../onboard/history.mjs';

const flag='--operator-reviewed-binary';
const mark='b'.repeat(64);
test('review is a single trailing option for extended runs, never a proof source',()=>{
  for(const paths of [['observer'],['observer','ready'],['observer','a','b','c','d']]){
    assert.deepEqual(splitReview([...paths,flag,mark],true),{paths,review:[flag,mark]});
    assert.deepEqual(splitReview(paths,true),{paths,review:[]});
  }
  for(const bad of [[flag],[flag,mark,'proof'],[flag,mark,flag,mark],['--other',mark],
    [flag,mark.toUpperCase()],[flag,mark+'0'],[flag,'0x'+mark]]){
    assert.throws(()=>splitReview(['dir',...bad],true),/one trailing/);
  }
  assert.throws(()=>splitReview(['proof',flag,mark],false),/one trailing/);
});

test('the selected operator digest is passed to observer policy and bound to the file',t=>{
  const folder=mkdtempSync(join(tmpdir(),'caw-digest-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,'inert-data');
  const bytes=Buffer.from('local test data, never run');
  writeFileSync(file,bytes,{mode:0o600});
  const sha=createHash('sha256').update(bytes).digest('hex');
  const env={CAW_ETHREX:file,CAW_ETHREX_SHA256:sha};
  const review=[flag,sha];
  const calls=[];
  const policy=(args,pin)=>{
    calls.push([args.slice(),pin]);
    assert.deepEqual(args,review);
    assert.equal(pin,sha);
    return pin;
  };
  assert.equal(selectBinary(policy,review,env),sha);
  assert.deepEqual(calls,[[review,sha]]);
  assert.throws(()=>selectBinary(policy,[],env),/explicit reviewer pin/);
  assert.throws(()=>selectBinary(policy,[flag,mark],env),/separate/);
  assert.throws(()=>selectBinary(policy,review,{}),/CAW_ETHREX/);
  assert.throws(()=>selectBinary(()=>mark,review,env),/separate/);
  writeFileSync(file,Buffer.concat([bytes,Buffer.from([0])]));
  assert.throws(()=>selectBinary(policy,review,env),/executable does not match/);
});

test('unreviewed input paths cannot request an alternate verifier',async()=>{
  const result=await restore({start:anchor,source:'old',destination:'new',batch:true,review:[flag,mark]});
  assert.equal(result.result,'INCOMPLETE');
  assert.equal(result.stages.retainedExecution,'NOT_RUN');
  assert.equal(result.executionVerified,false);
});

test('diagnostics report a remedy without embedding rejected bytes or local paths',()=>{
  assert.doesNotMatch(diagnostic(new Error('/absolute/path/to/a/private/report')),/absolute|private/);
  assert.match(diagnostic({code:'ENOENT'}),/missing/);
  try{splitReview([flag,'wrong'],true);assert.fail('accepted invalid flag')}
  catch(error){assert.match(diagnostic(error),/--operator-reviewed-binary/)}
});
