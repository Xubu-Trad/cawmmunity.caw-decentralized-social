// Priority 1 independent recovery on hold / not yet independently witnessed.
// Fixed, disposable Linux test only. No URL, key, signer, wallet or name input.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {createInterface} from 'node:readline';
import {AbiCoder,Contract,Interface,JsonRpcProvider,ZeroHash,getAddress,id,keccak256,parseEther,toBeHex} from 'ethers';
import solc from 'solc';
import {compilePortalLedger} from './compile.mjs';
import {waitLocalReceipt} from './local-receipt.mjs';
import {timeline} from '../../../../release/sepolia/replay/block-range/logbook/return-lab/account-timeline.mjs';
import {sample,unpack,pins,hold} from '../../../../release/sepolia/replay/block-range/logbook/return-lab/one-name.mjs';

const isolated=()=>assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal));
isolated();
assert.equal(process.argv.length,2);
assert.match(solc.version(),/^0\.8\.30\+/);
const units=n=>parseEther(String(n)),word=n=>toBeHex(n,32);
const addr=n=>getAddress(toBeHex(n,20));
const [writer,second,third,other,asset]=[0xf001,0xf002,0xf003,0xf004,0xf005].map(addr);
const [a,b]=['mist','fern'].map(id);
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const capture=JSON.parse(read('../../../../reference/fixtures/caw-token-publicnode.json'));
const code=capture.calls.find(c=>c.request.method==='eth_getCode').response.result;
assert.equal(keccak256(code),'0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256');
const sources={'UsernameTerms.sol':{content:read('../../UsernameTerms.sol')}};
for(const name of ['CawUsernameRegistration','UsernameRegistration','StakedNamePosts']){
  sources['registration/'+name+'.sol']={content:read('../'+name+'.sol')};
}
const filename='registration/CawUsernameRegistration.sol';
const compiled=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{
  viaIR:true,optimizer:{enabled:true,runs:200},evmVersion:'shanghai',
  outputSelection:{[filename]:{CawUsernameRegistration:['abi','evm.bytecode.object']}}}}),
  {import:path=>({contents:read('../node_modules/'+path)})}));
assert.deepEqual((compiled.errors||[]).filter(x=>x.severity==='error'),[]);
const registry=compiled.contracts[filename].CawUsernameRegistration,ledger=compilePortalLedger(sources);
const story=timeline(unpack(sample()),pins,()=>'mist');
assert.deepEqual(story.points.map(p=>p.height),[11,12,15,16,17]);
assert.deepEqual(story.handoffs.map(t=>t.measured),[true,true]);
const key=(address,slot)=>keccak256(AbiCoder.defaultAbiCoder().encode(['uint256','uint256'],[address,slot]));
const child=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id','1337','--hardfork','shanghai',
  '--accounts','0','--auto-impersonate'],{env:{PATH:process.env.PATH},stdio:['ignore','pipe','ignore']});
