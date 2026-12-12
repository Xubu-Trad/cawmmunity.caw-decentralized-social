// The relay can validate a signed revision without knowing the recovery code.
import {digest} from './dm-protocol.mjs';
const {verifyMessage,keccak256}=await import(import.meta.url.startsWith('file:')?'ethers':'/ethers.mjs');
export const emptyRevision='0x'+'0'.repeat(64);
export const maxBackup=250;
export function recoveryScope(config,who){
  return digest(['CAW / portable DM keys / v1',1337,config.genesis,config.registry,
    config.actions.posts,config.actions.funded||config.actions.vault,who.name,who.owner,who.epoch]);
}
export function revision(config,who,box){
  const {count,previous,iv,body,expires}=box;
  if(!Number.isSafeInteger(count)||count<1||count>maxBackup||!Number.isSafeInteger(expires)||
     typeof previous!=='string'||!/^0x[0-9a-f]{64}$/.test(previous)||
     typeof iv!=='string'||!/^0x[0-9a-f]{24}$/.test(iv)||
     typeof body!=='string'||body.length!==2+count*128+32||!/^0x[0-9a-f]+$/.test(body))
    throw Error('Invalid recovery snapshot.');
  return digest([recoveryScope(config,who),count,previous,iv,keccak256(body),expires]);
}
export function backupText(config,who,box){
  const id=revision(config,who,box);
  return ['CAW / Save encrypted message keys / v1',
    'Replace the recovery snapshot for @'+who.name+' with '+box.count+' messages. No CAW or gas.',
    'Use the new recovery code for this snapshot. Keep it private.',
    'Owner '+who.owner+' / NFT epoch '+who.epoch,
    'Local EVM 1337 / '+config.genesis,'Registry '+config.registry,
    'Snapshot '+id,'Previous '+box.previous,
    'Save by '+new Date(box.expires).toISOString()].join('\n');
}
export function verifyBackup(config,who,box){
  if(!box||Object.keys(box).length!==6||typeof box.signature!=='string'||
    !/^0x[0-9a-fA-F]{130}$/.test(box.signature)||
    verifyMessage(backupText(config,who,box),box.signature)!==who.owner)
    throw Error('Invalid recovery authorization.');
  return revision(config,who,box);
}
