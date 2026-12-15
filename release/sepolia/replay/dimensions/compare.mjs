// Conditional on fully validated payloads. Do not infer the smaller of
// execution/state gas from the header, or either dimension from receipts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {compare} from '../receipts/compare.mjs';
const {decodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const names=['executionGas','stateGas','cumulativeGas'];
const quantity=s=>{
  assert.ok(typeof s==='string' && /^(?:0|[1-9][0-9]{0,19})$/.test(s) && BigInt(s)<(1n<<64n),'noncanonical gas');
  return BigInt(s);
};
export function reconcile(receipts,totals,geth,eels){
  assert.ok(Array.isArray(receipts)&&receipts.length>0&&receipts.length<=4096);
  for(const rows of [geth,eels]){
    assert.ok(Array.isArray(rows));
    assert.equal(rows.length,receipts.length,'one charge per transaction');
  }
  const sum=[0n,0n,0n], ordered=[];
  for(let i=0;i<receipts.length;i++){
    const {receipt,transactionHash}=receipts[i];
    assert.deepEqual(geth[i],eels[i],'independent row '+i);
    const row=geth[i];
    assert.ok(Array.isArray(row)&&row.length===3);
    for(const [j,v] of row.entries())sum[j]+=quantity(v);
    const body=Number.parseInt(receipt.slice(2,4),16)>=192?receipt:'0x'+receipt.slice(4);
    assert.equal(BigInt(decodeRlp(body)[1]),sum[2],'receipt prefix '+i);
    ordered.push([transactionHash,...row]);
  }
  names.forEach((key,i)=>assert.equal(quantity(totals[key]),sum[i],key));
  assert.equal(quantity(totals.blockGas),sum[0]>sum[1]?sum[0]:sum[1],'blockGas');
  return createHash('sha256').update(JSON.stringify(ordered)).digest('hex');
}
export function verify(input,header,geth,eels,rust,goRows,pyRows){
  const totals=compare(input,header,geth,eels,rust);
  const gasRowsSha256=reconcile(geth.receipts,totals,goRows,pyRows);
  return {...totals,gasRowsSha256,independentlyComputedCharges:true};
}

export function controls(input,header,geth,eels,rust,goRows,pyRows){
  // Preserve the earlier comparator as a control. It checks the maximum
  // and cumulative total, not a second derivation of both components.
  const smaller=BigInt(eels.executionGas)<BigInt(eels.stateGas)?names[0]:names[1];
  const drift={...eels,[smaller]:String(BigInt(eels[smaller])+1n)};
  const weak=compare(input,header,geth,drift,rust);
  assert.equal(weak[smaller],drift[smaller]);
  assert.throws(()=>verify(input,header,geth,drift,rust,goRows,pyRows),new RegExp(smaller));
  const totals=compare(input,header,geth,eels,rust);
  const reject=(g,p)=>assert.throws(()=>reconcile(geth.receipts,totals,g,p));
  for(const j of [0,1,2]){
    const changed=structuredClone(goRows);
    changed[0][j]=String(BigInt(changed[0][j])+1n);
    reject(changed,pyRows);
    reject(goRows,changed);
  }
  // A +1/-1 pair preserves final totals. Check every prefix and each engine.
  const amounts=structuredClone(goRows);
  const other=amounts.findIndex((a,i)=>i>0&&BigInt(a[2])>1n);
  assert.ok(other>0);
  amounts[0][2]=String(BigInt(amounts[0][2])+1n);
  amounts[other][2]=String(BigInt(amounts[other][2])-1n);
  reject(amounts,amounts);
  const alias=structuredClone(goRows);
  alias[0][1]='0'+alias[0][1];
  reject(alias,alias);
  reject(goRows.slice(1),pyRows);
  reject(goRows,pyRows.concat([pyRows[0]]));
  const ordered=structuredClone(goRows);
  const diff=ordered.findIndex(a=>a.join()!==ordered[0].join());
  assert.ok(diff>0);
  [ordered[diff],ordered[0]]=[ordered[0],ordered[diff]];
  reject(ordered,pyRows);
  return {smaller,originalPlusOne:'ACCEPTED_AS_SUPPLEMENTAL',twoEnginePlusOne:'REJECTED',
    perEngineChangesRejected:6,prefixDrift:true,noncanonical:true,missing:true,extra:true,reordered:true};
}
