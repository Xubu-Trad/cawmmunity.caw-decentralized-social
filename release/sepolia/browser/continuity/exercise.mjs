// Fresh local chain, disposable ML-DSA test key and an in-process gas sponsor.
// Stop the sender and sponsor before a separate RPC client collects evidence.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {join} from 'node:path';
import {JsonRpcProvider,hexlify,getBytes,parseEther,id} from 'ethers';
import {ml_dsa65} from '../../../../integration/local-console/registration/node_modules/@noble/post-quantum/ml-dsa.js';
import {fixture} from '../adapter/fixture.mjs';
import {createRelay} from '../adapter/relay.mjs';
import {checkDeployment,currentTerms} from '../adapter/pins.mjs';
import {buildIntent} from '../adapter/intent.mjs';
import {grantCall} from '../adapter/wallet.mjs';
import {collect,recover} from './evidence.mjs';

async function actions(chain,keys){
  const {user,buyer,record,rpc,relayA}=chain;
  const mine=async hash=>{
    for(let attempt=0;attempt<100;attempt++){
      const rc=await rpc('eth_getTransactionReceipt',[hash]);
      if(rc){assert.equal(rc.status,'0x1');return;}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('Local receipt unavailable');
  };
  for(const op of ['claim','fund']){
    const {to,data,value}=grantCall(record,op,'1200000');
    await mine(await rpc('eth_sendTransaction',[{from:user,to,data,value,gas:'0x30000'}]));
  }
  let lost=false;
  const sponsor=createRelay({record,rpc,from:relayA,checkDeployment:()=>checkDeployment(record,rpc),
    async send(tx){
      // Include the lost post at index 1 behind an unrelated gas-only
      // transaction. No operator gets to assign the selected receipt.
      let hash;
      if(lost){
        await rpc('evm_setAutomine',[false]);
        try{
          await rpc('eth_sendTransaction',[{from:user,to:buyer,value:'0x0',gas:'0x5208'}]);
          hash=await rpc('eth_sendTransaction',[tx]);
          await rpc('evm_mine',[]);
        }finally{await rpc('evm_setAutomine',[true]);}
      }else hash=await rpc('eth_sendTransaction',[tx]);
      await mine(hash);
      if(lost)throw Error('Simulated response loss after mining');
      return hash;
    }});
  const saved={};
  const send=async(op,amount,fields={})=>{
    const {request}=await currentTerms(record,rpc,{op,name:'nightjar',...fields,
      amount:amount?String(parseEther(amount)):undefined});
    const {digest}=buildIntent(record,request);
    saved[op]=digest;
    const packet={request,publicKey:hexlify(keys.publicKey),
      signature:hexlify(ml_dsa65.sign(getBytes(digest),keys.secretKey))};
    lost=op==='publish';
    if(lost)await assert.rejects(sponsor.submit(packet),/Delivery unresolved/);
    else await sponsor.submit(packet);
    console.log('Submitted',op,lost?'response lost':'accepted');
  };
  await send('register');
  await send('deposit','80000');
  await send('stake','100');
  await send('follow','30000',{target:'evergreen'});
  const target=await chain.peerPost();
  await send('like','2000',{target});
  await send('recaw','4000',{target});
  await send('unstake','50');
  await send('withdraw','5000');
  await send('publish','5000',{body:'The last lantern above the water.'});
  // The test fixture knows the simulated outcome. Its next distinct operation
  // deliberately changes ownership before the historical receipt is recovered.
  await send('move',null,{recipient:buyer});
  return saved;
}

async function exercise(path,out){
  mkdirSync(out);
  const keys=ml_dsa65.keygen();
  const chain=await fixture(path,hexlify(keys.publicKey));
  let observer;
  try{
    const saved=await actions(chain,keys);
    keys.secretKey.fill(0);
    const {record,buyer,relayA}=chain;
    const anchor=(await chain.rpc('eth_getBlockByNumber',['latest',false])).hash;
    const prior=await chain.rpc('eth_getTransactionCount',[relayA,'latest']);
    observer=new JsonRpcProvider(chain.endpoint,undefined,{cacheTimeout:-1,batchStallTime:1});
    const rpc=(method,params)=>{
      assert.ok(['eth_chainId','eth_getBlockByHash','eth_getBlockByNumber','eth_getRawTransactionByHash',
        'eth_getTransactionReceipt','eth_getProof','eth_getCode','eth_call'].includes(method));
      assert.ok(!Object.values(saved).some(d=>JSON.stringify(params).includes(d)));
      return observer.send(method,params);
    };
    const outputs={};
    for(const [op,digest] of Object.entries(saved)){
      const {text,report}=await collect({record,rpc,digest,anchor});
      assert.equal(report.op,op);
      assert.equal(report.gasPayer,relayA);
      assert.ok(!text.includes(digest));
      assert.equal(report.reports.length,['like','recaw','follow'].includes(op)?2:1);
      const [payer,payee]=report.reports;
      if(payee)assert.equal(payee.name,'evergreen');
      if(op==='move'){
        assert.equal(payer.after.owner,buyer);
        assert.equal(payer.after.epoch,2n);
        assert.equal(payer.after.credit,parseEther('38950'));
        assert.equal(payer.after.stake,parseEther('50'));
        assert.equal(payer.after.rewards,parseEther('5000'));
      }
      if(op==='publish'){
        assert.equal(report.index,1);
        assert.equal(payer.after.owner,record.contracts.FundedWallet.address);
        assert.equal(payer.change.credit,-parseEther('5000'));
        assert.equal(report.finalized,false);
        assert.equal(report.signingEnabled,false);
        await assert.rejects(recover(text,{digest:id('another'),anchor}));
        await assert.rejects(recover(text,{digest,anchor:id('wrong')}));
        await assert.rejects(collect({record,rpc:async(method,args)=>
          method==='eth_getRawTransactionByHash'?null:rpc(method,args),digest,anchor}));
      }
      outputs[op]=report.txHash;
      writeFileSync(join(out,op+'.json'),text,{flag:'wx'});
      console.log('PASS_WITHIN_SCOPE',op,report.block,text.length);
    }
    // Fresh collector process, no access to the sender, tx hash or relay journal.
    const deployment=join(out,'deployment.json');
    writeFileSync(deployment,JSON.stringify(record),{flag:'wx'});
    const lookup={anchor,digest:saved.publish};
    const local=join(out,'reacquired.json');
    const tool=spawn(process.execPath,[fileURLToPath(new URL('collect.mjs',import.meta.url)),
      new URL(chain.endpoint).port,deployment,local],{stdio:['pipe','inherit','inherit'],env:{PATH:process.env.PATH}});
    const closed=once(tool,'close');
    tool.stdin.end(JSON.stringify(lookup));
    assert.equal((await closed)[0],0);
    assert.equal((await recover(readFileSync(local,'utf8'),lookup)).txHash,outputs.publish);
    assert.equal(new Set(Object.values(outputs)).size,10);
    assert.equal(await chain.rpc('eth_getTransactionCount',[relayA,'latest']),prior);
    writeFileSync(join(out,'controls.json'),JSON.stringify({anchor,saved,outputs},null,2),{flag:'wx'});
  }finally{
    keys.secretKey.fill(0);
    observer?.destroy();
    await chain.close();
  }
}

assert.equal(process.argv.length,4,'Usage: node exercise.mjs FOUR_ARTIFACTS NEW_DIRECTORY');
try{await exercise(process.argv[2],process.argv[3]);}
catch(err){
  // Avoid quoting untrusted, possibly signed data from provider errors.
  console.error(String(err.shortMessage||err.message).slice(0,120).replace(/0x[a-f0-9]{32,}/gi,'[data]'));
  console.error(err.stack?.split('\n').filter(s=>s.trim().startsWith('at ')).slice(0,6).map(s=>s.slice(0,140)).join('\n'));
  process.exitCode=1;
}
