import assert from 'node:assert/strict';
import {verifyLocalChange} from '../replay/local-change.mjs';
import {createRequire} from 'node:module';
import {inspectFundsAt} from '../../../integration/local-console/registration/verified-funds.mjs';
const {id,parseEther,ZeroHash}=createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const units=n=>parseEther(String(n));

export async function exerciseState({provider,rpc,replica,token,registry,ledger,mine,anchors}) {
  const [,seller,peer,buyer]=await provider.listAccounts();
  const main=id('nightjar');
  const action=(person,op,account,amount,target=ZeroHash,epoch=0,body='')=>
    ledger.connect(person).execute([op,account,1,units(amount),target,epoch,body]);
  const checks=[], browser=[];
  const linked=[];
  async function link(tx,op,name='nightjar',role) {
    const rc=await mine(await tx);
    const change=await verifyLocalChange([rpc,replica],anchors,rc,name,op,role);
    linked.push(JSON.parse(JSON.stringify(change,(_,v)=>typeof v==='bigint'?String(v):v)));
    return rc;
  }
  async function verify(label,owner,epoch,credit,stake,direct,rewards) {
    const b=await rpc('eth_getBlockByNumber',['latest',false]);
    const tip={executionHash:b.hash,stateRoot:b.stateRoot,executionBlock:Number(b.number),localAnvil:true};
    const wanted={owner:owner.address,epoch:BigInt(epoch),credit:units(credit),stake:units(stake),
      direct:units(direct),rewards:units(rewards)};
    for(const view of [rpc,replica]) {
      const calls=[];
      const result=await inspectFundsAt(tip,anchors,'nightjar',async(method,args)=>{
        const value=await view(method,args);
        calls.push({method,args,value});
        return value;
      });
      if(process.env.CAW_BROWSER_FIXTURE==='1') browser.push({label,tip,calls,owner:owner.address});
      assert.deepEqual(result,wanted);
    }
    checks.push({label,block:tip.executionBlock,epoch,credit,stake,direct,rewards});
    return tip;
  }
  for(const [person,name] of [[seller,'nightjar'],[peer,'daybreak']]) {
    const t=token.connect(person);
    await mine(await t.claim());
    await mine(await t.approve(registry.target,units(1000000)));
    await link(registry.connect(person).register(name),'register',name);
    await mine(await t.approve(ledger.target,units(80000)));
    await link(action(person,0,id(name),80000),'deposit',name);
    await link(action(person,2,id(name),100),'stake',name);
  }
  await verify('funded',seller,1,79900,100,0,0);
  const follow=await link(action(peer,7,id('daybreak'),30000,main,1),'follow','nightjar','recipient');
  await verifyLocalChange([rpc,replica],anchors,follow,'daybreak','follow','payer');
  const old=await verify('follow',seller,1,109900,100,24000,6000);
  await link(registry.connect(seller).transferFrom(seller.address,buyer.address,main),'transfer');
  await verify('inherited',buyer,2,109900,100,24000,6000);
  const post=await link(action(peer,4,id('daybreak'),5000,ZeroHash,0,'First light'),'publish','nightjar','staker');
  await verifyLocalChange([rpc,replica],anchors,post,'daybreak','publish','payer');
  const tip=await verify('earned',buyer,2,114900,100,24000,11000);
  const bad=async(method,params)=>{
    const response=await rpc(method,params);
    if(method==='eth_getProof') response.storageProof[0].value='0x0';
    return response;
  };
  await assert.rejects(inspectFundsAt(tip,anchors,'nightjar',bad),/CLAIM/);
  await assert.rejects(inspectFundsAt({...tip,stateRoot:old.stateRoot},anchors,'nightjar',rpc));
  await assert.rejects(inspectFundsAt(tip,anchors,'nightjar',async(m,p)=>{
    const result=await rpc(m,p);
    return m==='eth_call' && p[0].to.toLowerCase()===ledger.target.toLowerCase()?ZeroHash:result;
  }),/Account proof mismatch/);
  await assert.rejects(inspectFundsAt(tip,anchors,'unregistered',rpc),/unregistered/);
  await link(ledger.connect(buyer).execute([3,main,2,units(100),ZeroHash,0,'']),'unstake');
  await verify('settled',buyer,2,115000,0,24000,11000);
  // Exercise a deeper tree with uneven weights. The paying name is excluded.
  const fourth=(await provider.listAccounts())[4];
  await mine(await ledger.connect(buyer).execute([2,main,2,units(100),ZeroHash,0,'']));
  const extra=token.connect(fourth);
  await mine(await extra.claim());
  await mine(await extra.approve(registry.target,units(1000000)));
  await mine(await registry.connect(fourth).register('songbird'));
  await mine(await extra.approve(ledger.target,units(20000)));
  await mine(await action(fourth,0,id('songbird'),20000));
  await mine(await action(fourth,2,id('songbird'),37));
  for(let i=0;i<2;i++) {
    await mine(await action(peer,4,id('daybreak'),5000,ZeroHash,0,'Another bell '+i));
    const b=await rpc('eth_getBlockByNumber',['latest',false]);
    const selected={executionHash:b.hash,stateRoot:b.stateRoot,executionBlock:Number(b.number),localAnvil:true};
    for(const view of [rpc,replica]) {
      const a=await inspectFundsAt(selected,anchors,'nightjar',view);
      const c=await inspectFundsAt(selected,anchors,'songbird',view);
      assert.equal(a.rewards+c.rewards,units(11000+5000*(i+1)));
      assert.ok(c.rewards>0n && a.rewards-units(11000)>c.rewards);
    }
  }
  const publication=post.logs.find(l=>l.topics[0]===id('Publish(bytes32,uint256,address,uint256,string)')).topics[1];
  for(const [kind,amount,op] of [[5,2000,'like'],[6,4000,'reCAW']]) {
    const rc=await link(action(fourth,kind,id('songbird'),amount,publication,1),op,'daybreak','recipient');
    await verifyLocalChange([rpc,replica],anchors,rc,'songbird',op,'payer');
  }
  await link(ledger.connect(buyer).execute([1,main,2,units(1),ZeroHash,0,'']),'withdraw');
  return {checks,linked,linkedRejections:11,...(browser.length?{browser}:{}),views:2,rejections:4,unevenRounds:2};
}
