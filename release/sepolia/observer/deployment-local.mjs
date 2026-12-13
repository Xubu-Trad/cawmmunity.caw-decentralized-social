// Optional live integration test. No endpoint or key input. All writes are
// isolated to the two disposable Anvil instances created by this test.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {generateKeyPairSync, randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {verifyFundedArtifacts} from '../funded-build.mjs';
import {initialize} from '../replay/execute.mjs';
import {verifyDeployment as verify} from './deployment.mjs';
const verifyDeployment = args => verify({...args,localAnvil:true});

const {ContractFactory, JsonRpcProvider, hexlify, keccak256} =
  createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const args = process.argv.slice(2);
assert.ok((args.length===1 && !args[0].startsWith('-')) || (args.length===2 && args[0]==='--artifacts'),
  'Pass a verifier checkout or --artifacts path-to-compiled-contracts.json');
const artifacts = args.length===2 ? JSON.parse(readFileSync(args[1],'utf8')) :
  (await import('../../../integration/local-console/registration/lifecycle/compile.mjs')).compileFunded(args[0]);
verifyFundedArtifacts(artifacts);
const child = spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id','11155111','--hardfork','cancun',
  '--accounts','40','--mnemonic-random','12','--order','fifo','--timestamp','1900000000'],
  {env:{PATH:process.env.PATH},stdio:['ignore','pipe','inherit']});
const closed = once(child,'close');
let provider, pair;
try {
  let url;
  for await (const line of createInterface({input:child.stdout})) {
    const match = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if (match) { url = 'http://'+match[1]; break; }
  }
  child.stdout.resume();
  assert.ok(url, 'No loopback listener');
  provider = new JsonRpcProvider(url,undefined,{cacheTimeout:-1,batchStallTime:1});
  const rpc = provider.send.bind(provider);
  pair = await initialize(url,rpc);
  const replica = pair.target.rpc;
  const [deployer] = await provider.listAccounts();
  const contracts = {};
  async function mine(tx) {
    let rc;
    for (let i=0; i<150; i++) {
      rc = await provider.getTransactionReceipt(tx.hash);
      if (rc) break;
      await sleep(100);
    }
    assert.equal(rc?.status,1);
    const raw = await rpc('eth_getRawTransactionByHash',[tx.hash]);
    assert.equal(await replica('eth_sendRawTransaction',[raw]),tx.hash);
    await replica('evm_setNextBlockTimestamp',[1900000000+rc.blockNumber]);
    await replica('evm_mine',[]);
    assert.equal((await replica('eth_getBlockByNumber',['latest',false])).hash,rc.blockHash);
    return rc;
  }
  async function deploy(name,...args) {
    const {abi,evm} = artifacts[name];
    const deployed = await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
    const rc = await mine(deployed.deploymentTransaction());
    contracts[name] = {address:deployed.target,tx:rc.hash,block:rc.blockNumber,blockHash:rc.blockHash,
      runtimeKeccak256:keccak256(await provider.getCode(deployed.target))};
    return deployed;
  }
  const token = await deploy('TestCaw');
  const registry = await deploy('CawUsernameRegistration',token.target);
  const ledger = await deploy('FundedNames',registry.target);
  const publicKey = generateKeyPairSync('ml-dsa-65').publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const deploymentDomain = hexlify(randomBytes(32));
  await deploy('FundedWallet',publicKey,deploymentDomain,ledger.target);
  const tip = await mine(await token.claim());
  const anchors = {chainId:11155111,contracts,checkpoint:{number:tip.blockNumber,hash:tip.blockHash},
    keyHash:keccak256(publicKey),deploymentDomain};

  // Capture read-only observations in memory for repeatable negative tests.
  const allowed = new Set(['eth_chainId','eth_getBlockByNumber','eth_getCode','eth_getRawTransactionByHash',
    'eth_getTransactionReceipt','eth_call']);
  const tape = new Map();
  const key = (m,p) => JSON.stringify([m,p]);
  const views = [rpc,replica].map((read,i)=>async(m,p)=>{
    assert.ok(allowed.has(m),m);
    if (m==='eth_call'||m==='eth_getCode') assert.equal(p[1].requireCanonical,true);
    const result = await read(m,p);
    if (i===0) tape.set(key(m,p),structuredClone(result));
    return result;
  });
  const report = await verifyDeployment({views,anchors});
  assert.equal(report.viewsMatched,2);
  assert.equal(report.deploymentEnabled,false);
  const read = async (m,p) => structuredClone(tape.get(key(m,p)));
  let negatives = 0;
  async function reject(changed, reason) {
    const rival = async (m,p) => changed(m,p,await read(m,p));
    await assert.rejects(verifyDeployment({views:[read,rival],anchors}),reason);
    negatives++;
  }
  await reject((m,p,x)=>m==='eth_call'?'0x':x,/decimals/);
  await reject((m,p,x)=>m==='eth_getCode' && p[1].blockHash===anchors.checkpoint.hash?'0x':x,/changed at checkpoint/);
  await reject((m,p,x)=>m==='eth_getRawTransactionByHash'?'0x':x,/raw transaction/);
  await reject((m,p,x)=>m==='eth_getTransactionReceipt'?{...x,status:'0x0'}:x,/creation receipt/);
  await reject((m,p,x)=>m==='eth_getTransactionReceipt'?{...x,logs:[]}:x,/test token reserve/);
  await reject((m,p,x)=>m==='eth_getTransactionReceipt'?{...x,gasUsed:'0x1'}:x,/views disagree/);
  let headers = 0;
  await reject((m,p,x)=>m==='eth_getBlockByNumber' && ++headers>5 ? {...x,hash:'0x'} : x,/canonical block/);
  for (const key of ['keyHash','deploymentDomain']) {
    await assert.rejects(verifyDeployment({views:[read,async(m,p)=>read(m,p)],
      anchors:{...anchors,[key]:'0x'+'aa'.repeat(32)}}),/wallet key hash|constructor arguments/);
    negatives++;
  }
  // Even a matching operator-supplied code hash cannot override the template
  // or a single immutable occurrence in the pinned contract.
  for (const [start,reason] of [[0,/runtime template/],[236,/immutable token/]]) {
    const altered = structuredClone(anchors);
    const c = altered.contracts.FundedNames;
    const code = await read('eth_getCode',[c.address,{blockHash:c.blockHash,requireCanonical:true}]);
    const buf = Buffer.from(code.slice(2),'hex');
    buf[start] ^= 1;
    c.runtimeKeccak256 = keccak256(buf);
    const replace = async(m,p)=>m==='eth_getCode' && p[0]===c.address?hexlify(buf):read(m,p);
    await assert.rejects(verifyDeployment({views:[replace,async(m,p)=>replace(m,p)],anchors:altered}),reason);
    negatives++;
  }
  const state=await (await import('./state-local.mjs')).exerciseState({provider,rpc,replica,token,registry,ledger,mine,anchors});
  console.log(JSON.stringify({state,scope:'Local Anvil only, two processes under one operator',
    publicSepolia:'NOT RUN',negatives,anchors,report},null,2));
} finally {
  provider?.destroy();
  child.kill('SIGINT');
  await Promise.all([closed,pair?.close()]);
}
