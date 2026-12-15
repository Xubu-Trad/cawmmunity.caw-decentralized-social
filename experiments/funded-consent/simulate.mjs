// Opt-in transfer experiment. Starts a disposable loopback Anvil with no fork.
// The only input is the digest-pinned PR #82 four-contract artifact. No RPC
// parameters, wallet files, credentials, live tokens or deployment output.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {verifyFundedArtifacts} from '../../release/sepolia/funded-build.mjs';
import {compile} from './compile.mjs';
import {eth,root} from '../../release/sepolia/pilot/roots.mjs';
const chain=11155111; // The unchanged PR #82 test-token constructor checks this ID.

const {ContractFactory,JsonRpcProvider,Transaction,id,keccak256,toQuantity,ZeroHash}=eth;
const base=10n**18n;
const [path,...rest]=process.argv.slice(2);
assert.ok(path&&!rest.length);
const reviewedBytes=readFileSync(path);
const fourSha256=createHash('sha256').update(reviewedBytes).digest('hex');
assert.equal(fourSha256,'7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7');
const compiled=JSON.parse(reviewedBytes);
verifyFundedArtifacts(compiled);
const adjunct=compile(),declined=compile("Declined");
const artifactHash=keccak256('0x'+adjunct.evm.bytecode.object);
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
  async function confirm(request,expected=1){
    const tx=await request;
    let rc;
    for(let i=0;i<120&&!rc;i++){
      rc=await provider.getTransactionReceipt(tx.hash);
      if(!rc)await sleep(25);
    }
    assert.ok(rc && rc.status===expected && rc.index===0 && rc.from===tx.from);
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
    assert.equal(rc.cumulativeGasUsed,rc.gasUsed);
    assert.equal(rc.type,signed.type);
    const rlp=eth.encodeRlp([rc.status===1?'0x01':'0x',eth.toBeHex(rc.cumulativeGasUsed),
      rc.logsBloom,rc.logs.map(log=>[log.address,Array.from(log.topics),log.data])]);
    const envelope=rc.type===0?rlp:eth.concat([eth.toBeHex(rc.type),rlp]);
    assert.equal(root([envelope]),block.receiptsRoot);
    if(!expected)assert.deepEqual(rc.logs,[]);
    return rc;
  }
  async function deploy(role,...args){
    const {abi,evm}=role==='LocalConsent'?adjunct:role==='Declined'?declined:compiled[role];
    const c=await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
    await confirm(c.deploymentTransaction());
    return c;
  }
  step='initial accounts';
  const token=await deploy('TestCaw');
  const reg=await deploy('CawUsernameRegistration',token.target);
  const ledger=await deploy('FundedNames',reg.target);
  step='registration';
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
  step='comparator and separate test balances';
  const helper=await deploy('LocalConsent',ledger.target);
  const second=await deploy('LocalConsent',ledger.target);
  const asset=ids[1];
  const grant=async venue=>confirm(reg.connect(seller).approve(venue,asset));
  await grant(helper.target);
  await confirm(token.connect(recipient).claim());
  const price=units(700);
  const buyer=token.connect(recipient);
  await confirm(buyer.approve(helper.target,price));
  const history=v=>keccak256(eth.AbiCoder.defaultAbiCoder().encode(
    ['uint256','uint256'],[v.direct,v.earned]));
  const types={Terms:helper.interface.getFunction('digest').inputs[0].components.map(
    ({name,type})=>({name,type}))};
  const now=async()=>BigInt((await rpc('eth_getBlockByNumber',['latest',false])).timestamp);
  const start=await now();
  const exact={
    ledger:ledger.target,registry:reg.target,currency:token.target,sender:seller.address,
    recipient:recipient.address,id:asset,epoch:1n,price,creditMin:reviewed.credit,
    creditMax:reviewed.credit,stakeMin:reviewed.stake,stakeMax:reviewed.stake,
    totalMin:units(80000),totalMax:units(80000),history:history(reviewed),
    start,end:start+600n,salt:id('amber market / local / 1')
  };
  const any=eth.MaxUint256;
  const loose={creditMin:0n,stakeMin:0n,totalMin:0n,creditMax:any,stakeMax:any,totalMax:any,history:ZeroHash};
  const terms=(over={})=>({...exact,...over});
  const domain={name:'CAW isolated settlement',version:'1',chainId:chain,verifyingContract:helper.target};
  const sign=async (t,ctx=domain)=>{
    const digest=eth.TypedDataEncoder.hash(ctx,types,t);
    if(ctx===domain)assert.equal(digest,await helper.digest(t));
    const offer=await seller.signTypedData(ctx,types,t);
    const consent=await recipient.signTypedData(ctx,types,t);
    assert.equal(eth.recoverAddress(digest,offer),seller.address);
    assert.equal(eth.recoverAddress(digest,consent),recipient.address);
    return [t,offer,consent];
  };
  const relay=helper.connect(operator);
  const sellerCash=()=>token.balanceOf(seller.address);
  const buyerCash=()=>token.balanceOf(recipient.address);
  const capture=async t=>{
    const key=await helper.digest(t);
    return Promise.all([sellerCash(),buyerCash(),token.allowance(recipient.address,helper.target),
      reg.authority(asset).then(pair=>[...pair]),reg.getApproved(asset),helper.closed(key),ledger.stake(asset),
      ledger.credit(asset),ledger.directEarned(asset),ledger.stakingEarned(asset),
      ledger.totalCredit(),ledger.totalStake(),token.balanceOf(ledger.target)]);
  };
  const output=[];
  async function run(label,fn){
    step=label;
    const n=await rpc('evm_snapshot');
    assert.deepEqual(await account(seller,1),reviewed);
    const result=await fn();
    output.push({label,...result});
    assert.equal(await rpc('evm_revert',[n]),true);
  }
  async function refuse(args,rule,action=relay.settle,stamp=null){
    const before=await capture(args[0]);
    // Preserve both the specific refusal at simulation and a mined status
    // zero for the same arguments. A relay pays simulated gas either way.
    const overrides={gasLimit:750000n};
    let snap;
    if(stamp!==null){
      snap=await rpc('evm_snapshot');
      await rpc('evm_setNextBlockTimestamp',[Number(stamp)]);
      await rpc('evm_mine');
      assert.equal(await now(),stamp);
    }
    await assert.rejects(action.staticCall(...args,overrides),e=>{
      assert.equal(e.code,'CALL_EXCEPTION');
      if(rule==='ALLOWANCE'||rule==='BALANCE') {
        const type=rule==='ALLOWANCE'?'ERC20InsufficientAllowance':'ERC20InsufficientBalance';
        assert.equal(e.data?.slice(0,10),id(type+'(address,uint256,uint256)').slice(0,10));
      }
      else if(rule==='SIGNATURE')assert.equal(e.data?.slice(0,10),id('ECDSAInvalidSignatureLength(uint256)').slice(0,10));
      else assert.equal(e.reason,rule);
      return true;
    });
    if(stamp!==null){
      assert.equal(await rpc('evm_revert',[snap]),true);
      await rpc('evm_setNextBlockTimestamp',[Number(stamp)]);
    }
    const receipt=await confirm(action(...args,overrides),0);
    if(stamp!==null)assert.equal(BigInt((await rpc('eth_getBlockByHash',[receipt.blockHash,false])).timestamp),stamp);
    assert.deepEqual(await capture(args[0]),before);
    return {outcome:'REFUSED',rule,receipt:receipt.status,unchanged:true};
  }
  async function accept(args){
    const t=args[0],key=await helper.digest(t);
    const before=await account(seller,t.epoch);
    const [from,to,allowance]=await capture(t);
    assert.equal(await helper.closed(key),false);
    const receipt=await confirm(relay.settle(...args,{gasLimit:750000n}));
    const last=helper.interface.parseLog(receipt.logs.at(-1));
    assert.equal(last.name,'Settled');
    assert.deepEqual([...last.args],[key,BigInt(asset),before.credit,before.stake,t.price]);
    assert.equal(await helper.closed(key),true);
    assert.equal(await reg.getApproved(asset),eth.ZeroAddress);
    assert.deepEqual(await account(recipient,t.epoch+1n),before);
    const total=before.credit+before.stake;
    assert.equal(await sellerCash(),from+t.price);
    assert.equal(await buyerCash(),to-t.price);
    assert.equal(await token.allowance(recipient.address,helper.target),allowance-t.price);
    assert.equal(await token.balanceOf(helper.target),0n);
    assert.equal(await token.balanceOf(operator.address),0n);
    // Prove actual control, accounting for payment outside the NFT vault.
    if(before.stake)await act(recipient,1,2,3,before.stake/base);
    await act(recipient,1,2,1,total/base);
    assert.equal(await buyerCash(),to-t.price+total);
    assert.deepEqual(await account(recipient,2),{...before,credit:0n,stake:0n});
    return {outcome:t.price?'PAID':'GIFT',price:t.price,credit:before.credit,
      stake:before.stake,direct:before.direct,earned:before.earned,withdrawn:total,
      receipt:receipt.status};
  }
  const fixed=await sign(exact);
  const reward=()=>act(payer,0,1,4,5000);
  const withdraw=amount=>act(seller,1,1,1,amount);
  const lock=amount=>act(seller,1,1,2,amount);
  const move=(by,from,to)=>confirm(reg.connect(by)['safeTransferFrom(address,address,uint256)'](
    from.address,to.address,asset,{gasLimit:500000n}));
  await run('paid exact',()=>accept(fixed));
  await run('missing acceptance',()=>refuse([exact,fixed[1],'0x'],'SIGNATURE'));
  await run('reward exceeds exact',async()=>{await reward();return refuse(fixed,'CREDIT');});
  await run('debit below exact',async()=>{await withdraw(4000);return refuse(fixed,'CREDIT');});
  await run('same total different credit',async()=>{await lock(4000);return refuse(fixed,'CREDIT');});
  await run('same total different stake',async()=>{
    const termsOnly=await sign(terms({creditMin:0n,creditMax:any}));
    await act(seller,1,1,3,100);return refuse(termsOnly,'STAKE');
  });
  await run('same balances different history',async()=>{
    await reward();await withdraw(5000);return refuse(fixed,'HISTORY');
  });
  await run('accepted gift without payment approval',async()=>{
    await confirm(buyer.approve(helper.target,0n));
    return accept(await sign(terms({price:0n})));
  });
  await run('buyer floor permits more',async()=>{
    const offer=await sign(terms({...loose,totalMin:units(80000)}));
    await reward();return accept(offer);
  });
  await run('buyer floor blocks less',async()=>{
    const offer=await sign(terms({...loose,totalMin:units(80000)}));
    await withdraw(4000);return refuse(offer,'TOTAL');
  });
  await run('seller cap permits less',async()=>{
    const offer=await sign(terms({...loose,totalMax:units(80000)}));
    await withdraw(4000);return accept(offer);
  });
  await run('seller cap blocks more',async()=>{
    const offer=await sign(terms({...loose,totalMax:units(80000)}));
    await reward();return refuse(offer,'TOTAL');
  });
  await run('total alone permits a different composition',async()=>{
    const offer=await sign(terms({...loose,totalMin:units(80000),totalMax:units(80000)}));
    await lock(4000);return accept(offer);
  });
  await run('bounded gift at upper endpoint',async()=>{
    const offer=await sign(terms({price:0n,creditMax:units(84900),totalMax:units(85000),history:ZeroHash}));
    await reward();return accept(offer);
  });
  await run('bounded sale at lower endpoint',async()=>{
    const offer=await sign(terms({creditMin:units(75900),totalMin:units(76000)}));
    await withdraw(4000);return accept(offer);
  });
  await run('cancelled by sender',async()=>{
    await confirm(helper.connect(seller).cancel(exact));
    return refuse(fixed,'CLOSED');
  });
  await run('recipient refusal',async()=>{
    await confirm(helper.connect(recipient).cancel(exact));
    return refuse(fixed,'CLOSED');
  });
  await run('third party cannot cancel',()=>refuse([exact],'PARTY',relay.cancel));
  await run('missing payment approval',async()=>{
    await confirm(buyer.approve(helper.target,price-1n));return refuse(fixed,'ALLOWANCE');
  });
  await run('no specific approval',async()=>{
    await grant(eth.ZeroAddress);return refuse(fixed,'NAME_APPROVAL');
  });
  await run('standing approval cannot replace per-name approval',async()=>{
    await grant(eth.ZeroAddress);
    await confirm(reg.connect(seller).setApprovalForAll(helper.target,true));
    assert.equal(await reg.isApprovedForAll(seller.address,helper.target),true);
    return refuse(fixed,'NAME_APPROVAL');
  });
  await run('replacement approval',async()=>{
    await grant(operator.address);return refuse(fixed,'NAME_APPROVAL');
  });
  await run('standing operator transferred first',async()=>{
    await confirm(reg.connect(seller).setApprovalForAll(operator.address,true));
    await move(operator,seller,operator);
    return refuse(fixed,'OWNER_EPOCH');
  });
  await run('return to seller under a new epoch',async()=>{
    await move(seller,seller,operator);await move(operator,operator,seller);
    await grant(helper.target);
    await account(seller,3);
    return refuse(fixed,'OWNER_EPOCH');
  });
  await run('bound signature against a second comparator',async()=>{
    await grant(second.target);
    await confirm(buyer.approve(second.target,price));
    const before=await token.allowance(recipient.address,second.target);
    const result=await refuse(fixed,'CONSENT',second.connect(operator).settle);
    assert.equal(await second.closed(await second.digest(exact)),false);
    assert.equal(await token.allowance(recipient.address,second.target),before);
    return result;
  });
  await run('different chain domain',async()=>refuse(await sign(exact,{...domain,chainId:31337}),'CONSENT'));
  await run('different registry in terms',async()=>refuse(await sign(terms({registry:ledger.target})),'SCOPE'));
  await run('different payment token in terms',async()=>refuse(await sign(terms({currency:ledger.target})),'SCOPE'));
  await run('mismatched offer and acceptance',async()=>{
    const other=await sign(terms({price:price+1n}));
    return refuse([exact,fixed[1],other[2]],'CONSENT');
  });
  await run('competing deals',async()=>{
    const later=await sign(terms({salt:id('competing')}));await accept(fixed);
    return refuse(later,'OWNER_EPOCH');
  });
  await run('repeated order',async()=>{await accept(fixed);return refuse(fixed,'CLOSED');});
  await run('601 second interval',async()=>refuse(await sign(terms({end:start+601n})),'WINDOW'));
  await run('not yet active',async()=>refuse(await sign(terms({start:start+30n})),'WINDOW'));
  await run('expired by one second',async()=>{
    return refuse(fixed,'WINDOW',relay.settle,exact.end+1n);
  });
  await run('exact deadline',async()=>{
    await rpc('evm_setNextBlockTimestamp',[Number(exact.end)]);
    const outcome=await accept(fixed);
    const tip=Number(await rpc('eth_blockNumber'));
    const block=await rpc('eth_getBlockByNumber',[toQuantity(tip-2),false]);
    assert.equal(BigInt(block.timestamp),exact.end);
    return outcome;
  });
  await run('insufficient buyer cash',async()=>{
    const amount=await buyerCash();
    await confirm(buyer.transfer(payer.address,amount-price+1n));
    return refuse(fixed,'BALANCE');
  });
  // The following two cases replace only the delivery leg with an explicit
  // failing double. The payment token is still the original pinned TestCaw.
  for(const changed of [false,true]){
    await run(changed?'double reports changed credit':'double declines delivery',async()=>{
      const mirror=await deploy('Declined',token.target,seller.address,recipient.address,price,changed);
      const venue=await deploy('LocalConsent',mirror.target);
      const intent=terms({...loose,registry:mirror.target,ledger:mirror.target});
      const args=await sign(intent,{...domain,verifyingContract:venue.target});
      await confirm(mirror.connect(seller).choose(venue.target));
      await confirm(buyer.approve(venue.target,price));
      const result=await refuse(args,changed?'DELIVERY':'DECLINED_AFTER_PAYMENT',venue.connect(operator).settle);
      assert.equal(await venue.closed(await venue.digest(intent)),false);
      assert.equal(await token.allowance(recipient.address,venue.target),price);
      assert.deepEqual([...(await mirror.authority(asset))],[seller.address,1n]);
      assert.equal(await mirror.credit(asset),20n);
      return {...result,double:true};
    });
  }
  console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',scope:'LOCAL_OPT_IN_EOA_TERMS',
    chain:'disposable Anvil with test-token chain ID',production:false,independentReview:false,
    decimals:18,fourSha256,artifactHash,reviewed,count:output.length,output},readable,2));
}catch(err){
  const line=String(err.stack).split('\n').find(x=>x.includes('simulate.mjs:'))?.split('simulate.mjs:').at(-1);
  console.error('Local handoff incomplete',step,err.code??err.name,err.reason||'',err.error?.message?.replace(/0x[0-9a-f]+/ig,'HEX').slice(0,90),line?.slice(0,18)??'unknown');
  process.exitCode=1;
}finally{
  provider?.destroy();anvil.kill('SIGTERM');await stopped;
}
