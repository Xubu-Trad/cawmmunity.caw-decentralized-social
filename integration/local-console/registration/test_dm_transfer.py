"""Exercise a real username transfer with the social test's disposable signer."""


_HANDOFF = r"""
async ({name, recipient}) => {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  check(location.hostname === '127.0.0.1' && typeof window.fixtureRpc === 'function',
        'Requires the local social browser fixture');
  const {Interface, id, getAddress, ZeroAddress} = await import('/ethers.mjs');
  const cfg = await (await fetch('/config', {cache:'no-store'})).json();
  check(cfg.actions && !cfg.readOnly && new URL(cfg.endpoint).hostname === '127.0.0.1',
        'Requires the combined disposable runtime');
  const request = (method, params=[]) => window.ethereum.request({method, params});
  const block = height => request('eth_getBlockByNumber', [height, false]);
  check(await request('eth_chainId') === '0x539' && (await block('0x0')).hash === cfg.genesis,
        'Wrong local EVM');
  const registry = getAddress(cfg.registry), tokenId = id(name);
  const abi = new Interface([
    'function authority(uint256) view returns(address,uint256)',
    'function ownerOf(uint256) view returns(address)',
    'function transferFrom(address,address,uint256)',
    'event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)'
  ]);
  async function readAt(blockHash) {
    const read = async method => {
      const data = abi.encodeFunctionData(method, [tokenId]);
      const raw = await request('eth_call', [{to:registry, data}, {blockHash, requireCanonical:true}]);
      return abi.decodeFunctionResult(method, raw);
    };
    const [[owner, epoch], [erc721Owner]] = await Promise.all([read('authority'), read('ownerOf')]);
    check(owner === erc721Owner && epoch > 0n && Number.isSafeInteger(Number(epoch)),
          'Username authority and ERC-721 ownership disagree');
    return {owner, epoch:Number(epoch)};
  }
  const before = await readAt((await block('latest')).hash);
  if (recipient === null) return before;
  const to = getAddress(recipient), from = getAddress((await request('eth_accounts'))[0]);
  check(window.testSigner?.address === from && before.owner === from && from !== to && to !== ZeroAddress,
        'Expected the current test owner and a different test recipient');
  const data = abi.encodeFunctionData('transferFrom', [from, to, tokenId]);
  const transaction = await request('eth_sendTransaction', [{from, to:registry, data, chainId:'0x539'}]);
  let receipt;
  for (let i=0; i<100 && !receipt; i++) {
    receipt = await request('eth_getTransactionReceipt', [transaction]);
    if (!receipt) await new Promise(resolve => setTimeout(resolve, 100));
  }
  check(receipt?.status === '0x1' && receipt.transactionHash === transaction &&
        getAddress(receipt.from) === from && getAddress(receipt.to) === registry,
        'Transfer did not mine successfully on the registry');
  const {blockHash, blockNumber} = receipt;
  const tx = await request('eth_getTransactionByHash', [transaction]);
  check(tx.hash === transaction && tx.blockHash === blockHash && tx.input === data &&
        getAddress(tx.from) === from && getAddress(tx.to) === registry,
        'Mined transaction differs from the requested handoff');
  const events = receipt.logs.filter(log => getAddress(log.address) === registry &&
      log.topics[0] === abi.getEvent('Transfer').topicHash);
  check(events.length === 1, 'Expected one ERC-721 transfer');
  const event = abi.parseLog(events[0]).args;
  check(event.from === from && event.to === to && event.tokenId === BigInt(tokenId),
        'Incorrect transfer event');
  const after = await readAt(blockHash);
  check(after.owner === to && after.epoch === before.epoch + 1 &&
        (await block(blockNumber)).hash === blockHash, 'Ownership handoff was not confirmed');
  return {name, tokenId, registry, transaction, block:Number(blockNumber), blockHash, before, after};
}
"""


def username_authority(page, name):
    """Read the NFT owner and integer epoch at one canonical local block."""
    return page.evaluate(_HANDOFF, {"name": name, "recipient": None})


def transfer_username(page, name, recipient_address):
    """Transfer from the active owner and return only public receipt evidence."""
    if not recipient_address:
        raise ValueError("Missing username recipient")
    return page.evaluate(_HANDOFF, {"name": name, "recipient": recipient_address})
