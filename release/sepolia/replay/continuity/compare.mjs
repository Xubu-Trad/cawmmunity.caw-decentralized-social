// Optional offline comparison of *public output files*. This cannot authenticate
// a reviewer, a binary, an input's origin or the fact that another run occurred.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {snapshot} from '../independent/acquire.mjs';

export const referencePath=fileURLToPath(new URL('./result.json',import.meta.url));
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const sources={
  compact:'four public witnesses and pinned historical child',
  batch:'fixed witness archive and pinned historical child'
};
function readReport(raw){
  // The CLI emits one LF-terminated record. Never drop duplicate object fields.
  const x=JSON.parse(raw);
  assert.ok(raw.equals(Buffer.from(JSON.stringify(x,null,2)+'\n')),'different report encoding');
  return x;
}

export function compare(raw,proof,mode,payload){
  assert.ok(mode==='compact'||mode==='batch');
  assert.ok(payload==='envelopes'||payload==='witnesses');
  const reference=snapshot(referencePath,256*1024);
  const expected=readReport(reference);
  const actual=readReport(raw);
  const second=snapshot(path('./second.json'));
  assert.equal(expected.checked.proofSha256,sha(second));
  assert.equal(expected.replay.source,sources.compact);
  assert.equal(expected.replay.separatePayloadCompared,false);
  assert.equal(expected.result,'PASS_WITHIN_SCOPE');
  // A separate proof serialization is supported for this same exact path.
  // Other paths and binary differences need a separate disposition.
  const a=JSON.parse(proof),b=JSON.parse(second);
  assert.ok(proof.equals(Buffer.from(JSON.stringify(a)+'\n')),'different proof encoding');
  assert.ok(isDeepStrictEqual(a,b),'different history proof');
  expected.checked.proofSha256=sha(proof);
  expected.replay.source=sources[mode];
  expected.replay.separatePayloadCompared=payload==='envelopes';
  for(const [i,row] of expected.replay.checks.entries()){
    assert.ok(isDeepStrictEqual(row,actual.replay.checks[i]),'different block '+row.block);
  }
  assert.ok(isDeepStrictEqual(actual,expected),'different report');
  return {scope:'REPORT_COMPARISON_ONLY',matched:true,referenceSha256:sha(reference),runSha256:sha(raw),
    proofSha256:sha(proof),mode,payload,identicalBytes:raw.equals(reference),executionPerformed:false,
    reviewerAuthenticated:false,independentOperatorsEstablished:false,releaseAuthorized:false};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,payload,proof,report,...extra]=process.argv.slice(2);
    assert.ok(report && !extra.length);
    console.log(JSON.stringify(compare(snapshot(resolve(report),256*1024),snapshot(resolve(proof)),mode,payload),null,2));
  }catch(err){
    const at=/^different block 1233935[6-9]$/.test(err.message)?' at '+err.message.slice(-8):'';
    console.error('INCOMPLETE'+at+'. Check input selection, proof, comparison settings and all report fields. Keep mismatches.');
    process.exitCode=1;
  }
}
