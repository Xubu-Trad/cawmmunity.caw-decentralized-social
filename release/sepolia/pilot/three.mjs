// Repeat the *isolated* numbers in review/acceptance.md. Local direct actors
// only. The first node is closed before starting the empty read-only replica.
// No saved state or index, and no RPC parameters are accepted from an operator.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {setTimeout as wait} from 'node:timers/promises';
import {verifyFundedArtifacts} from '../funded-build.mjs';
import {compareBlocks} from '../replay/execute.mjs';
import {cwd,offline} from '../replay/onboard/source.mjs';
import {eth,sha,chain,need} from './roots.mjs';
import {readLocalBlock,recoverLocal,json} from './history-reader.mjs';

const {ContractFactory,JsonRpcProvider,Transaction,ZeroHash,keccak256,id,toQuantity}=eth;
const timestamp=1900000000;
const genesis='0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92';
const units=n=>BigInt(n)*10n**18n;
const sole=process.argv.slice(2);
need(sole.length===1,'pass locally rebuilt four.json only');
const artifacts=JSON.parse(readFileSync(sole[0]));
verifyFundedArtifacts(artifacts);
const roles=['TestCaw','CawUsernameRegistration','FundedNames'];
const folder=mkdtempSync(join(tmpdir(),'caw-three-'));
const actors=[],sourceBlocks=[],rows=[];
let stage='init';
async function runNode(isNew,task){
  const flags=isNew?['--accounts','4','--mnemonic-random','12']:
    ['--accounts','0','--no-mining','--init',join(folder,'genesis.json')];
  const child=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chain),
    '--hardfork','cancun','--order','fifo','--timestamp',String(timestamp),...flags],
    {env:{PATH:process.env.PATH},stdio:['ignore','pipe','pipe']});
  const done=once(child,'close');
  child.stderr.resume();
  let provider;
  try{
    let url;
    for await(const line of createInterface({input:child.stdout})){
      const listen=/^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
      if(listen){url='http://'+listen[1];break;}
    }
    child.stdout.resume();
    need(url,'loopback');
    provider=new JsonRpcProvider(url,undefined,{cacheTimeout:-1,batchStallTime:1,polling:true});
    const rpc=(m,p=[])=>provider.send(m,p);
    need(await rpc('eth_chainId')===toQuantity(chain)&&
      (await rpc('eth_getBlockByNumber',['0x0',false])).hash===genesis,'genesis');
    if(isNew){
      actors.push(...await rpc('eth_accounts'));
      assert.equal(new Set(actors).size,4);
      await rpc('anvil_setBlockTimestampInterval',[1]);
    }else assert.deepEqual(await rpc('eth_accounts'),[]);
    // Funded local Anvil accounts are checked separately from the empty
    // genesis trie reported by this particular Anvil version.
    for(const a of actors){
      for(const [method,result] of [['eth_getBalance',toQuantity(units(10000))],
        ['eth_getTransactionCount','0x0'],['eth_getCode','0x']])
        assert.equal(await rpc(method,[a,'latest']),result);
    }
    return await task(rpc,provider);
  }finally{
    provider?.destroy();
    child.kill('SIGTERM');
    await done;
  }
}
const names=['amberjay','blackfin','cinder97'];
const ids=names.map(id);
const contents=['Moonrise','灯りのある家','The third bell','Once more'];
const numbers=[
  [21,79900,79900,79900,300,240000],
  [24,79900,79900,79900,300,240000],
  [25,49900,106900,82900,300,240000],
  [26,47900,108700,83100,300,240000],
  [27,43900,111700,84100,300,240000],
  [28,43900,111700,84100,300,240000],
  [31,38900,114200,86600,300,240000],
  [32,38900,114300,86600,200,240000],
  [33,38900,0,86600,200,125700]
];
const errors=[29,30];
async function originate(rpc,provider){
  const [deployer,...party]=await provider.listAccounts();
  let token,registry,ledger;
  const priorBalances=[];
  async function send(label,pending,ok=true){
    const n=sourceBlocks.length+1;
    stage='write '+n+' '+label;
    const tx=await pending;
    let r;
    for(let i=0;!r&&i<240;i++){
      r=await provider.getTransactionReceipt(tx.hash);
      if(!r)await wait(50);
    }
    assert.equal(r?.status,Number(ok));
    const b=await readLocalBlock(rpc,n,sourceBlocks.at(-1)?.hash??genesis);
    const [e]=b.entries;
    need(b.entries.length===1&&e.hash===tx.hash&&e.signer===tx.from&&tx.data===Transaction.from(e.txBytes).data,'intent');
    sourceBlocks.push(b);
    rows.push({label,from:tx.from,to:tx.to,nonce:tx.nonce,input:tx.data,
      anvil:Number(r.gasUsed),block:n,ok,
      runtime:r.contractAddress?keccak256(await provider.getCode(r.contractAddress)):null,
      events:r.logs.map(l=>[l.address,...l.topics,l.data])});
    if(n>=21){
      const namesNow=await Promise.all(ids.map(async acct=>{
        const v=await Promise.all([ledger.credit(acct),ledger.stake(acct),ledger.directEarned(acct),
          ledger.stakingEarned(acct),registry.authority(acct)]);
        return [...v.slice(0,4),...v[4]];
      }));
      const vault=await token.balanceOf(ledger.target);
      const state=json([namesNow,vault,...await Promise.all(party.map(w=>token.balanceOf(w.address)))]);
      if(!ok)assert.equal(state,priorBalances.at(-1),'rejection changed funds or ownership');
      priorBalances.push(state);
      const expect=numbers.find(x=>x[0]===n);
      if(expect)assert.deepEqual([...namesNow.map(v=>v[0]),...await Promise.all([ledger.totalStake(),vault])],
        expect.slice(1).map(units));
    }
    return r;
  }
  async function deploy(role,...args){
    const {abi,evm}=artifacts[role];
    const instance=await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
    await send(role,instance.deploymentTransaction());
    return instance;
  }
  token=await deploy(roles[0]);
  registry=await deploy(roles[1],token.target);
  ledger=await deploy(roles[2],registry.target);
  const act=(who,i,epoch,op,n,target=ZeroHash,other=0,body='',options={})=>
    ledger.connect(party[who]).execute([op,ids[i],epoch,units(n),target,other,body],options);
  for(const [i,w] of party.entries()){
    await send('claim',token.connect(w).claim());
    await send('registration approval',token.connect(w).approve(registry.target,units(1000000)));
    await send('register',registry.connect(w).register(names[i]));
    assert.equal(await token.balanceOf(await registry.SINK()),units(1000000*(i+1)));
  }
  for(const [i,w] of party.entries()){
    await send('deposit approval',token.connect(w).approve(ledger.target,units(80000)));
    await send('deposit',act(i,i,1,0,80000));
    await send('stake',act(i,i,1,2,100));
  }
  let post;
  for(let i=0;i<3;i++){
    const r=await send('post',act(i,i,1,4,5000,ZeroHash,0,contents[i]));
    if(i===1)post=r.logs.map(l=>ledger.interface.parseLog(l)).find(e=>e.name==='Publish').args.post;
  }
  await send('follow B',act(0,0,1,7,30000,ids[1],1));
  await send('like B',act(0,0,1,5,2000,post,1));
  await send('reCAW B',act(0,0,1,6,4000,post,1));
  await send('B to C',registry.connect(party[1])['safeTransferFrom(address,address,uint256)'](
    party[1].address,party[2].address,ids[1]));
  for(const [op,n,text] of [[4,5000,'previous'],[1,1,'']]){
    await send(op===4?'former owner publish':'former owner withdraw',
      act(1,1,2,op,n,ZeroHash,0,text,{gasLimit:500000}),false);
  }
  await send('earn after transfer',act(0,0,1,4,5000,ZeroHash,0,contents[3]));
  await send('unstake B',act(2,1,2,3,100));
  const before=await token.balanceOf(party[2].address);
  await send('withdraw B',act(2,1,2,1,114300));
  assert.equal((await token.balanceOf(party[2].address))-before,units(114300));
  assert.equal(await token.totalSupply(),units(20000000000000000n));
}
async function restore(rpc){
  let parent=genesis;
  for(const source of sourceBlocks){
    stage='replay '+source.number;
    for(const entry of source.entries){
      assert.equal(await rpc('eth_sendRawTransaction',[entry.txBytes]),entry.hash);
    }
    await rpc('evm_setNextBlockTimestamp',[timestamp+source.number]);
    await rpc('evm_mine');
    const replica=await readLocalBlock(rpc,source.number,parent);
    compareBlocks(source,replica);parent=replica.hash;
  }
  assert.deepEqual(await rpc('eth_accounts'),[]);
  const anchor={hash:parent,height:sourceBlocks.length};
  stage='independent read';
  const report=await recoverLocal(rpc,artifacts,anchor);
  const {accepted,moves,rejected,links,posts}=report.summary;
  assert.deepEqual(rejected.map(x=>x.at),errors);
  assert.deepEqual(rejected.map(x=>x.op),[4,1]);
  assert.equal(report.transactions,33);
  assert.deepEqual(posts.map(x=>x.body),contents);
  assert.deepEqual(links.map(x=>Number(x.op)),[7,5,6]);
  assert.equal(posts[1].writer.toLowerCase(),actors[2]);
  assert.equal(posts[1].epoch,1n);
  assert.equal(moves[0].prior.owner.toLowerCase(),actors[2]);
  assert.equal(moves[0].prior.credit,units(111700));
  for(const [n,...expected] of numbers){
    const {accounts,backing}=accepted.find(v=>v.height===n);
    assert.deepEqual(accounts.map(a=>a.name),names);
    const stake=accounts.reduce((a,r)=>a+r.stake,0n);
    assert.deepEqual([...accounts.map(a=>a.credit),stake,backing],expected.map(units));
    assert.deepEqual(accounts.map(a=>a.owner.toLowerCase()),[actors[1],actors[n>=28?3:2],actors[3]]);
    assert.deepEqual(accounts.map(a=>a.epoch),[1n,n>=28?2n:1n,1n]);
  }
  const B=accepted.at(-1).accounts[1];
  assert.deepEqual([B.stake,B.credit,B.direct,B.rewards],[0n,0n,units(27600),units(11700)]);
  stage='withheld evidence';
  const missing=(m,a)=>m==='eth_getBlockByNumber'&&a[0]==='0x1c'?null:rpc(m,a);
  await assert.rejects(recoverLocal(missing,artifacts,anchor),/continuity/);
  const withheld=(m,a)=>m==='eth_getProof'?Promise.reject(Error('withheld')):rpc(m,a);
  await assert.rejects(recoverLocal(withheld,artifacts,anchor),/withheld/);
  await assert.rejects(recoverLocal(rpc,artifacts,{...anchor,hash:ZeroHash}),/end of interval/);
  const repeated=await recoverLocal(rpc,artifacts,anchor);
  assert.equal(repeated.sha256,report.sha256);
  return {reads:report.extraProvedWords,events:report.logCount};
}

