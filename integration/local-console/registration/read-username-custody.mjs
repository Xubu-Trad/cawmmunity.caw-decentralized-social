import {inspectEthereumStateProof} from '../../../reference/ethereum-state-proof.mjs';
import {encodeHeader} from './single-post-proof.mjs';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {AbiCoder, keccak256, formatEther, id, Interface, Transaction, ZeroAddress} from 'ethers';
import {completeFeedLogs} from './complete-feed-logs.mjs';
import {operatorCheckpoint} from './operator-checkpoint.mjs';
import {verifyRuntime} from './verify-runtime.mjs';
import {createLocalRpc} from '../local-rpc.mjs';

const {contracts} = JSON.parse(readFileSync(new URL('./disposable-runtime.json', import.meta.url)));
const nft = new Interface(['event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)','function register(string)','function transferFrom(address,address,uint256)']);
const token = new Interface(['event Transfer(address indexed from,address indexed to,uint256 amount)']);
const vault = new Interface([
  ...['Deposited','Withdrawn'].map(n => 'event '+n+'(uint256 indexed accountId,address indexed owner,uint256 amount,uint256 credit,uint256 epoch)'),
  'function deposit(uint256,uint256,uint256)', 'function withdraw(uint256,uint256,uint256)',
]);

const registrationSink = '0xdEAD000000000000000042069420694206942069';

export function usernameAction(name, log, args) {
  const tx = Transaction.from(log.txBytes);
  if (tx.chainId !== 1337n || tx.hash !== log.transactionHash || !tx.from)
    throw Error('Invalid signed registry transaction.');
  const evidence = {outerSigner:tx.from, action:'receipt-only'};
  if (tx.to !== contracts.registry.address) return evidence;
  if (args.from === ZeroAddress && tx.data === nft.encodeFunctionData('register',[name])) {
    if (args.to !== tx.from) throw Error('Registration recipient differs from signer.');
    const payments = log.receiptLogs
      .filter(([address,topics]) => address === contracts.token.address.toLowerCase() &&
        topics[0] === token.getEvent('Transfer').topicHash)
      .map(([,topics,data]) => token.parseLog({topics,data}).args)
      .filter(move => move.from === tx.from && move.to === registrationSink);
    if (payments.length !== 1 || payments[0].amount <= 0n)
      throw Error('Expected one registration payment from signer to candidate sink.');
    return {...evidence,action:'register',payment:{from:tx.from,to:registrationSink,caw:formatEther(payments[0].amount)}};
  }
  if (tx.data === nft.encodeFunctionData('transferFrom',[args.from,args.to,args.tokenId]))
    return {...evidence,action:'transferFrom'};
  return evidence;
}

