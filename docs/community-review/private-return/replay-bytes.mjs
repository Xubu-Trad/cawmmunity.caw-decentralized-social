// Internal worker. Read only the bounded frames captured by the Python check.
// No holder directory, selection, archive path, network or rendering step.
import {readSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

function exact(size){
  const b=Buffer.alloc(size);
  for(let i=0;i<size;){
    let n;
    try{ n=readSync(0,b,i,size-i,null) }
    catch(error){ if(error.code==='EINTR')continue; throw error }
    assert(n>0);
    i+=n;
  }
  return b;
}

function frame(max){
  const size=exact(4).readUInt32BE();
  assert(size>0&&size<=max);
  return exact(size);
}

function stamp(){
  const raw=frame(65);
  assert.equal(raw.length,65);
  const value=raw.toString('latin1');
  assert(/^[a-f0-9]{64}\n$/.test(value));
  return value.slice(0,64);
}

try{
  assert(process.platform==='linux'&&process.argv.length===3);
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const file=resolve(process.argv[2],'release/sepolia/replay/block-range/logbook/transfer-boundaries.mjs');
  const {prepare}=await import(pathToFileURL(file).href);
  const outside=stamp(),retained=stamp(),seal=stamp();
  const card=frame(4096),original=frame(1024),inventory=frame(4096);
  const ordinary=[64,8<<20,8<<20,8<<20,8<<20].map(frame);
  const expected=[20,21,23,24,27,28];
  let left=32<<20;
  const proofs=new Map();
  for(const h of expected){
    const part=frame(Math.min(left,8<<20));
    proofs.set(h,part);
    left-=part.length;
  }
  assert.equal(readSync(0,Buffer.alloc(1),0,1,null),0);
  const plan=prepare({card,outside,original,retained,ordinary});
  assert.deepEqual(plan.required,expected);
  const {summary:s}=plan.restore(proofs,inventory,seal);
  assert.equal(s.scope,'LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY');
  assert.deepEqual([s.through,s.receipts,s.names,s.posts,s.fundedWriterTransfers,
    s.positiveFiveComponentTransfers],[30,30,2,4,3,2]);
  assert.deepEqual(s.heights,[...expected,30]);
  assert.deepEqual(s.checkedSlots,[37,37,40,40,40,40,43]);
  for(const k of ['selectorToProvider','transactionReplay','transactionAssociation',
    'originAuthenticated','preOutageCustodyProved','independentCustody','builderOutageProved',
    'eligibleForWitness','signingEnabled','publicFinality','release'])assert.equal(s[k],false);
  process.stdout.write('MATCHED_FIXED_HISTORY\n');
}catch{
  process.exitCode=2;
}
