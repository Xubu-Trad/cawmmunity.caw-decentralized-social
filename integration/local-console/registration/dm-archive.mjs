// A .caw file is an encrypted copy of the original signed handoff, never a
// device-key export. Unlocking requires the receiving browser and local chain.
import {hexlify,keccak256,verifyMessage,toUtf8Bytes} from '/ethers.mjs';
import {bytes,hex,wrapKey,readKey} from './dm-crypto.mjs';
import {checkSnapshot} from './succession-confirm.mjs';
import {verifyParcel} from './succession-protocol.mjs';
import {bindInheritance,readPage,withRecord} from './dm-vault.mjs';

const magic=toUtf8Bytes('CAW-DM01');
const limit=4*1024*1024,ivSize=12,wrapSize=384;
const start=magic.length+ivSize+wrapSize;
const random=n=>crypto.getRandomValues(new Uint8Array(n));
function requireValid(ok){
  if(!ok)throw Error('Invalid or unavailable history file.');
}
function scope({config,who,reader}){
  return JSON.stringify(['CAW / inherited file / v1',config.genesis,config.registry,
    config.actions.funded||config.actions.vault,who.name,who.owner,who.epoch,keccak256(reader.key)]);
}
function algorithm(aad,iv){
  return {name:'AES-GCM',iv,additionalData:toUtf8Bytes(aad),tagLength:128};
}
const aes=(raw,use)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,[use]);

// Only the original packets go in the file. Exclude live chat tickets, raw
// keys, decrypted text, grants and unrelated conversations.
function packet({context:{self,peer},offer,other,seq,archive,storedAt}){
  return {from:self.name,to:peer.name,offer,other,seq,archive,storedAt};
}
export async function exportArchive(view,parcel,progress){
  const packets=new Map();
  const collect=(v,item,visit)=>withRecord(v,item,async record=>{
    await visit(record);
    packets.set(record.id,packet(item));
  });
  await checkSnapshot(view,parcel,readPage,collect,progress);
  const records=parcel.entries.map(({id})=>packets.get(id));
  const payload=toUtf8Bytes(JSON.stringify({parcel,records}));
  requireValid(payload.length+start+16<=limit);
  const aad=scope(view),raw=random(32),iv=random(ivSize);
  try{
    const wrapped=bytes(await wrapKey(view.reader.key,aad,raw));
    const ciphertext=await crypto.subtle.encrypt(algorithm(aad,iv),await aes(raw,'encrypt'),payload);
    await view.check();
    return new Blob([magic,iv,wrapped,ciphertext],{type:'application/octet-stream'});
  }finally{raw.fill(0);payload.fill(0);}
}

async function unpack(view,data){
  const iv=data.subarray(magic.length,magic.length+ivSize);
  const wrapped=hex(data.subarray(magic.length+ivSize,start));
  const aad=scope(view);
  const raw=await readKey(view.reader.privateKey,aad,wrapped);
  try{
    const plain=new Uint8Array(await crypto.subtle.decrypt(algorithm(aad,iv),await aes(raw,'decrypt'),data.subarray(start)));
    try{
      const text=new TextDecoder('utf-8',{fatal:true}).decode(plain);
      const value=JSON.parse(text);
      requireValid(JSON.stringify(value)===text);
      return value;
    }finally{plain.fill(0);}
  }finally{raw.fill(0);}
}

export async function openArchive(view,file,visit){
  requireValid(file?.size>start+16 && file.size<=limit);
  const data=new Uint8Array(await file.arrayBuffer());
  requireValid(data.length===file.size && magic.every((b,i)=>b===data[i]));
  await view.check();
  const {who,config,reader}=view;
  const prompt=['CAW / Open local history file / v1','Read the inherited snapshot on this device. No transaction or CAW fee.',
    'Username @'+who.name+' / NFT epoch '+who.epoch,'Owner '+who.owner,
    'Local EVM 1337 / '+config.genesis,'Registry '+config.registry,'Device '+keccak256(reader.key),
    'File '+keccak256(data),'Request '+hex(random(32))].join('\n');
  const sig=await view.request('personal_sign',[hexlify(toUtf8Bytes(prompt)),who.owner]);
  requireValid(verifyMessage(prompt,sig)===who.owner);
  await view.check();
  const {parcel,records}=await unpack(view,data);
  verifyParcel(config,parcel);
  requireValid(Array.isArray(records) && records.length===parcel.entries.length);
  const items=records.map(({from,to,offer,other,seq,archive,storedAt})=>{
    requireValid(typeof from==='string' && typeof to==='string' &&
      Number.isSafeInteger(storedAt) && storedAt>0 && storedAt<=8640000000000000);
    return {context:{self:{name:from},peer:{name:to}},offer,other,seq,archive,storedAt};
  });
  await bindInheritance(view,parcel,items);
  for(const [index,item] of items.entries()){
    const ok=await withRecord(view,item,record=>{
      const author=record.mine?record.original.self:record.original.peer;
      requireValid(record.id===parcel.entries[index].id && author.name===who.name &&
        BigInt(author.epoch)<BigInt(who.epoch));
      visit(record,item.storedAt);
      return true;
    });
    requireValid(ok===true);
  }
  await view.check();
  return items.length;
}
