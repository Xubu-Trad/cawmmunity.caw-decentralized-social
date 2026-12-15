// Test-only instrumentation of a pinned disposable, loopback-only runner.
// No changes to its contracts, authentication, execution or state checks.
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {need,sha} from '../pilot/roots.mjs';
const here=name=>fileURLToPath(new URL(name,import.meta.url));
export const baseline='75ef680264974b41949b0d7dce92be7e06fc22109c108e9cb693277c8e4e6bb3';
export function fixture(local,dir){
  let source=readFileSync(here('../funded-rehearsal.mjs'),'utf8');
  need(sha(source)===baseline,'Rehearsal source changed');
  function insert(old,next){
    need(source.split(old).length===2,'Ambiguous local fixture edit');
    source=source.replace(old,()=>next);
  }
  insert('const artifacts = compileFunded(process.argv[2]);',
    "import {take} from './return-by-name/capture.mjs';\nconst artifacts = JSON.parse(readFileSync(process.argv[2]));");
  insert('const rc = await mine(label, buyer.execute(',[
    'const transport = op === 4 ? buyer : buyer.connect(await source.getSigner(4));',
    '    const rc = await mine(label, transport.execute('
  ].join('\n'));
  insert("  await authorize('buyer unstake', 3, 100);",[
    '  async function leave(count) {',
    '    for (let i=0;i<count;i++) {',
    '      const n=blocks.length+1;',
    "      await rpc('evm_mine',[]);",
    "      await replay('evm_setNextBlockTimestamp',[genesisTime+n]);",
    "      await replay('evm_mine',[]);",
    "      const block=await replay('eth_getBlockByNumber',[toQuantity(n),false]);",
    "      assert.equal((await rpc('eth_getBlockByNumber',[toQuantity(n),false])).hash,block.hash);",
    '      assert.equal(block.parentHash,parent);',
    '      assert.equal(block.timestamp,toQuantity(genesisTime+n));',
    '      assert.equal(block.transactions.length,0);',
    '      parent=block.hash;',
    "      blocks.push({label:'away',hash:parent});",
    '    }',
    '  }',
    '  await leave(72);',
    "  const earlier=await replay('eth_getBlockByNumber',[toQuantity(blocks.length),false]);",
    '  const before=await take({rpc:replay,head:earlier,local:process.argv[2],path:'+JSON.stringify(join(dir,'before.json'))+'});',
    '  assert.equal(before.current.owner,buyer.target);',
    '  assert.equal(before.current.walletNonce,1n);',
    '  assert.equal(before.current.credit,amounts(110900));',
    '  assert.equal(before.current.stake,amounts(100));',
    "  await authorize('buyer unstake', 3, 100);"
  ].join('\n'));
  insert("  console.log(JSON.stringify({scope:",[
    '  await leave(69);',
    '  source.destroy();',
    "  node.kill('SIGINT');",
    '  await stopped;',
    "  const later=await replay('eth_getBlockByNumber',[toQuantity(blocks.length),false]);",
    '  const after=await take({rpc:replay,head:later,local:process.argv[2],path:'+JSON.stringify(join(dir,'after.json'))+'});',
    '  assert.equal(after.current.owner,buyer.target);',
    '  assert.equal(after.current.walletNonce,3n);',
    '  assert.equal(after.current.walletTokens,amounts(111000));',
    '  assert.equal(after.current.credit+after.current.stake,0n);',
    '  assert.equal(after.actions[0].payer,relay.address);',
    '  assert.notEqual(after.actions[1].payer,relay.address);',
    '  assert.equal(after.actions[1].payer,after.actions[2].payer);',
    '  for(const op of after.actions)assert.equal(op.tx,blocks[op.block-1].tx);',
    "  console.log(JSON.stringify({before:before.anchor,after:after.anchor,scope:"
  ].join('\n'));
  // The original finally still closes both listeners and waits for them.
  const file=here('../cold-'+randomUUID()+'.mjs');
  writeFileSync(file,source,{flag:'wx',mode:0o600});
  try{
    const bytes=execFileSync(process.execPath,[file,local],{env:{PATH:process.env.PATH},
      stdio:['ignore','pipe','inherit'],timeout:480000,maxBuffer:2<<20});
    const {before,after,replayedBlocks}=JSON.parse(bytes);
    need(replayedBlocks===170&&before.number===97&&after.number===170,'Missing return point');
    return {before,after};
  }finally{unlinkSync(file);}
}
