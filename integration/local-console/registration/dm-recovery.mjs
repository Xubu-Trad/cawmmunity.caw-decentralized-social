// Browser only. One new random code per snapshot. Neither that code nor a
// plaintext content key is passed to a wallet or transmitted to the relay.
import {hexlify,toUtf8Bytes} from '/ethers.mjs';
import {bytes,hex,openMessage,wrapKey} from './dm-crypto.mjs';
import {readPage,withRecord,verifiedRecord,commitEnvelopes} from './dm-vault.mjs';
import {emptyRevision,maxBackup,recoveryScope,verifyBackup,backupText} from './dm-recovery-format.mjs';

function requireValid(ok){
  if(!ok)throw Error('Incomplete or unavailable recovery snapshot.');
}
export function newCode(){
  const raw=crypto.getRandomValues(new Uint8Array(32));
  try{return hex(raw).slice(2).match(/.{8}/g).join('-');}
  finally{raw.fill(0);}
}
async function cipher(code,use){
  const value=code.trim().toLowerCase().replace(/[\s-]/g,'');
  requireValid(/^[a-f0-9]{64}$/.test(value));
  const raw=bytes('0x'+value);
  try{return await crypto.subtle.importKey('raw',raw,'AES-GCM',false,[use]);}
  finally{raw.fill(0);}
}
function params({config,who},{iv,previous,count,expires}){
  return {name:'AES-GCM',iv:bytes(iv),tagLength:128,
    additionalData:toUtf8Bytes(JSON.stringify([recoveryScope(config,who),previous,count,expires]))};
}

// Fixed-width pairs keep the code and content keys out of JSON, logs and
// signature prompts. Do not replace a snapshot if even one record is locked.
export async function saveSnapshot(view,code,progress){
  const {config,who,check,relay,request}=view;
  const plain=new Uint8Array(maxBackup*64),seen=new Set();
  let before,previous=emptyRevision;
  try{
    do{
      progress(seen.size);
      const page=await readPage({...view,before});
      if(!before && page.backup)previous=verifyBackup(config,who,page.backup);
      requireValid(seen.size+page.messages.length<=maxBackup);
      for(const item of page.messages){
        view.current();
        const opened=await withRecord(view,item,({id,raw})=>{
          requireValid(!seen.has(id));
          plain.set(bytes(id),seen.size*64);
          plain.set(raw,seen.size*64+32);
          seen.add(id);
          return true;
        });
        requireValid(opened===true);
      }
      before=page.next;
    }while(before!==null);
    requireValid(seen.size>0);
    await check();
    const box={count:seen.size,previous,iv:hex(crypto.getRandomValues(new Uint8Array(12))),expires:Date.now()+60000};
    box.body=hex(await crypto.subtle.encrypt(params(view,box),await cipher(code,'encrypt'),plain.subarray(0,64*box.count)));
    plain.fill(0);
    view.current();
    progress(seen.size,true);
    const text=backupText(config,who,box);
    box.signature=await request('personal_sign',[hexlify(toUtf8Bytes(text)),who.owner]);
    const id=verifyBackup(config,who,box);
    await check();
    const saved=await relay('backup',{name:who.name,box});
    requireValid(saved.id===id);
    await check();
    return box.count;
  }finally{plain.fill(0);}
}

export async function restoreSnapshot(view,code,progress){
  const {config,who,reader,check}=view;
  const first=await readPage(view),box=first.backup;
  verifyBackup(config,who,box);
  const plain=new Uint8Array(await crypto.subtle.decrypt(params(view,box),await cipher(code,'decrypt'),bytes(box.body)));
  try{
    requireValid(plain.length===box.count*64);
    const keys=new Map(),staged=new Map();
    for(let i=0;i<plain.length;i+=64){
      const id=hex(plain.subarray(i,i+32));
      requireValid(!keys.has(id));
      keys.set(id,plain.subarray(i+32,i+64));
    }
    let page=first,visited=0;
    const seen=new Set();
    while(true){
      for(const item of page.messages){
        view.current();
        // Reconstruct the original senders at the signed block. An encrypted
        // snapshot alone never authorizes an unrelated or substituted packet.
        const {id,aad}=await verifiedRecord(view,item);
        requireValid(!seen.has(id));
        seen.add(id);
        const raw=keys.get(id);
        if(!raw)continue;
        await openMessage(raw,aad,item.archive.sealed);
        staged.set(id,await wrapKey(reader.key,aad,raw));
        raw.fill(0);
      }
      if(staged.size===box.count)break;
      visited+=page.messages.length;
      requireValid(page.next!==null && visited<maxBackup);
      progress(staged.size,box.count);
      page=await readPage({...view,before:page.next});
    }
    await check();
    await commitEnvelopes(view,staged,view.current);
    await check();
    return {first,count:staged.size};
  }finally{plain.fill(0);}
}
