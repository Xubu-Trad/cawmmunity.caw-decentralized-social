// No packets, terms, signatures, bodies or private keys in this journal.
// The last included entry is a reorg sentinel, not evidence of finality.
import {keccak256,toUtf8Bytes,getAddress} from 'ethers';
import {isHash,requireOk as need,chain} from '../adapter/wallet.mjs';

const id=values=>keccak256(toUtf8Bytes(JSON.stringify(values)));
const safeBlock=n=>Number.isSafeInteger(n)&&n>=0;
const shape=row=>{
  need(row && typeof row==='object' && !Array.isArray(row) &&
    ['intent','direct'].includes(row.kind) && isHash(row.digest),'Damaged delivery record');
  const saved=row.state==='included'||(row.state==='reverted'&&row.kind==='direct');
  need((saved || row.state==='pending') &&
    Object.keys(row).sort().join(',')===(saved?'block,digest,hash,kind,state,tx':'digest,kind,state') &&
    (!saved || (isHash(row.hash) && isHash(row.tx) && safeBlock(row.block))),'Damaged delivery record');
  return row;
};

// Direct grant/transfer calls have no inner authorization. Bind to the
// sender nonce, gas terms and exact call, not an unauthenticated tx hash.
export function directId(tx){
  need(BigInt(tx.chainId)===11155111n && BigInt(tx.value)===0n,'Incorrect direct network');
  return id(['caw.direct.1',chain,getAddress(tx.from),getAddress(tx.to),
    String(BigInt(tx.nonce)),String(BigInt(tx.gas??tx.gasLimit)),String(BigInt(tx.gasPrice)),keccak256(tx.data)]);
}

export function journal({domain,wallet,locks,storage,rpc}){
  need(isHash(domain),'Missing deployment identity');
  const key='caw.flights.1.'+id([chain,domain,getAddress(wallet)]);
  const read=()=>{
    const raw=storage.getItem(key);
    if(raw===null)return null;
    need(typeof raw==='string' && raw.length<=600,'Damaged delivery record');
    return shape(JSON.parse(raw));
  };
  const commit=row=>{
    const text=JSON.stringify(shape(row));
    storage.setItem(key,text);
    need(storage.getItem(key)===text,'Cannot remember delivery');
  };
  const run=fn=>{
    need(typeof locks?.request==='function','Local storage and Web Locks required for sending');
    return locks.request(key,{mode:'exclusive',ifAvailable:true},async lock=>{
      need(lock,'Another tab is using this deployment');
      return fn();
    });
  };
  async function canonical(row){
    need(await rpc('eth_chainId',[])===chain,'Network changed');
    const b=await rpc('eth_getBlockByNumber',['0x'+row.block.toString(16),false]);
    return b?.hash===row.hash && Number(b.number)===row.block && b.transactions?.includes(row.tx)===true;
  }
  async function status(){
    const row=read();
    if(!row || row.state==='pending')return row;
    if(!await canonical(row))return {kind:row.kind,digest:row.digest,state:'uncertain'};
    return row;
  }
  // The lock covers the last preflight, durable write and transmission.
  // An exception (including a lost reply) never clears the write-ahead marker.
  function deliver(kind,digest,send,preflight=async()=>{}){
    return run(async()=>{
      const existing=await status();
      need(!existing || ['included','reverted'].includes(existing.state),'Resolve the prior delivery first');
      need(existing?.digest!==digest,'Already included');
      await preflight();
      need(JSON.stringify(existing)===JSON.stringify(read()),'Record changed during preflight');
      const marker={kind,digest,state:'pending'};
      commit(marker);
      return send();
    });
  }
  // Only the caller that independently recomputed inclusion may acknowledge
  // this entry. An arbitrary manual search must not clear another operation.
  function acknowledge({kind,digest,block,hash,tx,reverted=false}){
    return run(async()=>{
      const old=read();
      if(!old||old.digest!==digest||old.kind!==kind)return false;
      need(!reverted||kind==='direct','A failed sponsor attempt cannot release an intent');
      const row=shape({kind,digest,block,hash,tx,state:reverted?'reverted':'included'});
      need(await canonical(row),'Block changed. Recover again');
      commit(row);
      return true;
    });
  }
  return {status,deliver,acknowledge,key};
}
