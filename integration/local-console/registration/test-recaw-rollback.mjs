import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {Contract,parseEther} from 'ethers';
import {serveCheckpointPortal} from './checkpoint-portal.mjs';
import {singlePostProof} from './single-post-proof.mjs';

export async function testRecawRollback({endpoint,rpc,provider,token,pool,actions,staker,payer,mine}){
  const snapshot=await rpc('evm_snapshot',[]);
  const server=http.createServer((req,res)=>serveCheckpointPortal(req,res,rpc,'127.0.0.1:'+server.address().port));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  try{
    const originalAuthor=await provider.getSigner(4),second=await provider.getSigner(3);
    const u=n=>parseEther(String(n));
    await mine(token.transfer(originalAuthor.address,u(5000)));
    await mine(token.transfer(staker.address,u(300)));
    for(const [who,weight] of [[staker,100],[second,300]]){
      await mine(token.connect(who).approve(pool.target,u(weight)));
      await mine(pool.connect(who).stake(u(weight)));
    }
    const members=[staker.address,second.address].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
    const follows=new Contract(actions.follow,['function follow(string,string,address,address[])'],payer);
    await mine(token.approve(follows.target,u(30000)));
    await mine(follows.follow('hunter01','reader01',originalAuthor.address,members));
    await mine(token.connect(originalAuthor).approve(pool.target,u(5000)));
    const beforeOriginal=await rpc('evm_snapshot',[]);
    if(process.send && process.env.CAW_ANCESTRY_TIMESTAMP){
      await rpc('evm_setNextBlockTimestamp',[Number(process.env.CAW_ANCESTRY_TIMESTAMP)]);
    }
    const postOptions=process.send && process.env.CAW_ANCESTRY_TIMESTAMP
      ? {type:0,gasLimit:1000000,gasPrice:2000000000n} : {};
    const post=await mine(pool.connect(originalAuthor).publish('reader01','original survives the reCAW rollback',postOptions));
    const proof=await singlePostProof(rpc,{hash:post.hash,blockHash:post.blockHash,block:post.blockNumber},await rpc('eth_blockNumber',[]));
    const recaws=new Contract(actions.recaw,['function recaw(string,bytes32,address[],(uint256 height,bytes header,bytes txBytes,bytes receipt))'],payer);
    await mine(token.approve(recaws.target,u(4000)));
    const parent=await rpc('evm_snapshot',[]);
    await rpc('evm_mine',[]);await rpc('evm_mine',[]);
    const rc=await mine(recaws.recaw('hunter01',post.hash,members,proof,{gasLimit:1200000}));
    const raw=await rpc('eth_getRawTransactionByHash',[rc.hash]);
    const url='http://127.0.0.1:'+server.address().port+'/checkpoint/following';
    if(process.send && process.env.CAW_ANCESTRY_TIMESTAMP){
      const done=once(process,'message');
      process.send({endpoint,url,beforeOriginal,original:post.hash,originalBlock:post.blockHash,
        originalHeight:post.blockNumber,hash:rc.hash,height:rc.blockNumber,author:originalAuthor.address});
      await done;
      return;
    }
    const child=spawn('python3',['test-recaw-rollback.py'],{cwd:fileURLToPath(new URL('.',import.meta.url)),stdio:['pipe','inherit','inherit']});
    child.stdin.end(JSON.stringify({url,endpoint,raw,parent,beforeOriginal,hash:rc.hash,original:post.hash,originalBlock:post.blockHash,
      token:token.target,pool:pool.target,payer:payer.address,author:originalAuthor.address,first:staker.address,second:second.address,
      approve:token.interface.encodeFunctionData('approve',[pool.target,u(200)]),stake:pool.interface.encodeFunctionData('stake',[u(200)])}));
    assert.equal((await once(child,'exit'))[0],0);
  }finally{server.close();await rpc('evm_revert',[snapshot]);}
}
