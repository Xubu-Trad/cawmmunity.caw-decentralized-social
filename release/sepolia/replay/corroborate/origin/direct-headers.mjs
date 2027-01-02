// Public historical supplement. No remote access and no private inputs.
// A timestamp for S+1 can point to the last block before S if S was empty.
// Check the actual header before attributing an unselected row to a slot.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readHeader,fields} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {readPoint} from './outside-return.mjs';
import {hash} from './collect.mjs';
import {compareLater} from './direct-follow.mjs';

export function checkHeaders(verified,material){
  assert(verified.scope==='HISTORICAL_ONLY'&&verified.checkedAt===null);
  assert(fields(material,'schema chain scope executionBlock publicnode lodestar'));
  assert(material.schema==='caw/sepolia/public-row-headers/1'&&material.chain===11155111&&
    material.scope==='HISTORICAL_ONLY'&&material.executionBlock===verified.end.height);
  const expected=verified.anchors;
  assert(expected.length===4&&new Set(expected.map(a=>a.root)).size===4);
  const reports=[material.publicnode,material.lodestar].map(rows=>{
    assert(Array.isArray(rows)&&rows.length===4);
    return rows.map((r,i)=>{
      const {slot,root,message}=readHeader(r);
      assert(slot===verified.end.slot-(i+1)*32,'wrong slot in historical row');
      assert.deepEqual({slot,root},expected[i],'different history entry');
      return message;
    });
  });
  assert.deepEqual(reports[0],reports[1]);
  return {scope:'HISTORICAL_ONLY',slots:expected.map(a=>a.slot),headersChecked:8,
    independentSourcesEstablished:false,externalConfirmations:0,releaseEnabled:false};
}

export function publicHeaders(){
  const raw=readPoint(new URL('direct-example/headers.json',import.meta.url));
  assert.equal(hash(raw),'e99e747e7182be29705b7236223833794311d67c9b3d7fc19bffce78b734b50d');
  return decode(raw);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===2);
    const report=await compareLater('historical');
    const observed=publicHeaders();
    const result=checkHeaders(report.return,observed);
    assert.deepEqual(observed,publicHeaders());
    console.log(JSON.stringify(result));
  }catch{
    console.error('INCOMPLETE. No historical header comparison.');
    process.exitCode=2;
  }
}
