// Recheck the actual order, receipt controls and transaction roots without
// trusting an outcome label. These are inert archived public blocks.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {root,requireCommitments} from '../replay/receipts/ordered.mjs';
const {decodeRlp,encodeRlp,keccak256,toBeHex}=createRequire(
  new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const qty=x=>BigInt(x)===0n?'0x':toBeHex(x);
function encode(r){
 const logs=r.logs.map(l=>[l.address,l.topics,l.data]);
 const payload=encodeRlp([qty(r.status),qty(r.cumulativeGasUsed),r.logsBloom,logs]);
 return Number(r.type)?toBeHex(r.type)+payload.slice(2):payload;
}
const sha=b=>createHash('sha256').update(b).digest('hex');
const raw=(folder,file)=>JSON.parse(readFileSync(join(folder,file),'utf8'));
function read(folder,number,expected){
 const here=join(folder,number+'-reference');
 const header=raw(here,'header.json');
 const txs=raw(here,'body.json').transactions, records=raw(here,'receipts.json');
 assert.equal(Number(header.number),Number(number));
 assert.equal(header.transactionsRoot,expected.tx);
 assert.equal(header.receiptsRoot,expected.geth);
 assert.equal(expected.geth,expected.eels);
 assert.equal(txs.length,expected.count);
 const receipts=records.map((r,i)=>{
   assert.equal(r.blockHash,header.hash);
   assert.equal(Number(r.blockNumber),Number(number));
   assert.equal(Number(r.transactionIndex),i);
   assert.equal(keccak256(txs[i]),r.transactionHash);
   return encode(r);
 });
 requireCommitments(header,txs,receipts);
 assert.equal(sha(JSON.stringify(txs.map((t,i)=>[keccak256(t),receipts[i]]))),expected.ordered);
 return {header,txs,receipts};
}
function paired(receipts){
 const index=receipts.findIndex((v,i)=>i>0 && i<receipts.length-1 &&
    v.startsWith('0x02') && decodeRlp('0x'+v.slice(4))[3].length>0);
 assert(index>0);
 const ff='0x'+'ff'.repeat(32);
 const rows=[
   ['status',f=>f[0]=f[0]==='0x'?'0x01':'0x'],
   ['cumulative',f=>f[1]=toBeHex(BigInt(f[1])+1n)],
   ['bloom',f=>f[2]='0x'+'ff'.repeat(256)],
   ['address',f=>f[3][0][0]='0x'+'ff'.repeat(20)],
   ['topic',f=>{const p=f[3][0][1];p[0]=p[0]===ff?'0x'+'00'.repeat(32):ff}],
   ['data',f=>f[3][0][2]+='ff'],
   ['log',f=>f[3].pop()]
 ];
 return rows.map(([label,change],i)=>{
    const fields=decodeRlp('0x'+receipts[index].slice(4));
    change(fields);
    const copy=receipts.slice();
    copy[index]='0x02'+encodeRlp(fields).slice(2);
    return {index,i,label,copy};
 });
}

// Candidate edits are specified here. Check each changed root against
// the original report as well as checking the rejection itself.
function replay(folder, c) {
 const rows=[];
 for(const [n,p] of Object.entries(c.roots)){
   const {txs,receipts,header}=read(folder,n,p);
   const [first,second,...rest]=txs;
   const changeLast=x=>x.slice(0,-1)+'f';
   const attempts={
     bytes:[changeLast(first),second,...rest],
     order:[second,first,...rest],
     missing:txs.slice(1),
     duplicate:[second,second,...rest],
     claim:txs
   };
   const rejected=[];
   for(const [kind,altered] of Object.entries(attempts)){
     const record=c.transactions.find(([b,k])=>b===Number(n)&&k===kind);
     const presented=kind==='claim'?changeLast(header.transactionsRoot):header.transactionsRoot;
     const actual=root(altered);
     assert.deepEqual([Number(n),kind,actual,presented],record);
     assert.notEqual(actual,presented);
     const r=kind==='missing'?receipts.slice(1):receipts;
     assert.throws(()=>requireCommitments({...header,transactionsRoot:presented},altered,r),/ordered transaction root/);
     rejected.push(kind);
   }
   const edits=[];
   if(n!=='12339359')for(const {index,i,label,copy} of paired(receipts)){
     const actual=root(copy), record=c.paired.find(([b,k])=>b===Number(n)&&i===k);
     assert.deepEqual([Number(n),i,index,actual],record);
     assert.notEqual(actual,header.receiptsRoot);
     assert.throws(()=>requireCommitments(header,txs,copy),/ordered receipt root/);
     edits.push(label);
   }
   rows.push({block:Number(n),receipts:receipts.length,transactionsRejected:rejected,receiptChangesRejected:edits});
 }
 return rows;
}

const [folder,boundary,...extra]=process.argv.slice(2);
assert(folder && boundary && extra.length===0,'supply archive root and independent boundary file');
const c=JSON.parse(readFileSync(new URL('checked-peer.json',import.meta.url))).archive.controls;
const roots=JSON.parse(readFileSync(boundary));
assert.deepEqual(Object.keys(roots),Object.keys(c.boundaryAnswers));
for(const [size,digest] of Object.entries(roots)){
 const rows=Array.from({length:Number(size)},(_,i)=>'0x'+Buffer.alloc(1+i%64,i%251).toString('hex'));
 assert.equal(root(rows),digest);
}
const result={scope:'MATCH_REPORTED_ROOTS',blocks:replay(folder,c),
 localBoundaryRecipe:'at index i, repeat byte (i mod 251) for 1+(i mod 64) bytes',
 localBoundaryRoots:roots,peerBoundaryInputs:'NOT_SUPPLIED',
 fullClientExecutionRepeated:false,privateHarnessRerun:false,publicAcceptance:0};
console.log(JSON.stringify(result,null,2));
