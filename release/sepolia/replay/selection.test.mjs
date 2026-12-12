import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {test} from 'node:test';
import {selectCheckpoint, verifySelectedPost} from './selection.mjs';

// The empty-chain fixture's genesis was recorded before these checks. There are no keys.
const genesisHash = '0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92';
const genesisTime = 1900000000;
async function launch(t) {
  const node=spawn('anvil',['--host','127.0.0.1','--port','0','--accounts','0','--timestamp',
    String(genesisTime),'--chain-id','11155111','--hardfork','cancun'],
    {env:{PATH:process.env.PATH},stdio:['ignore','pipe','inherit']});
  const stopped=once(node,'close');
  t.after(async () => {
    if (node.exitCode===null) node.kill('SIGINT');
    await stopped;
  });
  for await (const line of createInterface({input:node.stdout})) {
    const match=/^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if (!match) continue;
    node.stdout.resume();
    const url='http://' + match[1];
    async function rpc(method,params=[]) {
      const reply=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(3000),
        headers:{'content-type':'application/json'}, body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
      const {result,error}=await reply.json();
      assert.equal(error,undefined);
      return result;
    }
    return {url,rpc,async mine(offset) {
      await rpc('evm_setNextBlockTimestamp',[genesisTime+offset]);
      await rpc('evm_mine');
    }};
  }
  throw Error('Anvil exited before listening');
}

test('select only a stable prefix on two isolated local nodes', {timeout:30000}, async t => {
  const sources=await Promise.all([launch(t),launch(t)]);
  const policy={sources,genesisHash,minHeight:2};
  for (let i=1;i<=4;i++) await Promise.all(sources.map(s=>s.mine(i)));
  await sources[0].mine(5);
  const choice=await selectCheckpoint(policy);
  const expected=await sources[1].rpc('eth_getBlockByNumber',['0x2',false]);
  assert.equal(choice.checkpointHash,expected.hash);
  assert.equal(choice.checkpointBlock,2);
  assert.equal(choice.commonHeaders,5);
  assert.equal(choice.consensusVerified,false);
  assert.equal(choice.publicSepolia,'NOT RUN');
  assert.deepEqual(choice.heads.map(h=>h.height),[5,4]);
  assert.notEqual(choice.heads[0].instanceId,choice.heads[1].instanceId);
  assert.throws(()=>verifySelectedPost({selection:structuredClone(choice)}),/fresh local selection/);
  assert.throws(()=>verifySelectedPost({selection:choice,pins:{postBlock:1,checkpointBlock:2}}),
    /outside observed chain/);
  await assert.rejects(selectCheckpoint({...policy,genesisHash:'0x'+'11'.repeat(32)}),/genesis/);
  await assert.rejects(selectCheckpoint({...policy,minHeight:3}),/below minimum/);
  await assert.rejects(selectCheckpoint({...policy,maxSkew:0}),/stale source/);
  await sources[1].mine(6); // Deliberately different block 5 above the selected height.
  await assert.rejects(selectCheckpoint(policy), /nodes disagree at 5/);
  await sources[1].mine(7);
  await sources[1].mine(8);
  await sources[1].mine(9);
  await assert.rejects(selectCheckpoint(policy),/stale source/);
});

test('reject duplicate sources, non-loopback destinations and unsafe policy before making a request', async () => {
  const source={url:'http://127.0.0.1:3000'};
  const peer={url:'http://127.0.0.1:3001'};
  const policy={sources:[source,peer],genesisHash,minHeight:1};
  await assert.rejects(selectCheckpoint({...policy,sources:[source]}), /two nodes/);
  await assert.rejects(selectCheckpoint({...policy,sources:[source,{url:source.url+'/'}]}), /duplicate endpoint/);
  for (const url of ['http://example.invalid:3000','http://localhost:3000',source.url+'/path',source.url+'?q',
    'http://127.0.0.1:3000@other.invalid','http://127.0.0.1:65536'])
    await assert.rejects(selectCheckpoint({...policy,sources:[{url},peer]}), /numeric loopback URL/);
  for (const invalid of [{depth:0},{minHeight:0},{depth:1.5},{maxSkew:9},{genesisHash:null}])
    await assert.rejects(selectCheckpoint({...policy,...invalid}), /selection policy/);
});
