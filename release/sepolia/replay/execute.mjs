import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync, writeFileSync, unlinkSync, rmdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {captureMixedPost} from '../capture-mixed-post.mjs';
import {encodeHeader, readBlockEntry} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {capsuleEnvelopeRoot} from '../../../integration/local-console/registration/verify-post-capsule.mjs';

const {Transaction,keccak256,encodeRlp,toQuantity} =
  createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const genesisHash = '0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92';
const genesisTime = 1900000000;
const chainId = 11155111;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const balance = toQuantity(10000n * 10n**18n);
const blockAt = (rpc,n) => rpc('eth_getBlockByNumber',[toQuantity(n),false]);

// No arbitrary endpoint, dump, state snapshot, signer, external payload or fork argument.
async function launch(genesis) {
  const dir = mkdtempSync(join(tmpdir(),'caw-replay-'));
  const file = join(dir,'genesis.json');
  writeFileSync(file, JSON.stringify(genesis), {flag:'wx',mode:0o600});
  const child = spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chainId),
    '--hardfork','cancun','--accounts','0','--no-mining','--order','fifo','--init',file,
    '--timestamp',String(genesisTime)], {env:{PATH:process.env.PATH},stdio:['ignore','pipe','inherit']});
  const stopped = once(child,'close');
  async function close() {
    child.kill('SIGINT');
    await stopped;
    unlinkSync(file);
    rmdirSync(dir);
  }
  try {
    const lines = createInterface({input:child.stdout});
    for await (const line of lines) {
      const listen = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
      if (!listen) continue;
      lines.close();
      child.stdout.resume();
      const url = 'http://'+listen[1];
      let id = 0;
      const rpc = async (method,params=[]) => {
        const req = {jsonrpc:'2.0',id:++id,method,params};
        const res = await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(req),signal:AbortSignal.timeout(15000)});
        assert.equal(res.status,200,method);
        const reply = await res.json();
        assert.equal(reply.id,req.id);
        if (reply.error) throw Error(method+' failed on replay node: '+reply.error.code);
        return reply.result;
      };
      return {url,rpc,close};
    }
    throw Error('No local replay listener');
  } catch (e) { await close(); throw e; }
}

async function checkGenesis(rpc,addresses) {
  assert.equal(await rpc('eth_chainId',[]),'0xaa36a7');
  assert.equal(await rpc('eth_blockNumber',[]),'0x0');
  const genesis = await blockAt(rpc,0);
  encodeHeader(genesis);
  assert.equal(genesis.hash,genesisHash,'unexpected local genesis header');
  // Anvil reports an empty genesis trie even for funded dev accounts. Check the allocation separately.
  for(const a of addresses) {
    const [amount,nonce,code] = await Promise.all(['eth_getBalance','eth_getTransactionCount','eth_getCode']
      .map(method=>rpc(method,[a,'latest'])));
    assert.deepEqual([amount,nonce,code],[balance,'0x0','0x'],'unexpected account at startup');
  }
}

export async function initialize(url,rpc) {
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/?$/);
  const addresses = await rpc('eth_accounts',[]);
  assert.equal(addresses.length,40);
  assert.equal(new Set(addresses).size,40);
  assert.ok(addresses.every(a=>/^0x[0-9a-f]{40}$/.test(a)));
  const alloc = Object.fromEntries([...addresses].sort().map(a=>[a,{balance}]));
  const genesis = {alloc,config:{chainId},timestamp:toQuantity(genesisTime),difficulty:'0x0',
    gasLimit:'0x1c9c380', baseFeePerGas:'0x3b9aca00'};
  const target = await launch(genesis);
  try {
    assert.notEqual(new URL(url).origin,target.url);
    assert.deepEqual(await target.rpc('eth_accounts',[]),[]);
    await Promise.all([checkGenesis(rpc,addresses),checkGenesis(target.rpc,addresses)]);
    await rpc('anvil_setBlockTimestampInterval',[1]);
    return {source:{url,rpc},target,close:target.close,genesis,genesisSha256:sha(genesis)};
  } catch(e) { await target.close(); throw e; }
}

export function bodyRoot(raw) {
  assert.ok(raw.length>0 && raw.length<=32,'body bound');
  return raw.length===1 ? keccak256(encodeRlp(['0x2080',raw[0]])) : capsuleEnvelopeRoot(raw);
}

export function authenticate(raw,hash,rc) {
  assert.equal(keccak256(raw),hash,'hash of raw transaction');
  const tx = Transaction.from(raw);
  assert.ok(tx.isSigned() && [0,1,2].includes(tx.type) && tx.chainId===BigInt(chainId) &&
    tx.serialized===raw && tx.hash===hash && tx.from,'expected signed local chain transaction');
  assert.equal(tx.from.toLowerCase(),rc.from.toLowerCase(),'receipt sender');
  assert.equal(tx.to?.toLowerCase() ?? null,rc.to?.toLowerCase() ?? null,'receipt destination');
  assert.equal(toQuantity(tx.type),rc.type,'receipt type');
  assert.ok(['0x0','0x1'].includes(rc.status),'receipt status');
  return tx.from;
}

