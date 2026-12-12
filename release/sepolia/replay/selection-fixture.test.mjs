// Synthetic RPC responses exercise rejection paths. These are not live-node evidence.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {selectCheckpoint, verifySelectedPost} from './selection.mjs';

const {decodeRlp,encodeRlp,keccak256,toBeHex,toQuantity,ZeroHash} =
  createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const packet=JSON.parse(readFileSync(new URL('../mixed-post.local.json',import.meta.url)));
const pins=JSON.parse(readFileSync(new URL('../mixed-post-pins.local.json',import.meta.url)));
const fields=['parentHash','sha3Uncles','miner','stateRoot','transactionsRoot','receiptsRoot',
  'logsBloom','difficulty','number','gasLimit','gasUsed','timestamp','extraData','mixHash','nonce',
  'baseFeePerGas','withdrawalsRoot','blobGasUsed','excessBlobGas','parentBeaconBlockRoot'];
const numeric=new Set([7,8,9,10,11,15,17,18]);
// Re-root the retained post into a short synthetic header fixture. The block's two
// body roots stay intact. No consensus, execution or historical identity is implied.
const blocks=[], headers=[];
for (let n=0;n<5;n++) {
  const decoded=decodeRlp(packet.headers.at(-Math.max(1,n)));
  decoded[0]=blocks.at(-1)?.hash??ZeroHash;
  decoded[8]=n?toBeHex(n):'0x';
  const raw=encodeRlp(decoded);
  headers.unshift(raw);
  const values=fields.map((key,i)=>[key,numeric.has(i)?toQuantity(decoded[i]==='0x'?0:decoded[i]):decoded[i]]);
  blocks.push({...Object.fromEntries(values),hash:keccak256(raw)});
}
const observedPacket={...packet,headers:headers.slice(0,4)};
const observedPins={...pins,postBlock:1,postBlockHash:blocks[1].hash,checkpointBlock:4,checkpointHash:blocks[4].hash};

async function fixture(t, change=()=>{}) {
  const sources=await Promise.all([1,2].map(async index=>{
    const counts=new Map();
    const server=createServer(async(req,res)=>{
      let body='';
      for await (const chunk of req) body+=chunk;
      const {method,params,id}=JSON.parse(body);
      const key=method+params[0];
      const iteration=(counts.get(key)??0)+1;
      counts.set(key,iteration);
      let result;
      if(method==='eth_chainId') result='0xaa36a7';
      if(method==='anvil_metadata') result={clientVersion:'anvil/v1.5.1',chainId:11155111,
        forkedNetwork:null,instanceId:toBeHex(index,32),latestBlockNumber:4,latestBlockHash:blocks.at(-1).hash};
      if(method==='eth_getBlockByNumber') result=structuredClone(blocks[Number(params[0])]);
      const response={jsonrpc:'2.0',id,result};
      if(index===2) change(response,method,params[0],iteration);
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify(response));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{ server.closeAllConnections(); server.close(); });
    return {url:'http://127.0.0.1:'+server.address().port};
  }));
  return {sources,genesisHash:blocks[0].hash,minHeight:2};
}

test('bind the retained transactions and receipts to the live choice, discarding only verified descendants', async t=>{
  const selection=await selectCheckpoint(await fixture(t));
  const verify=(packet=observedPacket,pins=observedPins)=>verifySelectedPost({selection,packet,pins});
  const result=verify();
  assert.equal(result.checkpointBlock,2);
  assert.equal(result.checkpointHash,blocks[2].hash);
  assert.equal(result.headerCount,2);
  assert.equal(result.postHash,pins.postHash);
  assert.equal(result.executionReplayed,false);
  assert.equal(result.consensusVerified,false);
  assert.throws(()=>verify(observedPacket,{...observedPins,checkpointHash:blocks[2].hash}), /outside observed chain/);
  const replaced=structuredClone(observedPacket);
  replaced.headers[0]=headers[1];
  assert.throws(()=>verify(replaced), /outside selected branch/);
  const altered=structuredClone(observedPacket);
  altered.receipts.reverse();
  assert.throws(()=>verify(altered), /receipt root/);
});

for(const [label,change,expected] of [
  ['same instance behind two ports',(r,m)=>{if(m==='anvil_metadata') r.result.instanceId=toBeHex(1,32);},/duplicate Anvil/],
  ['non-local fork',(r,m)=>{if(m==='anvil_metadata') r.result.forkedNetwork={};},/isolated Anvil/],
  ['chain substitution',(r,m)=>{if(m==='eth_chainId') r.result='0x539';},/wrong chain/],
  ['wrong request ID',r=>{r.id++;},/RPC envelope/],
  ['oversized response',r=>{r.result='x'.repeat(65536);},/RPC size/],
  ['head exceeds traversal budget',(r,m)=>{if(m==='anvil_metadata') r.result.latestBlockNumber=257;},/head bounds/],
  ['missing Cancun field',(r,m,h)=>{if(h==='0x2') delete r.result.withdrawalsRoot;},/header fields/],
  ['noncanonical height',(r,m,h)=>{if(h==='0x1') r.result.number='0x01';},/Cancun height/],
  ['altered state root',(r,m,h)=>{if(h==='0x2') r.result.stateRoot=ZeroHash;},/Header mismatch/],
  ['restart mid-read',(r,m,h,i)=>{if(m==='anvil_metadata'&&i===2) r.result.instanceId=toBeHex(7,32);},/instance or head changed/],
  ['different tip on final read',(r,m,h,i)=>{if(m==='anvil_metadata'&&i===2) r.result.latestBlockHash=blocks[1].hash;},/instance or head changed/],
  ['reorg on final checkpoint read',(r,m,h,i)=>{
    if(h==='0x2'&&i===2) {
      const decoded=decodeRlp(headers[2]);
      decoded[3]=ZeroHash;
      r.result.stateRoot=ZeroHash;
      r.result.hash=keccak256(encodeRlp(decoded));
    }
  },/checkpoint changed/]
]) test('withhold checkpoint for '+label,async t=>{
  await assert.rejects(selectCheckpoint(await fixture(t,change)), expected);
});
