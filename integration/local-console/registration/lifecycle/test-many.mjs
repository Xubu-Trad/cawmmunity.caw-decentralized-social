// node lifecycle/test-many.mjs from the registration directory, Node 24 and Anvil.
// No external endpoint, key or pre-existing home. Each name is bought and funded
// by a fresh signing wallet. The only special fixture option is a larger supply.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {Contract,JsonRpcProvider,Wallet,ZeroHash,formatEther,id,parseEther} from 'ethers';
import {fundedAbi,fundedAddress} from './runtime.mjs';
import {prepareAction,verifyFundedPayment} from '../funded-actions.mjs';

const units=n=>parseEther(String(n));
const home=mkdtempDisposableSync(join(tmpdir(),'caw-many-'));
const child=spawn(process.execPath,['test-caw-runtime.mjs','--portal','--funded','--ephemeral-port','--many-stakers'],{
  cwd:new URL('../',import.meta.url),stdio:['ignore','pipe','inherit'],
  env:{PATH:process.env.PATH,HOME:home.path,CAW_DM_HOME:home.path}
});
const stopped=once(child,'close');
let provider;
try{
  let origin;
  for await(const line of createInterface({input:child.stdout})){
    if(line.startsWith('{"funded":'))console.log(line);
    const match=/^Registration portal: (http:\/\/127\.0\.0\.1:\d+)$/.exec(line);
    if(match){origin=match[1];break;}
  }
  child.stdout.resume();
  assert.ok(origin,'Fresh portal failed to start');
  const get=async path=>{
    const r=await fetch(origin+path,{redirect:'error'});
    if(!r.ok)throw Error(path+' failed: '+await r.text());
    return r.json();
  };
  const config=await get('/config');
  assert.match(config.endpoint,/^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(config.actions.funded,fundedAddress);
  provider=new JsonRpcProvider(config.endpoint,undefined,{cacheTimeout:-1,batchStallTime:1});
  assert.equal((await provider.getNetwork()).chainId,1337n);
  assert.equal((await provider.getBlock(0)).hash,config.genesis);
  const ledger=new Contract(fundedAddress,fundedAbi,provider);
  const token=new Contract(config.token,[
    'function approve(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)',
    'function totalSupply() view returns(uint256)'
  ],provider);
  const registry=new Contract(config.registry,[
    'function register(string)','function transferFrom(address,address,uint256)',
    'function authority(uint256) view returns(address,uint256)'
  ],provider);
  assert.equal(await token.totalSupply(),units(70000000));
  async function fund(){
    const signer=Wallet.createRandom().connect(provider);
    const r=await fetch(origin+'/fund/'+signer.address,{method:'POST',redirect:'error',
      headers:{origin,'x-local-fixture':'1'}});
    assert.ok(r.ok,await r.text());
    assert.equal(await token.balanceOf(signer.address),units(1100000));
    return signer;
  }
  async function mine(pending,status=1){
    const tx=await pending;
    for(let i=0;i<100;i++){
      const rc=await provider.getTransactionReceipt(tx.hash);
      if(rc){
        assert.equal(rc.hash,tx.hash);
        assert.equal(rc.status,status);
        return rc;
      }
      await sleep(100);
    }
    throw Error('Missing local receipt '+tx.hash);
  }
  const action=(person,op,n,target=ZeroHash,targetEpoch=0,body='')=>
    [op,person.key,person.epoch,units(n),target,targetEpoch,body];
  const execute=(person,...args)=>mine(ledger.connect(person.signer).execute(action(person,...args)));
  const stake=person=>execute(person,2,person.weight);
  async function enroll(i,weight){
    const name='rook'+String(i).padStart(4,'0'),key=id(name),signer=await fund();
    const person={name,key,signer,epoch:1,weight};
    await mine(token.connect(signer).approve(config.registry,units(1000000)));
    await mine(registry.connect(signer).register(name));
    await mine(token.connect(signer).approve(fundedAddress,units(100000)));
    await execute(person,0,100000);
    assert.equal(await token.balanceOf(signer.address),0n);
    return person;
  }
  async function move(person,recipient){
    const rc=await mine(registry.connect(person.signer).transferFrom(person.signer.address,recipient.address,person.key));
    person.signer=recipient;
    person.epoch++;
    const [owner,epoch]=await registry.authority(person.key);
    assert.equal(owner,recipient.address);
    assert.equal(epoch,BigInt(person.epoch));
    return rc;
  }
  const fields=['credit','stake','directEarned','stakingEarned'];
  const read=(person,blockTag='latest')=>Promise.all(fields.map(f=>ledger[f](person.key,{blockTag})));
  async function check(person,values,blockTag){
    assert.deepEqual(await read(person,blockTag),values.map(units),person.name);
  }

  // A single fixture name holds 100. Post with one eligible recipient, then
  // repeat the same request after the cohort joins, excluding both payer names.
  const payer=await enroll(0,100),side=await enroll(1,100),author=await enroll(2,100);
  const original=await execute(author,4,5000,ZeroHash,0,'Three crows above the Journal.');
  const post=original.logs.map(l=>ledger.interface.parseLog(l)).find(e=>e.name==='Publish').args.post;
  await stake(payer);
  await stake(side);
  await move(side,payer.signer);
  const owned=[payer.key,side.key].sort(); // fixed-width hexadecimal, ascending
  const pay=ledger.connect(payer.signer).executeWithNames;
  const publish=action(payer,4,5000,ZeroHash,0,'The wings return.');
  async function reviewPay(kind,input,expected){
    const sender=payer.signer.address;
    const {tx,payment}=await prepareAction(config,provider,sender,kind,payer.name,input);
    assert.equal(tx.to,fundedAddress);
    assert.equal(tx.data,ledger.interface.encodeFunctionData('executeWithNames',[expected,owned]));
    const rc=await mine(payer.signer.sendTransaction(tx));
    assert.match(verifyFundedPayment(rc.logs,config,{sender,...tx,payment,approval:false}),/verified/);
    return rc;
  }
  assert.equal(await ledger.memberCount(),3n);
  const small=await reviewPay('post',publish[6],publish);
  const others=[];
  for(let i=3;i<=40;i++){
    const person=await enroll(i,i%2===1?50:150);
    await stake(person);
    others.push(person);
    if(i===32)console.log('Passed the old ceiling with',String(await ledger.memberCount()),'staked names');
  }
  await stake(author); // 42nd staked name, acquired and later withdrawn by a new owner
  assert.equal(await ledger.memberCount(),42n);
  assert.equal(await ledger.totalStake(),units(4200));
  assert.equal(await ledger.memberAt(41),BigInt(author.key));
  const seed={name:'reader01',key:id('reader01'),weight:100};
  const eligible=[seed,...others,author];
  const wrong=[payer.key,author.key].sort();
  for(const [ids,reason] of [
    [[payer.key],'OWNED_COUNT'],[[payer.key,payer.key],'OWNED_ORDER'],
    [wrong,'OWNED_NAME'],[owned.toReversed(),'OWNED_ORDER']
  ])await assert.rejects(pay.staticCall(publish,ids),e=>e.code==='CALL_EXCEPTION' && e.reason===reason);
  const large=await reviewPay('post',publish[6],publish);
  await reviewPay('follow',author.name,action(payer,7,30000,author.key,1));
  await reviewPay('like',original.hash,action(payer,5,2000,post,1));

  // 40 recipients own 4000 weight. Every recipient's exact split is
  // independently calculable without access to the contract's internal tree.
  async function cohort(pool,direct,spent){
    for(const person of eligible){
      const rewards=pool*person.weight/4000+(person===seed?15000:0);
      const earnings=person===author?direct:0;
      const base=person===seed?0:100000-person.weight-(person===author?5000:0);
      await check(person,[base+rewards+earnings,person.weight,earnings,rewards]);
    }
    await check(payer,[99900-spent,100,0,0]);
    await check(side,[99900,100,0,0]);
  }
  await cohort(11400,25600,42000);

  const seller=author.signer,buyer=await fund();
  const sale=await move(author,buyer);
  for(const block of [sale.blockNumber-1,sale.blockNumber])
    await check(author,[120785,100,25600,285],block);
  for(const epoch of [1,2]){
    const unauthorized=action({...author,epoch},1,1);
    const former=ledger.connect(seller).execute;
    await assert.rejects(former.staticCall(unauthorized),e=>e.code==='CALL_EXCEPTION' && e.reason==='OWNER_EPOCH');
    await mine(former(unauthorized,{gasLimit:500000}),0);
  }
  await assert.rejects(pay.staticCall(action(payer,6,4000,post,1),owned),
    e=>e.code==='CALL_EXCEPTION' && e.reason==='TARGET_OWNER_EPOCH');
  await reviewPay('recaw',original.hash,action(payer,6,4000,post,2));
  await cohort(13400,27600,46000);
  assert.equal((await ledger.authors(post)).writer,seller.address);
  assert.equal(await token.balanceOf(seller.address),0n);
  const snapshot=await get('/social');
  assert.equal(snapshot.funded.members.length,42);
  const profile=snapshot.profiles.find(p=>p.name===author.name);
  assert.equal(profile.owner,buyer.address);
  assert.deepEqual(fields.map(f=>parseEther(profile[f])),[122835,100,27600,335].map(units));
  const recaw=snapshot.items.find(i=>i.post.kind==='recaw').post;
  assert.equal(recaw.author,seller.address);
  assert.equal(recaw.originalHash,original.hash);
  assert.equal(recaw.credits.length,40);

  await execute(author,3,100);
  await execute(author,1,122935);
  await check(author,[0,0,27600,335]);
  assert.equal(await token.balanceOf(buyer.address),units(1222935));
  assert.equal(await ledger.memberCount(),41n);
  // A fractional split after removal must conserve the full fee down to the
  // last raw unit. Check actual balances and the ordinary social replay again.
  const recipients=[seed,...others];
  const rewards=()=>Promise.all(recipients.map(p=>ledger.stakingEarned(p.key)));
  const before=await rewards();
  await mine(pay(publish,owned));
  const after=await rewards();
  const delta=after.map((v,i)=>v-before[i]);
  assert.equal(delta.reduce((s,n)=>s+n,0n),units(5000));
  // With no residual dust before this split, each of six integer divisions
  // on a leaf's path can introduce less than one raw unit of rounding.
  for(const [i,person] of recipients.entries()){
    const ideal=units(5000)*BigInt(person.weight)/3900n;
    assert.ok(delta[i]>=ideal-6n && delta[i]<=ideal+6n,'fractional split '+person.name);
  }
  await check(author,[0,0,27600,335]);
  await check(payer,[48900,100,0,0]);
  await check(side,[99900,100,0,0]);

  // Removing an interior leaf moves the last active stake into its slot.
  // Pending rewards stay attached to each username even across reuse.
  const first=others[0],last=others.at(-1);
  const [cash,,direct,earned]=await read(first);
  const previous=await read(last);
  await execute(first,3,first.weight);
  assert.equal(await ledger.memberAt(3),BigInt(last.key));
  assert.deepEqual(await read(last),previous);
  await mine(pay(publish,owned));
  assert.deepEqual(await read(first),[cash+units(first.weight),0n,direct,earned]);
  assert.ok(await ledger.stakingEarned(last.key)>previous[3]);
  await stake(first);
  assert.deepEqual(await read(first),[cash,units(first.weight),direct,earned]);
  await check(payer,[43900,100,0,0]);
  await check(side,[99900,100,0,0]);
  const final=await get('/social');
  assert.equal(final.funded.members.length,41);
  assert.equal(final.profiles.length,43);
  const sum=field=>final.profiles.reduce((v,p)=>v+parseEther(p[field]),0n);
  const backing=await token.balanceOf(fundedAddress);
  assert.equal(backing,units(4105100-122935));
  assert.equal(await ledger.totalCredit(),sum('credit'));
  assert.equal(await ledger.totalStake(),sum('stake'));
  assert.equal(sum('stake'),units(4100));
  assert.equal(sum('credit')+sum('stake'),backing);
  console.log('PASS 42 staked names, 40 eligible, 2 excluded, 2 former-owner withdrawal reverts');
  console.log('Transfer',sale.hash,'credit 120785, stake 100, lifetime direct 25600, staking 285');
  console.log('Earlier post earned another 2050 for the name. Buyer withdrew 122935.');
  console.log('Publishing gas for 3 and 42 staked names',String(small.gasUsed),String(large.gasUsed));
  console.log('Replayed /social at',final.height,final.head,'backed CAW',formatEther(backing));

  if(process.argv.includes('--turnover')){
    // Exercise both exclusion directions. The rotating name has unmaterialized
    // rewards at transfer, and a separate leaf changes by one raw unit each round.
    const rotating=others[16],originalSigner=rotating.signer,tiny=others[7];
    const three=[...owned,rotating.key].sort();
    const stale=action(rotating,1,1);
    const index=recipients.indexOf(rotating);
    const initial=await read(rotating);
    let gained=0n;
    for(let round=0;round<8;round++){
      const exclude=round%2===0;
      const previousOwner=rotating.signer,previous=await read(rotating);
      const change=await move(rotating,exclude?payer.signer:originalSigner);
      assert.deepEqual(await read(rotating,change.blockNumber),previous);
      const denied=e=>e.code==='CALL_EXCEPTION' && e.reason==='OWNER_EPOCH';
      await assert.rejects(ledger.connect(previousOwner).execute.staticCall(action(rotating,1,1)),denied);
      await assert.rejects(ledger.connect(originalSigner).execute.staticCall(stale),denied);
      await assert.rejects(pay.staticCall(publish,exclude?owned:three),
        e=>e.code==='CALL_EXCEPTION' && e.reason==='OWNED_COUNT');
      const one=[exclude?2:3,tiny.key,tiny.epoch,1n,ZeroHash,0,''];
      await mine(ledger.connect(tiny.signer).execute(one));
      const stakes=await Promise.all(recipients.map(p=>ledger.stake(p.key)));
      const weight=stakes.reduce((s,n,i)=>s+(exclude && i===index?0n:n),0n);
      assert.equal(weight,units(3900)-(exclude?units(rotating.weight)-1n:0n));
      const prior=await rewards();
      await mine(pay(publish,exclude?three:owned));
      const current=await rewards(),increments=current.map((v,i)=>v-prior[i]);
      assert.equal(increments.reduce((s,n)=>s+n,0n),units(5000));
      for(const [i,delta] of increments.entries()){
        if(exclude && i===index){assert.equal(delta,0n);continue;}
        const ideal=units(5000)*stakes[i]/weight;
        assert.ok(delta>=ideal-6n && delta<=ideal+6n,'rounding exceeds tree depth');
      }
      gained+=increments[index];
      assert.deepEqual(await read(rotating),[initial[0]+gained,initial[1],initial[2],initial[3]+gained]);
    }
    assert.equal(rotating.epoch,9);
    assert.ok(gained>0n);
    await check(payer,[3900,100,0,0]);
    await check(side,[99900,100,0,0]);
    const replay=await get('/social');
    const profile=replay.profiles.find(p=>p.name===rotating.name);
    assert.equal(profile.owner,originalSigner.address);
    assert.equal(profile.epoch,'9');
    assert.equal(parseEther(profile.stakingEarned),initial[3]+gained);
    assert.equal(parseEther(replay.funded.totalStake),units(4100));
    assert.equal(parseEther(replay.funded.totalCredit)+units(4100),backing);
    assert.equal(await token.balanceOf(fundedAddress),backing);
    console.log('PASS 8 transfers, repeated exclusions, raw-unit stake changes, epoch',profile.epoch,
      'additional CAW',formatEther(gained),'at block',replay.height);
  }
}finally{
  provider?.destroy();
  if(child.exitCode===null && child.signalCode===null)child.kill();
  await stopped;
  home.remove();
}
