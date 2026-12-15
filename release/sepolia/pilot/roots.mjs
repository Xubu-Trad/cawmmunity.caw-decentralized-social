// Recompute both ordered tries from raw signed transactions and consensus
// receipts. This comparator accepts the observed Sepolia transaction types
// (0/2/3); a new type needs its own reviewed decoder. No gas-total shortcut.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fromGeth} from '../replay/receipts/compare.mjs';
export const eth=createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const {encodeRlp,keccak256,getBytes,Transaction,concat,toBeHex,toQuantity}=eth;
export const need=(value,why)=>{if(!value)throw Error(why);};
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const chain=11155111;
export const address='0x96a410ea1f13b954a8657ae9fe32c4eb8d6a7cd0';
export const funding='0x6b6327b497c1f7ed79c8d2ca9193a97f287d7531414ff5905f94e54d5be82a2c';
export const height=12339359;
export const paid=2500000000000000000n;
export function quantity(x){
  need(typeof x==='string'&&/^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(x),'quantity');
  return BigInt(x);
}
const int=n=>n===0n?'0x':toBeHex(n);
const rlpInt=x=>int(quantity(x));
function bytes(x,n){
  need(typeof x==='string'&&/^0x(?:[a-f0-9]{2})*$/.test(x)&&(n===undefined||x.length===2+2*n),'bytes');
  return x;
}

export {root} from '../replay/receipts/ordered.mjs';
import {requireCommitments} from '../replay/receipts/ordered.mjs';

export function wire(tx){
  need(tx.chainId==='0xaa36a7'&&['0x0','0x2','0x3'].includes(tx.type),'chain/type');
  const data=[rlpInt(tx.gas),tx.to===null?'0x':bytes(tx.to,20),rlpInt(tx.value),bytes(tx.input)];
  const sig=[rlpInt(tx.v),rlpInt(tx.r),rlpInt(tx.s)];
  if(tx.type==='0x0'){
    need([2n*BigInt(chain)+35n,2n*BigInt(chain)+36n].includes(quantity(tx.v)),'legacy chain');
    return encodeRlp([rlpInt(tx.nonce),rlpInt(tx.gasPrice),...data,...sig]);
  }
  need(tx.yParity===tx.v&&(tx.v==='0x1'||tx.v==='0x0'),'parity');
  const access=tx.accessList.map(x=>[bytes(x.address,20),x.storageKeys.map(y=>bytes(y,32))]);
  const blob=tx.type==='0x3'?[rlpInt(tx.maxFeePerBlobGas),tx.blobVersionedHashes.map(y=>bytes(y,32))]:[];
  return concat([toBeHex(quantity(tx.type)),encodeRlp([rlpInt(tx.chainId),rlpInt(tx.nonce),
    rlpInt(tx.maxPriorityFeePerGas),rlpInt(tx.maxFeePerGas),...data,access,...blob,...sig])]);
}
function addBloom(bits,input){
  const b=getBytes(keccak256(input));
  for(let i=0;i<6;i+=2){
    const n=((b[i]<<8)|b[i+1])&2047;
    bits[255-(n>>3)]|=1<<(n%8);
  }
}
const association=(obj,block,i)=>need(obj.blockHash===block.hash&&obj.blockNumber===block.number&&
  obj.transactionIndex===toQuantity(i),'wrong index or block');
export function reconstruct(block,receipts){
  const txs=block.transactions;
  need(block.number===toQuantity(height)&&Array.isArray(txs)&&Array.isArray(receipts)&&
    txs.length>0&&txs.length<=4096&&receipts.length===txs.length,'funding block');
  const ids=new Set(),encoded=[],raws=[],union=Buffer.alloc(256);
  let count=0,reverts=0,total=0n,deposit;
  for(const [i,tx] of txs.entries()){
    const r=receipts[i],raw=wire(tx),id=keccak256(raw);
    association(tx,block,i);association(r,block,i);
    need(id===tx.hash&&id===r.transactionHash&&!ids.has(id)&&r.type===tx.type,'hash/type');
    ids.add(id);
    const parsed=Transaction.from(raw);
    need(parsed.hash===id&&parsed.chainId===BigInt(chain)&&parsed.from?.toLowerCase()===tx.from&&
      r.from===tx.from&&r.to===tx.to,'wire signer');
    need(['0x0','0x1'].includes(r.status)&&Array.isArray(r.logs),'outcome');
    if(r.status==='0x0'){need(r.logs.length===0,'failed logs');reverts++;}
    const gas=quantity(r.cumulativeGasUsed);
    need(gas>total&&gas-total===quantity(r.gasUsed),'receipt gas increment');
    total=gas;
    const bits=Buffer.alloc(256);
    const logs=r.logs.map(x=>{
      association(x,block,i);
      need(x.transactionHash===id&&x.removed===false&&x.logIndex===toQuantity(count++)&&
        x.topics.length<=4,'log label');
      const topics=x.topics.map(t=>bytes(t,32));addBloom(bits,bytes(x.address,20));
      for(const t of topics)addBloom(bits,t);
      return [x.address,topics,bytes(x.data)];
    });
    need(eth.hexlify(bits)===r.logsBloom,'log bloom');
    for(let j=0;j<bits.length;j++)union[j]|=bits[j];
    const body=encodeRlp([rlpInt(r.status),int(gas),r.logsBloom,logs]);
    encoded.push(r.type==='0x0'?body:concat([toBeHex(quantity(r.type)),body]));
    raws.push(raw);
    if(id===funding){
      need(parsed.to?.toLowerCase()===address&&parsed.value===paid&&parsed.data==='0x'&&
        parsed.type===2&&r.status==='0x1','funding intent');
      deposit={index:i,sender:parsed.from,amountWei:String(parsed.value),hash:id,success:true};
    }
  }
  need(deposit&&eth.hexlify(union)===block.logsBloom,'block bloom or missing funding');
  requireCommitments(block,raws,encoded);
  return {encoded,ids:[...ids],deposit,count,reverts,finalGas:String(total)};
}

// Give Geth only immutable snapshots of the supplied bytes, never a path to
// the acquisition directory. This rebuilds commitments, not execution.
export function compareFunding(block,receipts){
  const {encoded,ids,deposit,count,reverts,finalGas}=reconstruct(block,receipts);
  const dir=mkdtempSync(join(tmpdir(),'caw-roots-'));
  try{
    for(const [name,x] of Object.entries({block,receipts}))
      writeFileSync(join(dir,name+'.json'),JSON.stringify(x),{flag:'wx',mode:0o600});
    const other=fromGeth(dir,block.hash);
    need(other.hash===block.hash&&other.block===height&&other.receiptsRoot===block.receiptsRoot&&
      other.receipts.length===ids.length&&other.receipts.every((x,i)=>
        x.transactionHash===ids[i]&&x.receipt===encoded[i]),'Geth comparison');
    return {deposit,height,hash:block.hash,transactionsRoot:block.transactionsRoot,
      receiptsRoot:block.receiptsRoot,receipts:ids.length,reverts,logs:count,
      receiptBytes:encoded.reduce((a,x)=>a+(x.length-2)/2,0),
      orderedSha256:sha(JSON.stringify(ids.map((x,i)=>[x,encoded[i]]))),
      headerGas:String(quantity(block.gasUsed)),cumulativeReceiptGas:finalGas,
      independentReceiptEncoding:true,executionReplayed:false};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
