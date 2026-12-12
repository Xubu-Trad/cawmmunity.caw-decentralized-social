// The same envelope is used by the two live participants and the stored inbox.
// A fresh content key per message keeps release independent of past/future keys.
const utf8=new TextEncoder();
const rsa={name:'RSA-OAEP',hash:'SHA-256'};
const bits=3072;
const exponent=new Uint8Array([1,0,1]);

export function hex(input){
  const data=input instanceof Uint8Array?input:new Uint8Array(input);
  return '0x'+Array.from(data,b=>b.toString(16).padStart(2,'0')).join('');
}
export function bytes(value){
  if(typeof value!=='string' || !/^0x(?:[a-f0-9]{2})*$/.test(value))throw Error('Invalid DM bytes.');
  const result=new Uint8Array((value.length-2)/2);
  for(let i=0;i<result.length;i++)result[i]=Number.parseInt(value.slice(2+2*i,4+2*i),16);
  return result;
}
function label(aad){
  if(typeof aad!=='string' || !aad || /[\uD800-\uDFFF]/u.test(aad))throw Error('Missing DM context.');
  return utf8.encode(aad);
}
function validateText(text){
  if(typeof text!=='string' || !text.trim() || Array.from(text).length>420 || /[\uD800-\uDFFF]/u.test(text))
    throw Error('A direct message needs 1 to 420 characters.');
}
function checkRaw(raw){
  if(!(raw instanceof Uint8Array) || raw.length!==32)throw Error('Invalid DM key.');
}
export async function makeReader(){
  const pair=await crypto.subtle.generateKey({...rsa,modulusLength:bits,publicExponent:exponent},false,['encrypt','decrypt']);
  return {key:hex(await crypto.subtle.exportKey('spki',pair.publicKey)),privateKey:pair.privateKey};
}
export async function wrapKey(publicKeyHex,aad,raw){
  checkRaw(raw);
  const key=await crypto.subtle.importKey('spki',bytes(publicKeyHex),rsa,false,['encrypt']);
  if(key.algorithm.modulusLength!==bits || hex(key.algorithm.publicExponent)!==hex(exponent))
    throw Error('Unexpected DM reader key.');
  return hex(await crypto.subtle.encrypt({name:rsa.name,label:label(aad)},key,raw));
}
export async function readKey(privateKey,aad,wrapped){
  const data=bytes(wrapped);
  if(data.length!==bits/8)throw Error('Invalid wrapped DM key.');
  const raw=new Uint8Array(await crypto.subtle.decrypt({name:rsa.name,label:label(aad)},privateKey,data));
  if(raw.length!==32){raw.fill(0);throw Error('Invalid DM key.');}
  return raw;
}

// The caller owns raw and must clear it after wrapping it for the live recipient.
export async function sealMessage(publicKeyHex,aad,text){
  validateText(text);
  const iv=crypto.getRandomValues(new Uint8Array(12)),raw=crypto.getRandomValues(new Uint8Array(32));
  try{
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
    const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:label(aad)},key,utf8.encode(text));
    const wrapped=await wrapKey(publicKeyHex,aad,raw);
    return {sealed:{iv:hex(iv),body:hex(body),wrapped},raw};
  }catch(error){raw.fill(0);throw error;}
}
export async function openMessage(raw,aad,sealed){
  checkRaw(raw);
  const iv=bytes(sealed.iv),body=bytes(sealed.body);
  if(iv.length!==12 || body.length<17 || body.length>420*4+16)throw Error('Invalid DM envelope.');
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const opened=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:label(aad)},key,body);
  const message=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(opened);
  validateText(message);
  return message;
}