const stopped=once(child,'close'),timeout=setTimeout(()=>child.kill(),120000);
let provider;
try{
  for await(const line of createInterface({input:child.stdout})){
    const listen=/^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if(!listen)continue;
    provider=new JsonRpcProvider('http://'+listen[1],undefined,{cacheTimeout:-1,batchMaxCount:1});
    break;
  }
  child.stdout.resume();
  assert.ok(provider,'new loopback Anvil required');
  const rpc=(method,params=[])=>provider.send(method,params);
  assert.equal(await rpc('eth_chainId'),'0x539');
  assert.equal(await rpc('eth_blockNumber'),'0x0');
  assert.deepEqual(await rpc('eth_accounts'),[]);
  // All actors are invented addresses. The isolated node accepts unsigned requests.
  for(const actor of [writer,second,third,other])await rpc('anvil_setBalance',[actor,word(units(5))]);
  const starting=units(6000050000),gift=units(12000);
  await rpc('anvil_setCode',[asset,code]);
  for(const [owner,value] of [[writer,starting],[other,starting],[second,gift]])
    await rpc('anvil_setStorageAt',[asset,key(owner,0),word(value)]);
  await rpc('anvil_setStorageAt',[asset,word(2),word(2n*starting+gift)]);
  const token=new Contract(asset,['function balanceOf(address) view returns(uint256)','function approve(address,uint256) returns(bool)'],provider);
  async function mine(from,to,data){
    const tx=await rpc('eth_sendTransaction',[{from,...(to?{to}:{}),data,gas:'0x989680'}]);
    const r=await waitLocalReceipt(rpc,tx);
    assert.equal(r.transactionHash,tx);
    assert.equal(r.status,'0x1');
    assert.equal(getAddress(r.from),from);
    return r;
  }
  async function deploy(artifact,arg){
    const abi=new Interface(artifact.abi);
    const receipt=await mine(writer,null,'0x'+artifact.evm.bytecode.object+abi.encodeDeploy([arg]).slice(2));
    return new Contract(getAddress(receipt.contractAddress),abi,provider);
  }
  const names=await deploy(registry,asset),pool=await deploy(ledger,names.target);
  const call=(c,sender,method,...args)=>mine(sender,c.target,c.interface.encodeFunctionData(method,args));
  const execute=(actor,op,name,epoch,amount,target=ZeroHash,period=0,body='')=>
    call(pool,actor,'execute',[op,name,epoch,units(amount),target,period,body]);
  const balances=()=>Promise.all([writer,second,third,other].map(x=>token.balanceOf(x)));
  const sink=await names.SINK();
  for(const [sender,text,stake] of [[writer,'mist',100],[other,'fern',200]]){
    const price=await names.quote(text),old=await token.balanceOf(sink);
    assert.equal(price,units(6000000000));
    await call(token,sender,'approve',names.target,price);
    await call(names,sender,'register',text);
    assert.equal(await token.balanceOf(sink),old+price);
    assert.deepEqual([...(await names.authority(id(text)))],[sender,1n]);
    await call(token,sender,'approve',pool.target,units(50000));
    await execute(sender,0,id(text),1,50000);
    await execute(sender,2,id(text),1,stake);
  }
  const rows=[];
  const labels=[null,writer,second,third];
  const logs=r=>r.logs.filter(l=>getAddress(l.address)===pool.target).map(l=>pool.interface.parseLog(l));
  async function check(h){
    const p=story.points.find(point=>point.height===h),period=Number(p.epoch);
    const [owner,epoch]=await names.authority(a);
    assert.deepEqual([owner,epoch],[labels[period],BigInt(p.epoch)]);
    const amounts=await Promise.all(['credit','stake','directEarned','stakingEarned'].map(k=>pool[k](a)));
    // This candidate's realized rewards mapping is at slot 4.
    const realized=BigInt(await rpc('eth_getStorageAt',[pool.target,key(a,4),'latest']));
    amounts.push(amounts[3]-realized);
    assert.deepEqual(amounts,[p.credit,p.stake,p.direct,p.rewards,p.pending].map(BigInt));
    const otherCredit=await pool.credit(b);
    assert.equal(otherCredit+amounts[0],await pool.totalCredit());
    assert.equal(await pool.totalStake(),units(300));
    assert.equal(await token.balanceOf(pool.target),amounts[0]+otherCredit+units(300));
    rows.push([h,period,...amounts.map(v=>{assert.equal(v%units(1),0n);return String(v/units(1))})]);
  }
  let index=0;
  async function social(kind,actor,op,name,epoch,amount,target,period,body){
    const expected=story.actions[index++];
    assert.equal(kind,expected.kind);
    assert.equal(expected.actor,name);
    assert.equal(expected.actorEpoch,String(epoch));
    assert.equal(expected.charge,String(units(amount)));
    const old=await pool.credit(name);
    const log=logs(await execute(actor,op,name,epoch,amount,target,period,body));
    assert.equal(old-await pool.credit(name),BigInt(expected.charge));
    const pick=k=>log.filter(l=>l.name===k).map(l=>l.args);
    const [applied]=pick('Applied'),[poolFee]=pick('PoolReward'),paid=pick('Paid');
    assert.equal(log.length,3);
    assert.deepEqual([...applied],[BigInt(name),BigInt(epoch),BigInt(op),units(amount),target,BigInt(period??0)]);
    assert.equal(poolFee.amount,BigInt(expected.pool));
    assert.equal(poolFee.eligibleWeight,units(name===a?200:100));
    assert.equal(poolFee.amount+BigInt(expected.direct),units(amount));
    if(kind==='publish'){
      assert.equal(paid.length,0);
      const [item]=pick('Publish');
      assert.deepEqual([item.account,item.writer,item.epoch,item.body],[BigInt(name),actor,BigInt(epoch),body]);
      return item.post;
    }
    assert.equal(expected.recipient,a);
    assert.equal(expected.recipientEpoch,String(period));
    assert.deepEqual([...(await names.authority(a))],[labels[period],BigInt(period)]);
    assert.equal(paid.length,1);
    assert.deepEqual([...paid[0]],[BigInt(a),BigInt(expected.direct),false]);
  }
  const stale=async(from,action,reason)=>{
    await assert.rejects(pool.execute.staticCall(action,{from}),e=>e.code==='CALL_EXCEPTION'&&e.reason===reason);
  };
  async function transfer(from,to,epoch){
    const personal=await balances();
    await call(names,from,'transferFrom',from,to,a);
    assert.deepEqual(await balances(),personal);
    await stale(from,[1,a,epoch,units(1),ZeroHash,0,''],'OWNER_EPOCH');
    await stale(to,[1,a,epoch,units(1),ZeroHash,0,''],'OWNER_EPOCH');
  }
  const original=await social('publish',writer,4,a,1,5000,ZeroHash,0,story.posts[0].body);
  await execute(other,4,b,1,5000,ZeroHash,0,'A second fictional voice.');
  await social('like',other,5,b,1,2000,original,1);
  await check(11);
  await transfer(writer,second,1);
  await check(12);
  await call(token,second,'approve',pool.target,units(2500));
  await execute(second,0,a,2,2500);
  await social('publish',second,4,a,2,5000,ZeroHash,0,story.posts[1].body);
  await execute(second,1,a,2,7500);
  await stale(other,[6,b,1,units(4000),original,1,''],'TARGET_OWNER_EPOCH');
  await stale(other,[6,b,1,units(3999),original,2,''],'RECAW');
  await social('recaw',other,6,b,1,4000,original,2);
  await check(15);
  await transfer(second,third,2);
  await check(16);
  await stale(other,[7,b,1,units(30000),a,2,''],'TARGET_OWNER_EPOCH');
  await social('follow',other,7,b,1,30000,a,3);
  await check(17);
  assert.equal(index,story.actions.length);
  assert.deepEqual([...(await pool.authors(original))],[BigInt(a),writer,1n]);
  assert.equal(await pool.sequence(),3n);
  assert.deepEqual(await balances(),[0n,units(17000),0n,0n]);
  // Separate, post-comparison trial. One more base unit than credit is
  // unavailable despite the stake and the lifetime earnings counters.
  await assert.rejects(pool.execute.staticCall([1,a,3,units(75900)+1n,ZeroHash,0,''],{from:third}),
    error=>error.code==='CALL_EXCEPTION'&&error.data==='0x4e487b71'+word(0x11).slice(2));
  await execute(third,1,a,3,75900);
  assert.deepEqual([await pool.credit(a),await pool.stake(a)],[0n,units(100)]);
  await execute(third,3,a,3,100);
  await execute(third,1,a,3,100);
  assert.deepEqual(await balances(),[0n,units(17000),units(76000),0n]);
  assert.deepEqual([await pool.credit(a),await pool.stake(a),await pool.directEarned(a),
    await pool.stakingEarned(a)],[0n,0n,units(27600),units(13400)]);
  assert.equal(await token.balanceOf(pool.target),await pool.credit(b)+units(200));
  isolated();
  const out=Buffer.from(hold+'\n'+JSON.stringify({scope:'FICTIONAL_ANVIL_ECONOMICS_ONLY',fixtureRows:rows,actions:index,
    transfers:2,staleChecks:6,wrongFeeRefused:true,authorPreserved:true,personalFundsSeparate:true,
    aboveCreditRefused:true,withdrawnAfterUnstaking:'76000',
    signaturesChecked:false,transactionIdentityCompared:false,independentCustody:false,releaseEnabled:false})+'\n');
  assert.equal(writeSync(1,out),out.length);
}finally{
  clearTimeout(timeout);
  provider?.destroy();
  if(child.exitCode===null&&child.signalCode===null)child.kill();
  await stopped;
}
