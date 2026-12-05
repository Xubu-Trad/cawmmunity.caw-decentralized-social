import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {formatEther, id, Interface, Transaction, ZeroAddress} from 'ethers';
import {completeFeedLogs} from './complete-feed-logs.mjs';
import {operatorCheckpoint} from './operator-checkpoint.mjs';
import {verifyRuntime} from './verify-runtime.mjs';
import {createLocalRpc} from '../local-rpc.mjs';

const {contracts} = JSON.parse(readFileSync(new URL('./disposable-runtime.json', import.meta.url)));
const nft = new Interface(['event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)']);
const token = new Interface(['event Transfer(address indexed from,address indexed to,uint256 amount)']);
const vault = new Interface([
  ...['Deposited','Withdrawn'].map(n => 'event '+n+'(uint256 indexed accountId,address indexed owner,uint256 amount,uint256 credit,uint256 epoch)'),
  'function deposit(uint256,uint256,uint256)', 'function withdraw(uint256,uint256,uint256)',
  'function credits(uint256) view returns(uint256)'
]);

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
    for await (const log of completeFeedLogs(rpc,head,address,abi.getEvent(kind).topicHash,kind,!transfer)) {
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
      history.push({...entry,from:args.from,to:owner,epoch:String(epoch)});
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
  const value = await rpc('eth_call',[{to:contracts.vault.address,data:vault.encodeFunctionData('credits',[account])},
    {blockHash:head.hash,requireCanonical:true}]);
  if (current.owner !== owner || current.epoch !== String(epoch) || vault.decodeFunctionResult('credits',value)[0] !== credit)
    throw Error('Receiver state disagrees with the reconstructed custody history.');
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
