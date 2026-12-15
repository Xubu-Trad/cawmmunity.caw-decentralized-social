// Only disposable local accounts. No caller-supplied endpoint, actor or key.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {eth,chain,sha} from '../../release/sepolia/pilot/roots.mjs';
import {readLocalBlock} from '../../release/sepolia/pilot/history-reader.mjs';
import {compareBlocks,initialize} from '../../release/sepolia/replay/execute.mjs';
import {verifyFundedArtifacts} from '../../release/sepolia/funded-build.mjs';
const {ContractFactory,JsonRpcProvider,keccak256}=eth;
const clock=1900000000;
export async function local(path,task){
  const file=readFileSync(path);
  assert.equal(sha(file),'7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7');
  const artifacts=JSON.parse(file);
  verifyFundedArtifacts(artifacts);
  const child=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chain),
    '--hardfork','cancun','--order','fifo','--timestamp',String(clock),'--accounts','40',
    '--mnemonic-random','12'],{env:{PATH:process.env.PATH},stdio:['ignore','pipe','pipe']});
  const stopped=once(child,'close');
  child.stderr.resume();
  let pair,source,other;
  try{
    let url;
    for await(const line of createInterface({input:child.stdout})){
      const live=/^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
      if(live){url='http://'+live[1];break;}
    }
    child.stdout.resume();
    assert.ok(url);
    const options={cacheTimeout:-1,batchStallTime:1,polling:true};
    source=new JsonRpcProvider(url,undefined,options);
    const rpc=source.send.bind(source);
    pair=await initialize(url,rpc);
    other=new JsonRpcProvider(pair.target.url,undefined,options);
    const replay=pair.target.rpc;
    let height=0,previous=(await source.getBlock(0)).hash,attempts=0,refusals=0;
    async function mine(request,expect=1){
      const tx=await request;
      const a=await readLocalBlock(rpc,++height,previous);
      assert.equal(a.entries.length,1);
      const [signed]=a.entries;
      assert.equal(signed.hash,tx.hash);
      assert.equal(signed.signer,tx.from);
      assert.equal(Number(signed.status),expect);
      assert.equal(await replay('eth_sendRawTransaction',[signed.txBytes]),tx.hash);
      await replay('evm_setNextBlockTimestamp',[clock+height]);
      await replay('evm_mine',[]);
      const b=await readLocalBlock(replay,height,previous);
      compareBlocks(a,b);
      previous=b.hash;
      attempts++;
      if(!expect)refusals++;
      return signed.logs;
    }
    // Fork from one byte-identical starting point for each branch.
    async function branch(job){
      const n=height,parent=previous;
      const [a,b]=await Promise.all([rpc('evm_snapshot',[]),replay('evm_snapshot',[])]);
      const result=await job();
      assert.equal(await rpc('evm_revert',[a]),true);
      assert.equal(await replay('evm_revert',[b]),true);
      for(const read of [rpc,replay])assert.equal((await read('eth_getBlockByNumber',['latest',false])).hash,parent);
      height=n;
      previous=parent;
      return result;
    }
    const [deployer,...actors]=await source.listAccounts();
    async function create(role,...args){
      const {abi,evm}=artifacts[role];
      const c=await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
      await mine(c.deploymentTransaction());
      assert.equal(await source.getCode(c.target),await other.getCode(c.target));
      return c;
    }
    const token=await create('TestCaw');
    const registry=await create('CawUsernameRegistration',token.target);
    const ledger=await create('FundedNames',registry.target);
    const runtime=keccak256(await source.getCode(token.target));
    assert.equal(runtime,await registry.CAW_RUNTIME());
    const result=await task({actors,token,registry,ledger,mine,branch,views:[source,other]});
    assert.deepEqual(await replay('eth_accounts',[]),[]);
    return {runtime,attempts,refusals,isolatedNodes:2,independentOperators:false,publicTransactions:0,result};
  }finally{
    source?.destroy();
    other?.destroy();
    child.kill('SIGTERM');
    await Promise.all([stopped,pair?.close()]);
  }
}
