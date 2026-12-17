// A rejected replay can encounter any of several missing trie nodes first.
// Use the independently derived plan order and mask. Never trust 'included'
// to define the omitted set. Preserve the actual path for inspection.
import assert from 'node:assert/strict';

export function validateOmission(plan,row){
  assert(Array.isArray(plan)&&plan.length>=1&&plan.length<=4);
  const paths=plan.map(p=>p.path);
  assert(paths.every(p=>typeof p==='string'&&/^[0-9a-f]+$/.test(p)));
  assert.equal(new Set(paths).size,paths.length);
  assert(Number.isInteger(row.mask)&&row.mask>=0&&row.mask<2**paths.length);
  const selected=i=>!!(row.mask&(1<<i));
  assert.deepEqual(row.included,paths.filter((_,i)=>selected(i)));
  assert.equal(typeof row.geth,'boolean');
  assert.equal(row.eels,row.geth);
  assert.equal(row.ethrex,row.geth);
  if(row.geth){
    assert(!Object.hasOwn(row,'missing'));
    return;
  }
  assert(!Object.hasOwn(row,'receipts'));
  assert(Object.hasOwn(row,'missing')&&paths.some((p,i)=>!selected(i)&&p===row.missing));
}

export function compareOmissions(actual,expected){
  assert(Array.isArray(actual)&&actual.length===expected.length);
  const copy=structuredClone(actual),different=[];
  for(const [i,ref] of expected.entries()){
    const block=copy[i];
    assert.deepEqual(block.plan,ref.plan);
    assert.equal(block.rows.length,ref.rows.length);
    for(const [j,known] of ref.rows.entries()){
      const row=block.rows[j];
      assert.equal(row.mask,known.mask);
      assert.equal(row.geth,known.geth);
      validateOmission(ref.plan,known);
      validateOmission(ref.plan,row);
      if(!known.geth&&row.missing!==known.missing){
        different.push({block:ref.block,mask:known.mask,reference:known.missing,reported:row.missing});
        row.missing=known.missing;
      }
    }
  }
  // Every field other than a validated alternative diagnostic remains exact.
  assert.deepEqual(copy,expected);
  return different;
}
