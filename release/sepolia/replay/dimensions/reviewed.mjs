// An alternate digest is a local reviewer decision. Never learn the expected
// hash from the report, its input archive, or the executable on disk.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const reference='bb40d59c656bb707fcbd146fd2eb2d1e6a5b8792f24618fa8188517cb5defeaf';
export function reviewedBinary(args,configured){
  if(!args.length){
    if(configured!==undefined)assert.equal(configured,reference,'explicit reviewer pin required for another build');
    return reference;
  }
  assert.equal(args.length,2);
  assert.equal(args[0],'--operator-reviewed-binary');
  assert.match(args[1],/^[a-f0-9]{64}$/);
  assert.equal(args[1],configured,'operator SHA must equal the separate configured pin');
  return configured;
}
export function equalOutcomes(expected,actual,pin){
  assert.match(pin,/^[a-f0-9]{64}$/);
  assert.equal(expected.binarySha256,reference);
  assert.equal(actual.binarySha256,pin);
  const {binarySha256:a,...left}=expected;
  const {binarySha256:b,...right}=actual;
  assert.deepEqual(left,right);
  return {sameBinary:a===b,reference:a,compared:b};
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const [file,...args]=process.argv.slice(2);
  assert.ok(file,'Expected a fresh result file');
  const pin=reviewedBinary(args,process.env.CAW_ETHREX_SHA256);
  const expected=JSON.parse(readFileSync(new URL('result.json',import.meta.url)));
  console.log(JSON.stringify(equalOutcomes(expected,JSON.parse(readFileSync(file)),pin)));
}
