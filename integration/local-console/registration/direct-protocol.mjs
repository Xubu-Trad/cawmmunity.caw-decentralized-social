// Chat invitations and NFT authority. This is separate from CAW spending authorizations.
const {Interface,id,verifyMessage,ZeroAddress,keccak256} = await import(import.meta.url.startsWith('file:') ? 'ethers' : '/ethers.mjs');
const abi = new Interface(['function authority(uint256 tokenId) view returns(address owner,uint256 epoch)']);
export const lifetime = 15 * 60 * 1000;
// Leave a small margin at issuance for independent browser and relay clocks.
// The strict 15-minute verification ceiling and signed expiry still apply.
export const invitationDuration = lifetime - 5000;
export const maxMessages = 100;

export async function chatIdentity(request,config,from,to,anchor) {
  if (![from,to].every(name=>typeof name==='string' && /^[a-z0-9]+$/.test(name)) || from===to)
    throw Error('Choose two different registered usernames.');
  const [chain,genesis,head] = await Promise.all([
    request('eth_chainId'),request('eth_getBlockByNumber',['0x0',false]),
    request('eth_getBlockByNumber',['latest',false])
  ]);
  if (chain!=='0x539' || genesis?.hash!==config.genesis || !head?.hash)
    throw Error('Select the matching disposable chain.');
  const {registry}=config;
  const at={blockHash:anchor??head.hash,requireCanonical:true};
  async function authority(name) {
    const data=abi.encodeFunctionData('authority',[id(name)]);
    const value=await request('eth_call',[{to:registry,data},at]);
    const [owner,epoch]=abi.decodeFunctionResult('authority',value);
    if(owner===ZeroAddress || !epoch)throw Error('Unregistered username.');
    return {name,owner,epoch:String(epoch)};
  }
  const [self,peer]=await Promise.all([authority(from),authority(to)]);
  const context={genesis:config.genesis,registry,self,peer};
  if(config.history){
    if(config.history.mode!=='participants-v3')throw Error('Unsupported message storage.');
    context.history=config.history.mode;
  }
  return context;
}

// Both wallets are prompted independently. Neither signs an executable transaction.
export function statement(context,offer) {
  const {self,peer,registry,genesis}=context;
  return [
    ...(context.history?[
      'community.caw / saved direct chat v3',
      'Save messages encrypted for the two participant devices. No CAW or gas.',
      'A participant can share this thread with future owners of the other name.',
      'A working participant device is required for recovery. No relay recovery key.',
      'Device key ID '+keccak256(offer.vault),
      'Message signing key '+offer.signer
    ]:[
      'community.caw / local direct chat v1',
      'Open one live encrypted conversation. No CAW or gas.'
    ]),
    'From @'+self.name+' / '+self.owner+' / NFT epoch '+self.epoch,
    'To @'+peer.name+' / '+peer.owner+' / NFT epoch '+peer.epoch,
    'Chain 1337 / '+genesis,
    'Registry '+registry,
    'Chat public key '+offer.key,
    'Expires '+new Date(offer.expires).toISOString()
  ].join('\n');
}

export function verifyOffer(context,offer) {
  const now=Date.now();
  if (!Number.isSafeInteger(offer?.expires) || offer.expires<=now || offer.expires>now+lifetime)
    throw Error('Chat invitation expired. Start a new chat.');
  verifyHistoricalSignature(context,offer);
}

// For past messages only. Starting or continuing a live session requires expiry checks.
export function verifyHistoricalSignature(context,offer) {
  if (context.history && (context.history!=='participants-v3' || typeof offer.vault!=='string' ||
      !/^0x[0-9a-f]{844}$/.test(offer.vault)))throw Error('Missing signed device key.');
  if (context.history && (typeof offer.signer!=='string' || !/^0x04[0-9a-f]{128}$/.test(offer.signer)))
    throw Error('Missing message signing key.');
  if (!/^0x04[0-9a-f]{128}$/.test(offer.key) || typeof offer.key!=='string' ||
      typeof offer.signature!=='string' || !/^0x[0-9a-fA-F]{130}$/.test(offer.signature) ||
      verifyMessage(statement(context,offer),offer.signature)!==context.self.owner)
    throw Error('The signed invitation does not match current NFT ownership.');
}

export function reversed(context) {
  return {...context,self:context.peer,peer:context.self};
}
