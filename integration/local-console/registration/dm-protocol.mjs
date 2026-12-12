// Shared browser/relay wire format. Private device keys never enter these statements.
import {bytes,hex} from './dm-crypto.mjs';
import {reversed,statement,verifyHistoricalSignature,maxMessages} from './direct-protocol.mjs';
const {Interface,id,ZeroAddress,keccak256}=await import(import.meta.url.startsWith('file:')?'ethers':'/ethers.mjs');
const abi=new Interface(['function authority(uint256) view returns(address,uint256)','function ownerOf(uint256) view returns(address)']);
const curve={name:'ECDSA',namedCurve:'P-256'};
const signSpec={name:'ECDSA',hash:'SHA-256'};
const utf8=new TextEncoder();
export const digest=value=>id(JSON.stringify(value));
const hash=value=>typeof value==='string' && /^0x[0-9a-f]{64}$/.test(value);
export const sameOwner=(a,b)=>a.name===b.name && a.owner===b.owner && a.epoch===b.epoch;

export async function mailboxOwner(request,config,name){
  if(typeof name!=='string' || !/^[a-z0-9]{1,1024}$/.test(name))throw Error('Select a username.');
  const [chain,genesis,head]=await Promise.all([
    request('eth_chainId',[]),request('eth_getBlockByNumber',['0x0',false]),request('eth_getBlockByNumber',['latest',false])
  ]);
  if(chain!=='0x539'||genesis?.hash!==config.genesis||!hash(head?.hash))throw Error('Unexpected local chain.');
  async function read(method){
    const data=abi.encodeFunctionData(method,[id(name)]);
    const value=await request('eth_call',[{to:config.registry,data},{blockHash:head.hash,requireCanonical:true}]);
    return abi.decodeFunctionResult(method,value);
  }
  const [[owner,epoch],[tokenOwner]]=await Promise.all([read('authority'),read('ownerOf')]);
  if(owner!==tokenOwner || owner===ZeroAddress || epoch<=0n)throw Error('No active owner.');
  return {name,owner,epoch:String(epoch)};
}

export function unlockText(config,who,{challenge,expires,before,reader,shareWith},now=Date.now()){
  if(!hash(challenge)||!Number.isSafeInteger(expires)||!Number.isFinite(now)||expires<=now||expires>now+65000 ||
    (before!==undefined && (!Number.isSafeInteger(before)||before<1)))throw Error('Invalid request for history.');
  if(shareWith!==undefined && (!shareWith || typeof shareWith.name!=='string' ||
     !/^[a-z0-9]{1,1024}$/.test(shareWith.name) || shareWith.name===who.name ||
     typeof shareWith.owner!=='string' || !/^0x[0-9a-fA-F]{40}$/.test(shareWith.owner) ||
     typeof shareWith.epoch!=='string' || !/^[1-9][0-9]{0,77}$/.test(shareWith.epoch) || !hash(shareWith.device)))
    throw Error('Invalid sharing destination.');
  return [
    'community.caw / unlock saved messages v3',
    'Read one page of @'+who.name+' history in this browser. No CAW or gas.',
    ...(shareWith?[
      'Share this conversation only, up to 50 messages. Sharing cannot be undone.',
      'Recipient @'+shareWith.name+' / '+shareWith.owner+' / NFT epoch '+shareWith.epoch,
      'Recipient device '+shareWith.device
    ]:[]),
    'Owner '+who.owner+' / NFT epoch '+who.epoch,
    'Chain 1337 / '+config.genesis,
    'Registry '+config.registry,
    'Reader key ID '+keccak256(reader),
    'Before '+(before??'latest'),
    'Challenge '+challenge,
    'Expires '+new Date(expires).toISOString()
  ].join('\n');
}

export async function messageSigner(){
  const pair=await crypto.subtle.generateKey(curve,false,['sign','verify']);
  return {publicKey:hex(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:pair.privateKey};
}

export function binding(context,offer,other,seq,anchor){
  if(!hash(anchor)||context.history!=='participants-v3' || !Number.isSafeInteger(seq)||seq<1||seq>maxMessages)
    throw Error('Invalid saved message context.');
  return JSON.stringify(['community.caw / saved message v3',anchor,seq,
    statement(context,offer),offer.signature,
    statement(reversed(context),other),other.signature]);
}

function signedBytes(aad,sealed){
  return utf8.encode(JSON.stringify([aad,sealed.iv,sealed.body,sealed.wrapped,sealed.peerWrapped]));
}
export async function signPacket(key,aad,sealed){
  return hex(await crypto.subtle.sign(signSpec,key,signedBytes(aad,sealed)));
}
export async function authenticate(context,offer,other,seq,{anchor,sealed,sig}){
  verifyHistoricalSignature(context,offer);
  verifyHistoricalSignature(reversed(context),other);
  const aad=binding(context,offer,other,seq,anchor);
  if(!/^0x[0-9a-f]{24}$/.test(sealed.iv) ||
     !/^0x(?:[0-9a-f]{2}){17,1696}$/.test(sealed.body) ||
     ![sealed.wrapped,sealed.peerWrapped].every(w=>typeof w==='string' && /^0x[0-9a-f]{768}$/.test(w)) || !/^0x[0-9a-f]{128}$/.test(sig))
    throw Error('Invalid encrypted message.');
  const pub=await crypto.subtle.importKey('raw',bytes(offer.signer),curve,false,['verify']);
  if(!await crypto.subtle.verify(signSpec,pub,bytes(sig),signedBytes(aad,sealed)))
    throw Error('Message signature mismatch.');
  return aad;
}

// A handoff covers one original packet and a different pair of signed invitations.
// Reconstruct their context at the grant block independently of the message block.
function grantBytes(context,offer,other,id,{anchor,wrapped}){
  if(context.history!=='participants-v3' || !hash(id) || !hash(anchor) ||
     typeof wrapped!=='string' || !/^0x[0-9a-f]{768}$/.test(wrapped))
    throw Error('Invalid history share.');
  return utf8.encode(JSON.stringify(['community.caw / share message v3',id,anchor,wrapped,
    statement(context,offer),offer.signature,statement(reversed(context),other),other.signature]));
}
export async function signGrant(key,context,offer,other,id,grant){
  return hex(await crypto.subtle.sign(signSpec,key,grantBytes(context,offer,other,id,grant)));
}
export async function authenticateGrant(context,offer,other,id,grant){
  verifyHistoricalSignature(context,offer);
  verifyHistoricalSignature(reversed(context),other);
  if(typeof grant.sig!=='string' || !/^0x[0-9a-f]{128}$/.test(grant.sig))throw Error('Invalid history signature.');
  const pub=await crypto.subtle.importKey('raw',bytes(offer.signer),curve,false,['verify']);
  if(!await crypto.subtle.verify(signSpec,pub,bytes(grant.sig),grantBytes(context,offer,other,id,grant)))
    throw Error('History signature mismatch.');
}
