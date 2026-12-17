// Historical controls only. The first Ethereum hash is tied to the fifth
// independently reopened observation. Both later pairs are candidate data.
import assert from 'node:assert/strict';
const samples=Object.freeze([
  [1797476052,12353429,'0x9830b40b0cdb6ec192f8d29a3de0925205665a55c1b310b69f854c6890910954',
    '0x21cba2f5bf4facdd94a75b54bb297275a27ae6af19d86557c9e337e63201a6b9',
    72770916,'0x3720d011921b886af2a1116e458d653ae9668e2e8dd02d4746edcff09b762a7d',
    '0xd1cfd3898a84a90216d5b8cd5a16f0395f6ad4806ddcf72ff96cf803fc0c565c'],
  [1797477216,12353522,'0x64f1a528f8cdbf15a0520814e6a8f500b5937b52f87843d5a93eb4b5b9471774',
    '0x82bf6ae4309b22cc71a1803aaaa3b81e66c93ba13ef3748d8daf2729bea54976',
    72776736,'0x05592b3b501fc8febfbb2173411d3966828e6545474b5fec80082b421af346b4',
    '0x917ad81f61db6e577314ce0aa52dc9b949ef45037138ae53e5a5327a9ccc6ea9'],
  [1797477288,12353526,'0x26994f8ceede4c556af9e6f7dc8be4e10d2387b195d1b6745413f622e43363e5',
    '0x0e72cb9118d32ac6cbc0771ed8035277aba644762d55091b182db1be889b03bb',
    72777096,'0xbc4314f5dfbfdf1d3489b38cf753d06598b84465f306f82bf755435598f0c86a',
    '0xb25e470ba55c254e5dbb09fa46c174e20a3eeae536af2453bc906b81827bb704']
]);
export function pair(sample){
  assert(typeof sample==='string'&&/^[123]$/.test(sample));
  const [timestamp,height,hash,root,n,digest,state]=samples[Number(sample)-1];
  return [{chain:11155111,height,hash,root,timestamp},
    {chain:84532,height:n,hash:digest,root:state,timestamp}];
}