async function inspect(rpc,height,parent) {
  const b = await blockAt(rpc,height);
  assert.equal(b?.number,toQuantity(height),'missing block');
  assert.equal(b.parentHash,parent,'parent');
  assert.equal(b.timestamp,toQuantity(genesisTime+height),'block time');
  assert.ok(b.transactions.length>=1 && b.transactions.length<=32,'block size');
  const header = encodeHeader(b);
  const entries = await Promise.all(b.transactions.map(async (hash,i)=>{
    let rc;
    const read = async(method,args)=>{
      const r = await rpc(method,args);
      if (method==='eth_getTransactionReceipt') rc=r;
      return r;
    };
    const {txBytes,receipt} = await readBlockEntry(read,b,i);
    const signer = authenticate(txBytes,hash,rc);
    return {hash,txBytes,receipt,signer,status:rc.status};
  }));
  assert.equal(bodyRoot(entries.map(x=>x.txBytes)),b.transactionsRoot,'transaction root');
  assert.equal(bodyRoot(entries.map(x=>x.receipt)),b.receiptsRoot,'receipt root');
  return {header,entries,hash:b.hash,stateRoot:b.stateRoot,transactionsRoot:b.transactionsRoot,
    receiptsRoot:b.receiptsRoot,number:height};
}

export function compareBlocks(a,b) {
  for(const key of ['number','stateRoot','transactionsRoot','receiptsRoot','header','hash'])
    assert.equal(a[key],b[key],'replay mismatch at height '+a.number+' in '+key);
  assert.equal(a.entries.length,b.entries.length,'entry count');
  for(const [i,entry] of a.entries.entries())
    for(const key of ['hash','txBytes','receipt','signer','status'])
      assert.ok(entry[key]===b.entries[i][key],'replay mismatch at '+a.number+'/'+i+' in '+key);
}

export async function replay({source,target,genesis,genesisSha256},report) {
  const {rpc}=target;
  const tip = report.transactions.reuse.block;
  assert.equal(tip,132);
  assert.equal(await source.rpc('eth_blockNumber',[]),toQuantity(tip));
  assert.equal(await rpc('eth_blockNumber',[]),'0x0');
  const expected = new Set(Object.values(report.transactions).map(x=>x.hash));
  assert.equal(expected.size,133);
  const rejected = report.post.wrongIndexReverted;
  let parent = genesisHash;
  const ledger=[], reverts=[], signers=new Set();
  for(let n=1;n<=tip;n++){
    const a=await inspect(source.rpc,n,parent);
    for(const entry of a.entries) {
      if(entry.status==='0x0') reverts.push(entry.hash);
      else assert.ok(expected.delete(entry.hash),'unreported or duplicate transaction');
      signers.add(entry.signer);
      assert.equal(await rpc('eth_sendRawTransaction',[entry.txBytes]),entry.hash,'submission hash');
    }
    await rpc('evm_setNextBlockTimestamp',[genesisTime+n]);
    await rpc('evm_mine',[]);
    const b=await inspect(rpc,n,parent);
    compareBlocks(a,b);
    parent=b.hash;
    ledger.push({height:n,hash:b.hash,stateRoot:b.stateRoot,transactionsRoot:b.transactionsRoot,
      receiptsRoot:b.receiptsRoot,transactions:b.entries.map(e=>e.hash)});
  }
  assert.equal(expected.size,0);
  assert.deepEqual(reverts,[rejected]);
  assert.equal(parent,report.transactions.reuse.blockHash);
  assert.equal(await rpc('eth_blockNumber',[]),toQuantity(tip));
  assert.deepEqual(await rpc('eth_accounts',[]),[]);
  for(const {address,runtimeKeccak256} of Object.values(report.contracts))
    assert.equal(keccak256(await rpc('eth_getCode',[address,'latest'])),runtimeKeccak256,'deployed code');
  assert.equal(sha(genesis),genesisSha256);
  const proof = {scope:'two fresh local Anvil instances, same implementation and operator',
    publicSepolia:'NOT RUN', consensusVerified:false, finalityVerified:false, independentOperator:false,
    chainId, genesisHash, genesisSha256, fundedAccounts:Object.keys(genesis.alloc).length,
    replayAccounts:0, sourceInputSha256:report.inputSha256, replayedBlocks:tip,
    signedTransactions:ledger.reduce((n,b)=>n+b.transactions.length,0),signers:signers.size,
    successfulTransactions:Object.keys(report.transactions).length,expectedReverts:reverts,
    finalHash:parent,finalStateRoot:ledger.at(-1).stateRoot,ledgerSha256:sha(ledger),
    runtimeMatches:Object.keys(report.contracts).length,mixed:ledger[report.transactions['mixed-1'].block-1],
    assertions:report.assertions};
  const {selectCheckpoint,verifySelectedPost}=await import('./selection.mjs');
  const selection=await selectCheckpoint({sources:[{url:source.url},{url:target.url}], genesisHash,minHeight:25,depth:2});
  const {packet,pins}=await captureMixedPost(source.rpc,report);
  const publication=verifySelectedPost({selection,packet,pins});
  assert.equal(selection.checkpointBlock,tip-2);
  assert.equal(selection.checkpointHash,ledger[tip-3].hash);
  assert.equal(publication.postHash,report.post.hash);
  return {...proof,checkpoint:{height:selection.checkpointBlock,hash:selection.checkpointHash,depth:2},
    publication:{post:publication.postHash, index:publication.index, feeRaw:publication.feeRaw,
      credits:publication.credits, headerCount:publication.headerCount}};
}
