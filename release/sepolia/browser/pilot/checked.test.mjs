// A real mined revert with a consumed EOA nonce on a disposable local chain.
import test from 'node:test';
import assert from 'node:assert/strict';
import {keccak256,hexlify,toQuantity} from 'ethers';
import {ml_dsa65} from '../../../../integration/local-console/registration/node_modules/@noble/post-quantum/ml-dsa.js';
import {fixture} from '../adapter/fixture.mjs';
import {grantCall,chain} from '../adapter/wallet.mjs';
import {directId} from './flight.mjs';
import {checkedLocal} from './checked.mjs';
import {lookup} from './rescue.mjs';

test('included grant, a second reverted claim, fee-bound lookup without local storage', {timeout:90000}, async()=>{
  const keys=ml_dsa65.keygen(new Uint8Array(32).fill(17));
  keys.secretKey.fill(0);
  const session=await fixture(process.env.CAW_PILOT_ARTIFACTS,hexlify(keys.publicKey));
  try{
    const {record,rpc,user}=session;
    const call=grantCall(record,'claim');
    for(const n of [0,1]){
      const nonce=await rpc('eth_getTransactionCount',[user,'latest']);
      assert.equal(nonce,toQuantity(n));
      const tx={from:user,to:call.to,data:call.data,value:'0x0',nonce,gas:'0x493e0',
        gasPrice:await rpc('eth_gasPrice',[]),chainId:chain};
      const hash=await rpc('eth_sendTransaction',[tx]);
      const saved={kind:'direct',hash,sender:user,to:call.to,names:[],digest:directId(tx),
        envelope:directId(tx),callHash:keccak256(call.data)};
      const found=await checkedLocal({rpc,record,saved});
      assert.equal(!!found.reverted,n===1);
      assert.equal(found.finalized,false);
      const fresh=await lookup(record,rpc,user,saved.digest);
      assert.equal(fresh.tx,hash);
      assert.equal(fresh.reverted,n===1);
      assert.equal(await rpc('eth_getTransactionCount',[user,'latest']),toQuantity(n+1));
      await assert.rejects(checkedLocal({rpc,record,saved:{...saved,envelope:directId({...tx,gas:'0x493df'})}}),/quote/);
      await assert.rejects(checkedLocal({rpc,record,saved:{...saved,callHash:keccak256('0x')}}),/differs/);
    }
  }finally{await session.close();}
});