export async function readUsernameCustody(rpc, name, height, trust) {
  if (!/^[a-z0-9]+$/.test(name)) throw Error('Expected a registered username.');
  const checkpoint = await operatorCheckpoint(rpc, height, trust);
  const head = {number:height, hash:checkpoint.hash};
  const runtime = await verifyRuntime(rpc, head.hash, name);
  const account = BigInt(id(name));
  const records = [];
  for (const kind of ['Transfer','Deposited','Withdrawn']) {
    const transfer = kind === 'Transfer';
    const abi = transfer ? nft : vault;
    const address = transfer ? contracts.registry.address : contracts.vault.address;
    for await (const log of completeFeedLogs(rpc,head,address,abi.getEvent(kind).topicHash,kind,true)) {
      const args = abi.parseLog(log).args;
      if ((transfer ? args.tokenId : args.accountId) === account) records.push({kind,log,args});
    }
  }
  records.sort((a,b) => Number(a.log.blockNumber)-Number(b.log.blockNumber) || Number(a.log.logIndex)-Number(b.log.logIndex));
  let owner = ZeroAddress, epoch = 0n, credit = 0n;
  const history = [];
  for (const {kind,log,args} of records) {
    const entry = {kind,height:log.blockNumber,tx:log.transactionHash};
    if (kind === 'Transfer') {
      if (args.from !== owner) throw Error('NFT ownership history disagrees.');
      if (owner !== args.to) epoch++;
      owner = args.to;
      history.push({...entry,from:args.from,to:owner,epoch:String(epoch),...usernameAction(name,log,args)});
      continue;
    }
    const deposit = kind === 'Deposited';
    const tx = Transaction.from(log.txBytes);
    const method = deposit ? 'deposit' : 'withdraw';
    if (tx.chainId !== 1337n || tx.from !== owner || tx.to !== contracts.vault.address ||
        args.owner !== owner || args.epoch !== epoch || args.amount <= 0n ||
        tx.data !== vault.encodeFunctionData(method,[account,epoch,args.amount]))
      throw Error('Custody event disagrees with the signed owner action.');
    const moves = log.receiptLogs.filter(([emitter,topics]) =>
      emitter === contracts.token.address.toLowerCase() && topics[0] === token.getEvent('Transfer').topicHash);
    if (moves.length !== 1) throw Error('Expected one CAW transfer in the direct custody receipt.');
    const [,topics,data] = moves[0];
    const movement = token.parseLog({topics,data}).args;
    const from = deposit ? owner : contracts.vault.address;
    const to = deposit ? contracts.vault.address : owner;
    if (movement.from !== from || movement.to !== to || movement.amount !== args.amount)
      throw Error('CAW transfer disagrees with the vault payment.');
    credit += deposit ? args.amount : -args.amount;
    if (credit < 0n || credit !== args.credit) throw Error('Vault credit history disagrees.');
    history.push({...entry,from,to,epoch:String(epoch),amount:formatEther(args.amount),credit:formatEther(credit)});
  }
  const current = runtime.authority.registry.username;
  const header = await rpc('eth_getBlockByHash',[head.hash,false]);
  if (header?.hash !== head.hash || header.number !== height) throw Error('Wrong proof header.');
  encodeHeader(header);
  // Layout of the pinned runtimes (solc 0.8.30, OpenZeppelin 5.4.0):
  // vault credits at 0; registry ERC721._owners at 2 and ownershipEpoch at 8.
  async function mappingValues(contract, slots) {
    const storageKeys = slots.map(slot => keccak256(
      AbiCoder.defaultAbiCoder().encode(['uint256','uint256'],[account,slot])));
    const address = contract.address.toLowerCase();
    const proof = await rpc('eth_getProof',[address,storageKeys,{blockHash:head.hash,requireCanonical:true}]);
    const verified = inspectEthereumStateProof(proof,{stateRoot:header.stateRoot,address,storageKeys});
    if (!verified.accountExists || verified.codeHash !== contract.runtimeKeccak256)
      throw Error('Checkpoint proof does not match pinned contract runtime.');
    return verified.storage.map(entry => BigInt(entry.value));
  }
  const [[storedCredit],[storedOwner,storedEpoch]] = await Promise.all([
    mappingValues(contracts.vault,[0]), mappingValues(contracts.registry,[2,8])
  ]);
  if (storedCredit !== credit) throw Error('Checkpoint proof disagrees with reconstructed vault credit.');
  if (storedOwner !== BigInt(owner) || storedEpoch !== epoch)
    throw Error('Checkpoint proof disagrees with reconstructed NFT ownership.');
  if (current.owner !== owner || current.epoch !== String(epoch))
    throw Error('Receiver ownership disagrees with the reconstructed custody history.');
  const last = await rpc('eth_getBlockByNumber',[height,false]);
  if (last?.hash !== head.hash || last.number !== height) throw Error('Checkpoint changed.');
  return {name,checkpoint,owner,epoch:String(epoch),credit:formatEther(credit),history};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [endpoint,name,height,file,allowedSigners,signer] = process.argv.slice(2);
  if (process.argv.length !== 8) throw Error('Usage: RPC USERNAME HEIGHT STATEMENT ALLOWED_SIGNERS SIGNER');
  readUsernameCustody(createLocalRpc(endpoint),name,height,{file,allowedSigners,signer})
    .then(report=>console.log(JSON.stringify(report,null,2)))
    .catch(error=>{console.error(error.message);process.exitCode=1;});
}
