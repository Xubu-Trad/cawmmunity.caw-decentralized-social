// Test fixture only. Never accepts an actor, public sender, key, nonce,
// transaction, fee, endpoint or wallet as input. Retain only cost observations.
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {eth,sha,address} from '../pilot/roots.mjs';
import {rehearse,compareReturn} from '../pilot/plan.mjs';
import {budget} from '../pilot/budget.mjs';
import {cwd,offline} from '../replay/onboard/source.mjs';
import {headerPin,unpack,prepared} from './historical.mjs';

const read=n=>readFileSync(new URL(n,import.meta.url));
const take=name=>JSON.parse(read(name));
const actors=['deployer','participantWallet','seller','peer','rejectionAllowance','sponsored'];
const price=50000000000n,tip=100000000n;
const commit='43e60b5b6f808963944c7a3ae13064eb0fa97d69';
const tree='6d4bd13eb77f15b552e2623be63669bf5dbb5912';
const four='7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7';

export function localInputs(){
  const manifest=read('../pilot/manifest.json');
  assert.equal(sha(manifest),'0ad68d951098761d927c2e2199b5ec70d46592c5e9f72b322f8788073585618b');
  const m=JSON.parse(manifest);
  assert.equal(m.sourceCommit,commit);assert.equal(m.sources.tree,tree);
  const files=[1,2,3].map(n=>read('../pilot/results/gas'+n+'.json'));
  const b={...budget(files.map(x=>JSON.parse(x))),runSha256:files.map(sha)};
  assert.deepEqual(take('../pilot/results/budget.json'),b);
  const h=read('history.json');
  assert.equal(sha(h),'eafa2dec4842ed76f36e36a705338132071f80f2cd75813a0a7c0913208694f9');
  const report=JSON.parse(h);
  const header=JSON.parse(unpack()['sources/head/bridge/finality.json']).execution;
  assert.equal(header.hash,headerPin);
  return {m,b,report,header};
}
export function roles(b,report){
  const balance=BigInt(report.knownAccountWei);
  const priceCases=[BigInt(report.signed.baseFeeWei)+tip,1000000000n,price,price*2n];
  const total=actors.reduce((n,k)=>n+b.costs[k].limit,0);
  assert.equal(total,b.costs.wholeTrial.limit);
  const cases=priceCases.map(wei=>{
    const atLimit=k=>BigInt(b.costs[k].limit)*wei;
    const table=actors.map(k=>({role:k,measuredGas:b.costs[k].measured,limit:b.costs[k].limit,
      measuredWei:String(BigInt(b.costs[k].measured)*wei),maximumWei:String(atLimit(k))}));
    assert.equal(table.reduce((n,t)=>n+BigInt(t.maximumWei),0n),BigInt(total)*wei);
    return {assumedWeiPerGas:String(wei),coreReserveAfterWei:String(balance-atLimit('deployer')),
      coreCoveredAtModel:balance>=atLimit('deployer'),
      separatelyAvailablePerSponsorWei:String(atLimit('sponsored')),
      bothSponsorsStandbyWei:String(2n*atLimit('sponsored')),
      oneTrialOnlyWei:String(BigInt(total)*wei),roles:table};
  });
  assert.equal(cases[2].coreReserveAfterWei,'692200000000000000');
  assert.equal(cases[3].coreCoveredAtModel,false);
  return {cases,independentSponsorsProven:false,amountApprovedWei:'0',feeQuote:false};
}

