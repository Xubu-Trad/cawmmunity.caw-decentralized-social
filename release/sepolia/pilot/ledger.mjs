// Economic properties of the deployed test-token trial. No external RPC.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {verifyFundedArtifacts} from '../funded-build.mjs';
import {eth,sha,chain,root} from './roots.mjs';

const {ContractFactory,JsonRpcProvider,Transaction,id,keccak256,toQuantity,ZeroHash}=eth;
const base=10n**18n;
const sum=xs=>xs.reduce((a,b)=>a+b,0n);
const [path,initial,extra]=process.argv.slice(2);
assert.ok(path&&/^[1-9][0-9]{0,8}$/.test(initial)&&extra===undefined);
const compiled=JSON.parse(readFileSync(path));
verifyFundedArtifacts(compiled);
let seed=Number(initial);
function pick(n){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  return (seed>>>0)%n;
}
const anvil=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chain),
  '--hardfork','cancun','--accounts','14','--mnemonic-random','12','--order','fifo',
  '--timestamp','1900000000'],{env:{PATH:process.env.PATH},stdio:['ignore','pipe','pipe']});
const stopped=once(anvil,'close');
anvil.stderr.resume();
let provider;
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
  const [deployer,...users]=(await provider.listAccounts()).slice(0,11);
  const counters={tx:0,failures:0,blocks:0,reads:0,orders:0,checks:0,moves:0,weighted:0,
    publications:0,likes:0,reposts:0,follows:0,unstakes:0,restakes:0,multiName:0};
  const series=[];
  async function confirmed(pending,status=1,paired=false){
    const tx=await pending;
    let rc;
    for(let i=0;i<150&&!rc;i++){
      rc=await provider.getTransactionReceipt(tx.hash);
      if(!rc)await sleep(50);
    }
    assert.ok(rc);
    assert.equal(rc.status,status);
    if(!status){assert.equal(rc.logs.length,0);counters.failures++;}
    const raw=await rpc('eth_getRawTransactionByHash',[tx.hash]);
    const signed=Transaction.from(raw);
    assert.equal(keccak256(raw),tx.hash);
    assert.equal(signed.from,tx.from);
    assert.equal(signed.chainId,BigInt(chain));
    assert.equal(signed.value,0n);
    assert.equal(signed.data,tx.data);
    assert.equal(rc.from,tx.from);
    const block=await rpc('eth_getBlockByHash',[rc.blockHash,false]);
    assert.equal(block.transactions[rc.index],tx.hash);
    assert.equal(block.transactions.length,paired?2:1);
    if(!rc.index){
      counters.blocks++;
      const bytes=await Promise.all(block.transactions.map(h=>rpc('eth_getRawTransactionByHash',[h])));
      assert.equal(root(bytes),block.transactionsRoot);
    }
    counters.tx++;
    return rc;
  }
  async function deploy(name,...args){
    const {abi,evm}=compiled[name];
    const c=await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
    await confirmed(c.deploymentTransaction());
    return c;
  }
  const token=await deploy('TestCaw');
  const reg=await deploy('CawUsernameRegistration',token.target);
  const ledger=await deploy('FundedNames',reg.target);
  const sink=await reg.SINK(),pool=ledger.target;
  const names=Array.from({length:8},(_,i)=>'rookery'+i);
  const ids=names.map(id),owners=names.map((_,i)=>i),epochs=names.map(()=>1n);
  const wallet=users.map(()=>0n),fees=names.map(()=>0n);
  const target=names.map(()=>({total:0n,stake:0n,direct:0n,rewards:0n}));
  const action=(i,op,n,t=ZeroHash,e=0n,body='')=>[op,ids[i],epochs[i],n,t,e,body];
  const contract=i=>ledger.connect(users[owners[i]]);
  const act=(i,...a)=>contract(i).execute(action(i,...a));
  async function read(){
    const rows=await Promise.all(ids.map(async v=>Promise.all([ledger.credit(v),ledger.stake(v),
      ledger.directEarned(v),ledger.stakingEarned(v),reg.authority(v)])));
    const [credit,locked,backing,count,supply,spent,reserve,balances]=await Promise.all([
      ledger.totalCredit(),ledger.totalStake(),token.balanceOf(pool),ledger.memberCount(),
      token.totalSupply(),token.balanceOf(sink),token.balanceOf(token.target),
      Promise.all(users.map(u=>token.balanceOf(u.address)))]);
    const members=await Promise.all(Array.from({length:Number(count)},(_,i)=>ledger.memberAt(i)));
    counters.reads+=rows.length*5+7+balances.length+members.length;
    assert.equal(sum(rows.map(r=>r[0])),credit);
    assert.equal(sum(rows.map(r=>r[1])),locked);
    assert.equal(credit+locked,backing);
    assert.equal(sum(balances)+spent+backing+reserve,supply);
    assert.equal(spent,sum(fees));
    assert.deepEqual(balances,wallet);
    assert.deepEqual(members.map(String).sort(),ids.filter((_,i)=>rows[i][1]>0n).map(BigInt).map(String).sort());
    return rows.map(([credit,stake,direct,rewards,[owner,epoch]],i)=>{
      assert.equal(owner,users[owners[i]].address);
      assert.equal(epoch,epochs[i]);
      return {total:credit+stake,stake,direct,rewards};
    });
  }
  async function check(reward=null){
    const rows=await read();
    if(reward){
      const {payer,amount}=reward;
      const eligible=i=>owners[i]!==owners[payer]?target[i].stake:0n;
      const weight=sum(ids.map((_,i)=>eligible(i)));
      assert.ok(weight>0n);
      assert.equal(sum(rows.map((r,i)=>r.rewards-target[i].rewards)),amount);
      for(const [i,row] of rows.entries()){
        const earned=row.rewards-target[i].rewards;
        assert.ok(earned>=0n);
        // Compare to ideal pro rata shares, not the implementation's tree.
        // At most one base unit per binary level from changing remainders.
        const gap=earned*weight-amount*eligible(i);
        if(!eligible(i))assert.equal(earned,0n);
        else assert.ok((gap<0n?-gap:gap)<=3n*weight);
        target[i].total+=earned;target[i].rewards+=earned;
      }
      counters.weighted++;
    }
    assert.deepEqual(rows,target);
    counters.checks++;
    series.push(rows.map(row=>Object.values(row).map(String)));
  }
  const grant=2000000000000n*base,price=1000000n*base;
  assert.equal(await token.totalSupply(),grant*10000n);
  for(const [i,name] of names.entries()){
    const t=token.connect(users[i]);
    await confirmed(t.claim());wallet[i]+=grant;
    assert.equal(await reg.quote(name),price);
    await confirmed(t.approve(reg.target,price));
    await confirmed(reg.connect(users[i]).register(name));
    fees[i]=price;wallet[i]-=price;
    assert.equal(await t.allowance(users[i].address,reg.target),0n);
    const n=500000n*base+BigInt(i);
    await confirmed(t.approve(pool,n));await confirmed(act(i,0,n));
    assert.equal(await t.allowance(users[i].address,pool),0n);
    wallet[i]-=n;target[i].total=n;
  }
  await check();
  async function move(i,who){
    assert.notEqual(who,owners[i]);
    const old=owners[i];
    const x=reg.connect(users[old])['safeTransferFrom(address,address,uint256)'];
    await confirmed(x(users[old].address,users[who].address,ids[i]));
    owners[i]=who;epochs[i]++;counters.moves++;
    await check();
  }
  async function stake(i,n){
    assert.ok(target[i].stake+n>=0n&&target[i].stake+n<=target[i].total);
    await confirmed(act(i,n>0n?2:3,n>0n?n:-n));target[i].stake+=n;
    counters[n>0n?'restakes':'unstakes']++;
    await check();
  }
  async function withdraw(i,n){
    await confirmed(act(i,1,n));wallet[owners[i]]+=n;target[i].total-=n;
    await check();
  }
  const pay=[5000n,2000n,4000n,30000n].map(x=>x*base);
  const directs=[0n,1600n,2000n,24000n].map(x=>x*base);
  async function payFor(op,i,j,post,witness=true){
    const amount=pay[op-4],direct=directs[op-4];
    const owned=ids.filter((_,k)=>owners[k]===owners[i]).sort();
    const tx=action(i,op,amount,op===7?ids[j]:post??ZeroHash,op===4?0n:epochs[j],op===4?'夜の証明 '+counters.tx:'');
    let rc;
    if(owned.length>1&&witness){
      rc=await confirmed(contract(i).executeWithNames(tx,owned));counters.multiName++;
    }else rc=await confirmed(contract(i).execute(tx));
    const logs=rc.logs.map(l=>ledger.interface.parseLog(l));
    const poolReward=logs.find(log=>log.name==='PoolReward').args;
    assert.equal(poolReward.amount,amount-direct);
    assert.equal(poolReward.eligibleWeight,sum(target.map((r,k)=>owners[k]===owners[i]?0n:r.stake)));
    target[i].total-=amount;
    if(direct){
      target[j].total+=direct;target[j].direct+=direct;
      const event=logs.find(log=>log.name==='Paid').args;
      assert.equal(event.recipient,BigInt(ids[j]));assert.equal(event.amount,direct);
    }
    counters[['publications','likes','reposts','follows'][op-4]]++;
    await check({payer:i,amount:amount-direct});
    if(op===4)return logs.find(log=>log.name==='Publish').args.post;
  }
  // No eligible stake cannot debit credit or advance the post sequence.
  await confirmed(contract(0).execute(action(0,4,pay[0],ZeroHash,0n,'夜'),{gasLimit:700000}),0);
  assert.equal(await ledger.sequence(),0n);
  await check();
  for(let i=0;i<8;i++)await stake(i,BigInt(1+pick(800))*base+BigInt(i+1));
  const p=await payFor(4,0);
  await payFor(5,1,0,p);await payFor(6,2,0,p);await payFor(7,3,0);
  assert.equal(target[0].direct,27600n*base);
  const inherited={...target[0]};
  await move(0,1);assert.deepEqual(target[0],inherited);
  await payFor(4,1);await payFor(4,0,0,null,false);
  await move(0,8);
  // Submit the same two intents in both FIFO orders. Two distinct senders,
  // one block each, so outcome depends on the actual on-chain order.
  for(const first of [true,false]){
    const i=4,prior=owners[i],next=first?9:4,who=5;
    const published=await payFor(4,i);
    const sale=reg.connect(users[prior])['safeTransferFrom(address,address,uint256)'];
    const transfer=()=>sale(users[prior].address,users[next].address,ids[i],{gasLimit:500000});
    const like=()=>contract(who).execute(action(who,5,pay[1],published,epochs[i]),{gasLimit:1500000});
    await rpc('evm_setAutomine',[false]);
    let a,b;
    try{
      a=await (first?transfer():like());b=await (first?like():transfer());
      await rpc('evm_mine');
    }finally{await rpc('evm_setAutomine',[true]);}
    const left=await confirmed(a,1,true),right=await confirmed(b,first?0:1,true);
    assert.equal(left.blockHash,right.blockHash);
    assert.equal(left.index,0);assert.equal(right.index,1);
    owners[i]=next;epochs[i]++;counters.orders++;counters.moves++;
    assert.equal(await ledger.liked(ids[who],published),!first);
    if(first)await check();
    else{
      target[who].total-=pay[1];target[i].direct+=directs[1];target[i].total+=directs[1];counters.likes++;
      await check({payer:who,amount:pay[1]-directs[1]});
    }
  }
  const pairs=new Set();
  for(let round=0;round<56;round++){
    const i=pick(8),j=(i+1+pick(7))%8,kind=pick(8),row=target[i];
    if(kind===0&&row.stake>0n&&target.filter(r=>r.stake>0n).length>3){
      await stake(i,-row.stake);
    }else if(kind===1){
      await stake(i,BigInt(1+pick(600))*base+BigInt(pick(999)));
    }else if(kind===2){
      await withdraw(i,BigInt(pick(700)+1)*base+BigInt(pick(999)));
    }else if(kind===3){
      const free=users.map((_,k)=>k).filter(k=>!owners.includes(k));
      await move(i,free[pick(free.length)]);
    }else if(kind===4&&!pairs.has(i+','+j)&&!(i===3&&j===0)){
      pairs.add(i+','+j);await payFor(7,i,j);
    }else{
      const post=await payFor(4,i);
      await payFor(5+pick(2),j,i,post);
    }
  }
  const lifetime=sum(target.map(r=>r.direct+r.rewards));
  const debits=base*BigInt(counters.publications*5000+counters.likes*2000+counters.reposts*4000+counters.follows*30000);
  assert.equal(lifetime,debits);
  for(const [i,row] of target.entries()){
    if(row.stake)await stake(i,-row.stake);
    if(row.total)await withdraw(i,row.total);
  }
  assert.equal(sum(target.map(r=>r.direct+r.rewards)),lifetime);
  assert.equal(await token.balanceOf(pool),0n);
  assert.equal(await ledger.memberCount(),0n);
  assert.equal(await ledger.sequence(),BigInt(counters.publications));
  console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',scope:'SYNTHETIC_LOCAL_FIFO',seed:Number(initial),
    users:users.length,names:ids.length,counters,trialFees:String(lifetime/base),
    registrationUnits:String(sum(fees)/base),finalBacking:'0',finalStake:'0',finalCredit:'0',
    accountingSha256:sha(JSON.stringify(series)),independentOperators:false},null,2));
}catch(err){
  // Keep RPC payloads and ephemeral signatures out of output.
  const line=String(err.stack).split('\n').find(x=>x.includes('ledger.mjs:'))?.split('ledger.mjs:').at(-1);
  console.error('Local accounting check incomplete',err.code??err.name,line?.slice(0,18)??'unknown');
  process.exitCode=1;
}finally{
  provider?.destroy();anvil.kill('SIGTERM');await stopped;
}
