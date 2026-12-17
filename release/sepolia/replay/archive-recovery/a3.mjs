// Execute the entire second historical payload with each of two sibling
// switches. Preserve the observations on disagreement. No normal plan edits.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {diagnostic,splitReview} from './review.mjs';
import {lastSibling} from './deletions.mjs';

export function sameEffect(result){
  const {block,plan,rows}=result;
  assert.equal(block,12333044);
  assert.deepEqual(plan.map(p=>p.path),['ad0','a59d','6c','a3']);
  assert.deepEqual(rows.map(r=>r.mask),[15,7,14,6]);
  assert.equal(new Set(rows.map(r=>r.inputSha256)).size,4);
  for(const row of rows){
    assert.match(row.inputSha256,/^[0-9a-f]{64}$/);
    assert.deepEqual(row.included,plan.filter((_,i)=>row.mask&(1<<i)).map(p=>p.path));
    const ok=(row.mask&1)===1;
    for(const impl of ['geth','eels','ethrex'])assert.equal(row[impl],ok);
    if(ok){
      assert.equal(row.receipts.matched,117);
      assert.equal(row.receipts.reverted,3);
      assert.equal(row.missing,undefined);
    }else{
      assert.equal(row.missing,'ad0');
      assert.equal(row.receipts,undefined);
    }
  }
  assert.deepEqual(rows[0].receipts,rows[1].receipts);
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const {paths,review}=splitReview(process.argv.slice(2),true);
    assert.equal(paths.length,2);
    const data=await lastSibling(resolve(paths[0]),resolve(paths[1]),
      (block,row)=>console.error(block,JSON.stringify(row)),review);
    // Comparing after replay never allows a stored result to replace execution.
    console.log(JSON.stringify(data,null,2));
    try{sameEffect(data.result)}
    catch{
      console.error('INCOMPLETE. The four executions differ from the tested pattern. Preserve the output.');
      process.exitCode=2;
    }
  }catch(error){
    console.error('INCOMPLETE.',diagnostic(error));
    console.error('Use a3.mjs OBSERVER READY [--operator-reviewed-binary SHA256] with the complete second input.');
    process.exitCode=2;
  }
}
