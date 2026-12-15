// One synthetic trie leaf and a matching synthetic Amsterdam header. Deliberately
// offline. Tests hash binding and presentation, never public provenance.
import {createRequire} from 'node:module';
import {verifySepoliaHeader} from '../../release/sepolia/observer/headers.mjs';
import {inspectEthereumStateProof} from '../../reference/ethereum-state-proof.mjs';
const {keccak256,encodeRlp,ZeroHash,toBeHex,toQuantity}=createRequire(new URL(
  '../../integration/local-console/package.json',import.meta.url))('ethers');
const address='0x'+'abc01234'.repeat(5),balance=1234567890123456789n;
const nonce='0x01',storageHash=keccak256('0x80'),codeHash=keccak256('0x');
const leaf=encodeRlp(['0x20'+keccak256(address).slice(2),encodeRlp([nonce,toBeHex(balance),storageHash,codeHash])]);
const stateRoot=keccak256(leaf);
const proof={address,balance:toQuantity(balance),codeHash,nonce:'0x1',storageHash,accountProof:[leaf],storageProof:[]};
inspectEthereumStateProof(proof,{stateRoot,address,storageKeys:[]});
const now=1800000000,slot=Math.floor((now-1655733600)/12);
const header={
  parentHash:ZeroHash,sha3Uncles:keccak256('0xc0'),miner:'0x'+'00'.repeat(20),stateRoot,
  transactionsRoot:storageHash,receiptsRoot:storageHash,logsBloom:'0x'+'00'.repeat(256),
  difficulty:0,number:12339361,gasLimit:60000000,gasUsed:0,timestamp:1655733600+slot*12,
  extraData:'0x',mixHash:ZeroHash,nonce:'0x0000000000000000',baseFeePerGas:1000000000,
  withdrawalsRoot:storageHash,blobGasUsed:0,excessBlobGas:0,parentBeaconBlockRoot:ZeroHash,
  requestsHash:ZeroHash,blockAccessListHash:ZeroHash,slotNumber:slot
};
const block=Object.fromEntries(Object.entries(header).map(([k,v])=>[k,typeof v==='number'?toQuantity(v):v]));
block.hash=keccak256(encodeRlp(Object.values(header).map(v=>typeof v==='number'?(v?toBeHex(v):'0x'):v)));
verifySepoliaHeader(block,{hash:block.hash,now});
console.log(JSON.stringify({chainId:'0xaa36a7',block,proof}));
