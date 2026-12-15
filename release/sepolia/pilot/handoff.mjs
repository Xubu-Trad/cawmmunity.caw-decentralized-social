// A comparison of six ordinary, authorized transaction orders on the
// identical local state. New empty simulation for every run. No RPC input,
// external keys, remote posting or contract modifications. Only the
// assigned ERC-721 operator has a separate transaction nonce here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {verifyFundedArtifacts} from '../funded-build.mjs';
import {compare} from './terms.mjs';
import {eth,chain,root} from './roots.mjs';

const {ContractFactory,JsonRpcProvider,Transaction,id,keccak256,toQuantity,ZeroHash}=eth;
const base=10n**18n;
const [path,...rest]=process.argv.slice(2);
assert.ok(path&&!rest.length);
const compiled=JSON.parse(readFileSync(path));
verifyFundedArtifacts(compiled);
const anvil=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chain),
  '--hardfork','cancun','--accounts','5','--mnemonic-random','12','--order','fifo',
  '--timestamp','1900000000'],{env:{PATH:process.env.PATH},stdio:['ignore','pipe','pipe']});
const stopped=once(anvil,'close');
anvil.stderr.resume();
let provider,step='boot';
try{
  let url;
  for await(const line of createInterface({input:anvil.stdout})){
    const found=/^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if(found){url='http://'+found[1];break;}
  }
  anvil.stdout.resume();
  assert.ok(url);
  provider=new JsonRpcProvider(url,undefined,{polling:true,cacheTimeout:-1,batchStallTime:1});
  const rpc=(m,p=[])=>provider.send(m,p);
  assert.equal(await rpc('eth_chainId'),toQuantity(chain));
  assert.equal((await rpc('eth_getBlockByNumber',['0x0',false])).hash,
    '0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92');
  const [deployer,payer,seller,recipient,operator]=await provider.listAccounts();
  const units=n=>BigInt(n)*base;
  const readable=(_,n)=>typeof n==='bigint'?String(n):n;
  async function confirm(request){
    const tx=await request;
    let rc;
    for(let i=0;i<120&&!rc;i++){
      rc=await provider.getTransactionReceipt(tx.hash);
      if(!rc)await sleep(25);
    }
    assert.ok(rc && rc.status===1 && rc.index===0 && rc.from===tx.from);
    const raw=await rpc('eth_getRawTransactionByHash',[tx.hash]);
    const signed=Transaction.from(raw);
    assert.equal(keccak256(raw),tx.hash);
    assert.equal(signed.from,tx.from);
    assert.equal(signed.chainId,BigInt(chain));
    assert.equal(signed.value,0n);
    assert.equal(signed.data,tx.data);
    const block=await rpc('eth_getBlockByHash',[rc.blockHash,false]);
    assert.deepEqual(block.transactions,[tx.hash]);
    assert.equal(root([raw]),block.transactionsRoot);
    return tx.hash;
  }
  async function deploy(role,...args){
    const {abi,evm}=compiled[role];
    const c=await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
    await confirm(c.deploymentTransaction());
    return c;
  }
  step='initial accounts';
  const token=await deploy('TestCaw');
  const reg=await deploy('CawUsernameRegistration',token.target);
  const ledger=await deploy('FundedNames',reg.target);
  const names=['amberjay','blackfin'];
  const ids=names.map(id);
  const act=(sender,i,epoch,op,n)=>confirm(ledger.connect(sender).execute([
    op,ids[i],epoch,units(n),ZeroHash,0,op===4?'first frost':''
  ]));
  for(const [i,actor] of [payer,seller].entries()){
    const t=token.connect(actor);
    await confirm(t.claim());
    await confirm(t.approve(reg.target,units(1000000)));
    await confirm(reg.connect(actor).register(names[i]));
    await confirm(t.approve(ledger.target,units(80000)));
    await act(actor,i,1,0,80000);
    await act(actor,i,1,2,100);
  }
  // A single-name approval, never a standing approval over all names.
  await confirm(reg.connect(seller).approve(operator.address,ids[1]));
  assert.equal(await reg.isApprovedForAll(seller.address,operator.address),false);
  async function account(actor,epoch){
    const asset=ids[1];
    const [[owner,rev],credit,stake,direct,earned,vault,total,locked]=await Promise.all([
      reg.authority(asset),ledger.credit(asset),ledger.stake(asset),ledger.directEarned(asset),
      ledger.stakingEarned(asset),token.balanceOf(ledger.target),ledger.totalCredit(),ledger.totalStake()
    ]);
    assert.equal(owner,actor.address);assert.equal(rev,BigInt(epoch));
    assert.equal(vault,total+locked);
    assert.equal(total,credit+await ledger.credit(ids[0]));
    assert.equal(locked,stake+await ledger.stake(ids[0]));
    return {credit,stake,direct,earned};
  }
  const reviewed=await account(seller,1);
  assert.deepEqual(reviewed,{credit:units(79900),stake:units(100),direct:0n,earned:0n});
  const original=await token.balanceOf(seller.address);
  const outcomes=[],transferIds=new Set();
  for(const [name,post,debit,lock,liquid,principal] of [
    ['unchanged',false,0,0,79900,100],
    ['reward',true,0,0,84900,100],
    ['withdraw',false,4000,0,75900,100],
    ['stake',false,0,4000,75900,4100],
    ['unstake',false,0,-100,80000,0],
    ['reward then withdraw',true,5000,0,79900,100]
  ]){
    step=name;
    const point=await rpc('evm_snapshot');
    assert.deepEqual(await account(seller,1),reviewed);
    assert.equal(await token.balanceOf(recipient.address),0n);
    if(post)await act(payer,0,1,4,5000);
    if(debit)await act(seller,1,1,1,debit);
    if(lock)await act(seller,1,1,lock>0?2:3,Math.abs(lock));
    assert.equal(await reg.getApproved(ids[1]),operator.address);
    const actual=await account(seller,1);
    assert.deepEqual(actual,{credit:units(liquid),stake:units(principal),
      direct:0n,earned:units(post?5000:0)});
    const sale=reg.connect(operator)['safeTransferFrom(address,address,uint256)'];
    transferIds.add(await confirm(sale(seller.address,recipient.address,ids[1],{
      type:2,nonce:0,gasLimit:500000,maxFeePerGas:3000000000n,maxPriorityFeePerGas:1000000000n
    })));
    assert.equal(await reg.getApproved(ids[1]),eth.ZeroAddress);
    assert.deepEqual(await account(recipient,2),actual);
    assert.equal(await token.balanceOf(seller.address),original+units(debit));
    assert.equal(await token.balanceOf(recipient.address),0n);
    if(principal)await act(recipient,1,2,3,principal);
    const paid=units(liquid+principal);
    await act(recipient,1,2,1,liquid+principal);
    assert.equal(await token.balanceOf(recipient.address),paid);
    assert.deepEqual(await account(recipient,2),{...actual,credit:0n,stake:0n});
    const vault=await token.balanceOf(ledger.target);
    assert.equal(vault+paid+units(debit),units(160000));
    outcomes.push({name,actual,withdrawn:paid,...compare(reviewed,actual)});
    assert.equal(await rpc('evm_revert',[point]),true);
  }
  assert.equal(transferIds.size,1);
  console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',scope:'SIX_LOCAL_APPROVED_OPERATOR_TRANSFERS',
    chain:'isolated Anvil',decimals:18,sameSignedTransfer:true,bindingTermsEnforced:false,
    independentParticipants:false,reviewed,outcomes},readable,2));
}catch(err){
  const line=String(err.stack).split('\n').find(x=>x.includes('handoff.mjs:'))?.split('handoff.mjs:').at(-1);
  console.error('Local handoff incomplete',step,err.code??err.name,line?.slice(0,18)??'unknown');
  process.exitCode=1;
}finally{
  provider?.destroy();anvil.kill('SIGTERM');await stopped;
}
