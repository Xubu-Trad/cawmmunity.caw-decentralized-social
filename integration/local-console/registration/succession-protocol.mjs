// Browser + relay. The two approvals sign different operations. A wallet never
// signs a string supplied by the relay. All variable fields have strict formats.
const {getAddress,ZeroAddress,verifyMessage,keccak256,id}=await import(import.meta.url.startsWith('file:')?'ethers':'/ethers.mjs');
export const capacity=250;
export const lifetime=1200;
const matches=(v,re)=>typeof v==='string' && re.test(v);
const hash=v=>matches(v,/^0x[a-f0-9]{64}$/);
const uint=v=>matches(v,/^(0|[1-9]\d{0,77})$/) && BigInt(v)<2n**256n;
const address=v=>typeof v==='string' && v!==ZeroAddress && getAddress(v)===v;
const exact=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).length===keys.split(' ').length && keys.split(' ').every(k=>Object.hasOwn(o,k));
const signature=v=>matches(v,/^0x[0-9a-fA-F]{130}$/);
function check(ok){
  if(!ok)throw Error('The signed handoff could not be verified.');
}
function scope(config){
  check(hash(config.genesis) && config.history?.mode==='participants-v3');
  return ['Local EVM 1337 / '+config.genesis,'Username registry '+getAddress(config.registry),
    'CAW vault '+getAddress(config.actions.funded||config.actions.vault)];
}
export function invitationText(config,{before:b,to,vault,expires}){
  const funded=Boolean(config.actions.funded);
  check(exact(b,'anchor credit epoch name owner'+(funded?' stake directEarned stakingEarned':'')) &&
    (!funded || [b.stake,b.directEarned,b.stakingEarned].every(uint)) && matches(b.name,/^[a-z0-9]{1,1024}$/) &&
    hash(b.anchor) && address(b.owner) && uint(b.credit) && uint(b.epoch) && b.epoch!=='0' &&
    address(to) && to!==b.owner && matches(vault,/^0x[a-f0-9]{844}$/) && matches(expires,/^[1-9]\d{9}$/));
  return ['CAW / Receive a username and encrypted history / '+(funded?'v2':'v1'),...scope(config),
    'Username @'+b.name,'Current owner '+b.owner,'Current epoch '+b.epoch,
    'Test CAW credit in base units '+b.credit,'Review block '+b.anchor,
    ...(funded?['Staked CAW in base units '+b.stake,'Lifetime direct earnings in base units '+b.directEarned,
      'Lifetime staking earnings in base units '+b.stakingEarned,'Earnings are historical totals, not additional credit.']:[]),
    'Receive at '+to,'Next epoch '+(BigInt(b.epoch)+1n),'This browser key '+keccak256(vault),
    'Review by '+new Date(Number(expires)*1000).toISOString(),
    'This invitation does not transfer an NFT or spend CAW.'].join('\n');
}
export function inviteCode(config,invite){
  return id(JSON.stringify([invitationText(config,invite),invite.signature]));
}
export function verifyInvitation(config,invite,{fresh=true}={}){
  check(exact(invite,'before expires signature to vault') && signature(invite.signature));
  const statement=invitationText(config,invite);
  check(verifyMessage(statement,invite.signature)===invite.to);
  const now=Math.floor(Date.now()/1000);
  if(fresh && !(Number(invite.expires)>now && Number(invite.expires)<=now+lifetime))
    throw Error('Request a fresh transfer code from the recipient.');
  return inviteCode(config,invite);
}
export function parcelText(config,{invite,entries}){
  const code=verifyInvitation(config,invite,{fresh:false});
  check(Array.isArray(entries) && entries.length<=capacity);
  const seen=new Set();
  const digest=id(JSON.stringify(entries.map(entry=>{
    check(exact(entry,'id wrapped') && hash(entry.id) && !seen.has(entry.id) &&
      matches(entry.wrapped,/^0x[a-f0-9]{768}$/));
    seen.add(entry.id);
    return [entry.id,entry.wrapped];
  })));
  return ['CAW / Release encrypted inbox snapshot / v1',...scope(config),
    'Username @'+invite.before.name,'Current owner '+invite.before.owner,'Recipient '+invite.to,
    'Recipient device '+keccak256(invite.vault),'Invitation '+code,
    'Saved messages '+entries.length,'Encrypted key list '+digest,
    'Release only after the verified NFT transfer. The transfer needs a separate transaction.'].join('\n');
}
// Time limits apply to new reviews. Previously delivered keys must remain
// verifiable after expiry. The caller separately verifies the on-chain receipt.
export function verifyParcel(config,parcel){
  check(exact(parcel,'entries hash invite signature') && signature(parcel.signature) && hash(parcel.hash));
  check(verifyMessage(parcelText(config,parcel),parcel.signature)===parcel.invite.before.owner);
  return inviteCode(config,parcel.invite);
}
