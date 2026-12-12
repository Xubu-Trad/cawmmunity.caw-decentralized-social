// An automining node may have already mined the transaction when the wallet
// returns the hash. Check that hash immediately and without waiting for a new head.
export async function minedReceipt(provider,hash,timeout=60000){
  const deadline=Date.now()+timeout;
  const expired=()=>Object.assign(Error('Receipt check timed out. Recheck the saved hash.'),{code:'TIMEOUT'});
  let timer;
  const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(expired()),timeout);});
  try{
    for(;;){
      const receipt=await Promise.race([provider.getTransactionReceipt(hash),limit]);
      if(receipt){
        if(receipt.hash!==hash)throw Error('Receipt hash mismatch.');
        return receipt;
      }
      const remaining=deadline-Date.now();
      if(remaining<=0)throw expired();
      await Promise.race([new Promise(resolve=>setTimeout(resolve,Math.min(600,remaining))),limit]);
    }
  }finally{clearTimeout(timer);}
}