function readAgain(executable,input){
  const r=spawnSync(executable,[],{input:JSON.stringify(input),encoding:'utf8',maxBuffer:65536,
    stdio:['pipe','pipe','pipe'],env:offline(),timeout:30000});
  if(r.error||r.signal)throw Error('Reader unavailable');
  if(r.status===1&&/^INCOMPLETE [\w -]+\n$/.test(r.stderr))return r.stderr.trim();
  if(r.status!==0||r.stderr)throw Error('Unexpected reader result');
  return JSON.parse(r.stdout);
}
export async function exercise(file){
  const {m,b,report,header}=localInputs();
  const content=readFileSync(file);
  assert.equal(sha(content),four);
  const artifacts=JSON.parse(content);
  const dir=mkdtempSync(join(tmpdir(),'caw-offline-'));
  const exe=join(dir,'compare');
  try{
    execFileSync('go',['build','-mod=readonly','-o',exe,fileURLToPath(new URL('independent.go',import.meta.url))],
      {cwd,env:offline(),timeout:240000});
    const a=eth.Wallet.createRandom(),b2=eth.Wallet.createRandom();
    const pk=generateKeyPairSync('ml-dsa-65').publicKey.export({format:'der',type:'spki'}).subarray(-1952);
    const domain=eth.hexlify(randomBytes(32));
    const expected={deployer:a.address,participant:b2.address,start:0,actorNonce:0,
      limits:b.rows.slice(0,4).map(x=>x.limit),fee:String(price),tip:String(tip),
      publicKey:eth.hexlify(pk),domain,at:9000,until:9600,revision:commit,sourceInventory:m.sources.sha256};
    const {packet,digest}=rehearse(artifacts,expected);
    const signers=[a.address,b2.address];
    const inputs={header,signers,public:expected.publicKey,domain,items:[]};
    for(const [i,step] of packet.steps.entries()){
      const tx=eth.Transaction.from(step.unsigned);
      const local=i===3?b2:a;
      if(packet.scope!=='SYNTHETIC_ONLY'||packet.chainId!==31337||packet.futureNetwork.enabled||
        tx.chainId!==31337n||tx.to!==null||tx.value!==0n||local.address.toLowerCase()===address||
        packet.approvedWei!=='0'||packet.broadcastEnabled)throw Error('Disposable fixtures only');
      const wire=await local.signTransaction(tx);
      const compare=(now,view=packet)=>compareReturn(artifacts,expected,view,digest,i,wire,now);
      assert.equal(compare(9600).result,'PASS_WITHIN_SCOPE');
      assert.throws(()=>compare(9601),/expired/);
      assert.throws(()=>compare(9500,{...packet,revision:'0'.repeat(40)}),/different review/);
      inputs.items.push({wire,address:step.address,digest:step.signingDigest,runtime:step.runtimeKeccak256});
    }
    const fresh=readAgain(exe,inputs);
    if(typeof fresh==='string')throw Error(fresh);
    assert.equal(fresh.envelopeChainId,31337);
    assert.equal(fresh.testTokenOnFixture,'TEST_CHAIN_ONLY');
    assert.equal(fresh.memoryMessageRules,11155111);
    assert.equal(fresh.headerGasLimit,report.signed.gasLimit);
    assert.equal(fresh.headerGasUsed,report.signed.gasUsed);
    assert.equal(fresh.inclusionProven,false);
    assert.equal(fresh.rows.length,4);
    for(const [i,row] of fresh.rows.entries()){
      assert.equal(row.Role,packet.steps[i].role);
      assert.equal(row.InitBytes,eth.getBytes(packet.steps[i].data).length);
      assert.equal(row.Limit,expected.limits[i]);
      assert.ok(row.SenderMatches&&row.ConstructorMatches&&row.DeployedCodeMatches&&row.AfterAmsterdam);
    }

    const rejected=[];
    const refuse=(name,mutate,expected)=>{
      const copy=structuredClone(inputs);
      mutate(copy);
      const outcome=readAgain(exe,copy);
      assert.equal(outcome,'INCOMPLETE '+expected,name);
      rejected.push(name);
    };
    const fail='independent transaction or constructor comparison';
    refuse('separate actor',x=>x.signers.reverse(),fail);
    refuse('public deployer',x=>x.signers[0]=address,'test actors only');
    refuse('wrong base fee',x=>x.header.baseFeePerGas='0x1','historical header');
    refuse('wrong state root',x=>x.header.stateRoot=eth.ZeroHash,'historical header');
    refuse('other domain',x=>x.domain=eth.keccak256(domain),fail);
    refuse('other public binding',x=>x.public=eth.hexlify(randomBytes(1952)),fail);
    refuse('order',x=>x.items.reverse(),fail);
    refuse('malformed',x=>x.items[0].wire+='00',fail);
    for(let i=0;i<4;i++){
      refuse('digest '+i,x=>x.items[i].digest=eth.ZeroHash,fail);
      refuse('address '+i,x=>x.items[i].address=eth.ZeroAddress,fail);
      refuse('runtime '+i,x=>x.items[i].runtime=eth.ZeroHash,'full runtime and immutables');
    }
    const {rows,isolatedState,isolatedExecution,isolatedReceiptGas,...fixed}=fresh;
    return {stable:{scope:'SYNTHETIC_31337_AND_HISTORICAL_RULES',chainId:31337,revision:commit,tree,
        sourceInventory:m.sources.sha256,artifactSha256:four,block:report.signed.block,hash:headerPin,
        reviewTimeBoundaryChecks:4,changedRevisionChecks:4,rejected,observedRules:fixed,
        creations:rows.map(({Charged,Peak,State,Execution,...rest})=>rest),
        costModel:roles(b,report),rawReturnsSaved:false,publicTransactions:0,spendingApprovedWei:'0'},
      variable:{scope:'SINGLE_DISPOSABLE_RUN',isolatedState,isolatedExecution,isolatedReceiptGas,rows}};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [,,file,history,...extra]=process.argv;
  assert.ok(file&&!extra.length,'four.json and optional onboarding directory');
  if(history){
    const result=await prepared(history);
    assert.deepEqual(result.report,localInputs().report);
    assert.deepEqual(result.execution,localInputs().header);
  }
  const {stable,variable}=await exercise(file);
  assert.deepEqual(stable,take('expected.json'));
  console.log(JSON.stringify({recheckedHistory:Boolean(history),stable,variable},null,2));
}