try{
  await runNode(true,originate);
  stage='replacement';
  writeFileSync(join(folder,'genesis.json'),json({alloc:Object.fromEntries([...actors].sort().map(a=>[a,
    {balance:toQuantity(units(10000))}])),timestamp:toQuantity(timestamp),difficulty:'0x0',
    gasLimit:'0x1c9c380',baseFeePerGas:'0x3b9aca00',config:{chainId:chain}}),{flag:'wx',mode:0o600});
  const {reads,events}=await runNode(false,restore);
  stage='Amsterdam accounting';
  const costs=JSON.parse(execFileSync('go',['run','-mod=readonly',fileURLToPath(new URL('amsterdam.go',import.meta.url)),'three'],{
    cwd,env:offline(),input:json(rows),encoding:'utf8',timeout:240000,stdio:['pipe','pipe','inherit']}));
  assert.equal(costs.length,33);
  const quote=rows.map(({label,anvil,block,ok},i)=>({block,label,ok,anvil,...costs[i]}));
  const roles={deployer:[1,2,3],A:[4,5,6,13,14,15,22,25,26,27,31],B:[7,8,9,16,17,18,23,28,29,30],
    C:[10,11,12,19,20,21,24,32,33]};
  assert.deepEqual(Object.values(roles).flat().sort((a,b)=>a-b),rows.map(r=>r.block));
  const budgets=Object.fromEntries(Object.entries(roles).map(([k,ids])=>{
    const chosen=ids.map(n=>costs[n-1]);
    const sum=f=>chosen.reduce((x,r)=>x+r[f],0);
    return [k,{charged:sum('charged'),limit:sum('checkedLimit'),maxWeiAt50Gwei:String(BigInt(sum('checkedLimit'))*50000000000n)}];
  }));
  console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',scope:'ISOLATED_DIRECT_REHEARSAL',chainId:chain,
    submittedPublicly:0,independentPeople:0,publicAcceptance:'NOT_RUN',originalStoppedBeforeReplay:true,
    localAnvil:true,replicaSigners:0,verifiedTxAndReceiptRoots:33,matchingStateRoots:33,
    endAccountProofs:3,extraStorageWords:reads,verifiedLogs:events,orderedEventsReexecutedByGeth:true,
    recovered:{names:3,posts:4,links:3,rejections:errors,moves:1,missingTransfer:'REJECTED',
      missingStateProof:'REJECTED',otherAnchor:'REJECTED',repeatedFromReplica:true},
    tableColumns:['block','A credit','B credit','C credit','stake','backing'],wholeTestTokens:numbers,
    B:{direct:27600,staking:11700,paidToC:114300,remaining:0},budgets,quote},null,2));
}catch(err){
  // Keep ephemeral signatures, calldata, RPC response objects and signers out of logs.
  const frame=String(err.stack).split('\n').find(l=>/\/(?:three|history-reader)\.mjs:\d+/.test(l));
  console.error('INCOMPLETE',stage,err.name,err.code??'',frame?.match(/[\w-]+\.mjs:\d+:\d+/)?.[0]??'');
  process.exitCode=1;
}finally{rmSync(folder,{recursive:true,force:true});}
