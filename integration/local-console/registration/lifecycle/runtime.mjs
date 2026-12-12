import {readFileSync} from 'node:fs';
import {Interface, getAddress, keccak256} from 'ethers';
import {checkUpgradeOpcodes} from '../runtime-authority.mjs';

// An additional ledger on the disposable portal. Neither these pins nor
// receipts produced here apply to the separate test-token rehearsal.
const {contracts,chainId} = JSON.parse(readFileSync(new URL('../disposable-runtime.json', import.meta.url)));
export const fundedAddress = '0x9A676e781A523b5d0C0e43731313A708CB607508';
export const fundedRuntimeHash = '0xb03657c56408285bc07b1b57ac6daa37253018746c1b2276fd9b2f80976914f9';
export const fundedAbi = [
  'function registry() view returns(address)',
  'function token() view returns(address)',
  'function credit(uint256 account) view returns(uint256)',
  'function stake(uint256) view returns(uint256)',
  'function directEarned(uint256) view returns(uint256)',
  'function stakingEarned(uint256 account) view returns(uint256)',
  'function memberCount() view returns(uint256)',
  'function memberAt(uint256 index) view returns(uint256)',
  'function totalStake() view returns(uint256)',
  'function totalCredit() view returns(uint256)',
  'function sequence() view returns(uint256)',
  'function authors(bytes32) view returns(uint256 account,address writer,uint256 epoch)',
  'function liked(uint256,bytes32) view returns(bool)',
  'function reposted(uint256,bytes32) view returns(bool)',
  'function following(uint256,uint256) view returns(bool)',
  'function execute((uint8 op,uint256 account,uint256 epoch,uint256 amount,bytes32 target,uint256 targetEpoch,string body) a)',
  'function executeWithNames((uint8 op,uint256 account,uint256 epoch,uint256 amount,bytes32 target,uint256 targetEpoch,string body) a,uint256[] owned)',
  'event PoolReward(uint256 amount,uint256 eligibleWeight)',
  'event Publish(bytes32 indexed post,uint256 indexed account,address indexed writer,uint256 epoch,string body)',
  'event Applied(uint256 indexed account,uint256 epoch,uint8 op,uint256 amount,bytes32 target,uint256 targetEpoch)',
  'event Paid(uint256 indexed recipient,uint256 amount,bool staking)'
];
const ledger = new Interface(fundedAbi);

// Pin the exact block and reject a replacement registry, asset or ledger.
// Consumers checking multiple calls still recheck their selected head at the end.
export async function verifyFundedRuntime(rpc,pinHash,registryAddress,tokenAddress,ledgerAddress) {
  if (!/^0x[0-9a-f]{64}$/.test(pinHash) || await rpc('eth_chainId',[])!==chainId)
    throw Error('Funded account requires a local 1337 checkpoint.');
  const at = {blockHash:pinHash,requireCanonical:true};
  const checkCode = async (role,address,pin) => {
    if (getAddress(address)!==pin.address) throw Error('Unexpected funded address: '+role);
    const code = await rpc('eth_getCode',[pin.address,at]);
    if (keccak256(code)!==pin.runtimeKeccak256) throw Error('Funded runtime mismatch: '+role);
    if (role==='ledger') checkUpgradeOpcodes(role,code);
  };
  await Promise.all([
    checkCode('registry',registryAddress,contracts.registry),
    checkCode('token',tokenAddress,contracts.token),
    checkCode('ledger',ledgerAddress,{address:fundedAddress,runtimeKeccak256:fundedRuntimeHash})
  ]);
  await Promise.all(['registry','token'].map(async role=>{
    const data = ledger.encodeFunctionData(role,[]);
    const result = await rpc('eth_call',[{to:fundedAddress,data},at]);
    if (result.toLowerCase()!==ledger.encodeFunctionResult(role,[contracts[role].address]))
      throw Error('Funded binding mismatch: '+role);
  }));
  return true;
}
