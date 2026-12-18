// Consolidate ordinary EIP-1186 result objects after verifying every input.
// Keep normal proof and file limits. Never accept retained-zero trial syntax.
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from './trie.mjs';
import {input} from './state.mjs';
import {checkedProofRows} from './account.mjs';

const pathBytes=proof=>proof.reduce((n,s)=>n+(s.length-2)/2,0);
const serialize=x=>Buffer.from(JSON.stringify(x)+'\n');
const padded=k=>'0x'+k.slice(2).padStart(64,'0');

// Group only previously checked material. An extra, invalid duplicate is
// rejected before grouping, even when the earlier proof was valid.
export function combine(headers,roles,raws,pins){
  need(Array.isArray(headers)&&Array.isArray(raws)&&raws.length>0&&
    raws.length+headers.length<=62,'bounded parts');
  const {verified,count}=checkedProofRows(headers,roles,raws,pins);
  const groups=new Map();
  let paths=0;
  for(const row of verified){
    const {address,nonce,balance,codeHash,storageHash,accountProof}=row;
    if(!groups.has(address)){
      groups.set(address,{base:{address,nonce,balance,codeHash,storageHash,accountProof},cells:new Map()});
    }
    const {cells}=groups.get(address);
    for(const {key,value,proof} of row.storageProof){
      const normalized=padded(key);
      paths++;
      if(!cells.has(normalized))cells.set(normalized,{key:normalized,value,proof});
    }
  }
  const lines=[];
  let used=0;
  function emit(record){
    const row=serialize(record);
    need(row.length<=192*1024&&(used+=row.length)<=8388608&&lines.length<512,'bundle size');
    lines.push(row);
  }
  for(const [address] of roles){
    const group=groups.get(address);
    if(!group)continue;
    const {base,cells}=group;
    const bytes=pathBytes(base.accountProof);
    let slots=[],size=bytes;
    for(const k of [...cells.keys()].sort()){
      const entry=cells.get(k),n=pathBytes(entry.proof);
      if(slots.length && (slots.length===16||size+n>65536)){
        emit({...base,storageProof:slots});
        slots=[];size=bytes;
      }
      slots.push(entry);size+=n;
    }
    // A role with a checked account and no storage still has a useful proof.
    emit({...base,storageProof:slots});
  }
  const bytes=Buffer.concat(lines);
  const again=checkedProofRows(headers,roles,[bytes],pins);
  need(again.count===count&&again.verified.length===lines.length,'bundle mismatch');
  return {bytes,summary:{inputRecords:verified.length,outputRecords:lines.length,
    storagePaths:count,duplicatePaths:paths-count,
    inputBytes:raws.reduce((n,b)=>n+b.length,0),outputBytes:bytes.length}};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [p,n,tip,binding,roleFile,...files]=process.argv.slice(2);
    const i=files.indexOf('--');
    need(!process.stdout.isTTY&&[p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v))&&
      i>0&&i<files.length-1&&files.lastIndexOf('--')===i&&files.length<=63,'arguments');
    const roles=parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(input(roleFile)),2048);
    const pins={point:Number(p),end:Number(n),tip,binding};
    function take(paths){
      let budget=0;
      return paths.map(f=>{
        const b=input(f);
        need((budget+=b.length)<=16777216,'byte limit');
        return b;
      });
    }
    const headers=take(files.slice(i+1)),raws=take(files.slice(0,i));
    const {bytes}=combine(headers,roles,raws,pins);
    process.stdout.write(bytes);
  }catch{
    console.error('INCOMPLETE. Check the separate pins, response files and headers. Redirect proofs to a new private file.');
    process.exitCode=1;
  }
}
