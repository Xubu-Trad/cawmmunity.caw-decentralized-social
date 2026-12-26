// Local comparison only. Never return a spelling, value, pin, record count,
// untrusted exception, or a replacement receipt. The first failed stage
// says where we stopped. It neither diagnoses intent nor proves a cause.
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {one,settings,pin,openParts,rebuild,bytes,encode} from './range-reader.mjs';

export function inspectArchive(load){
  let stage='INDEPENDENT_INPUTS';
  const step=label=>{stage=label};
  const summary=(matched)=>({
    scope:'PRIVATE_DIAGNOSTIC_ONLY',matched,firstIncompleteStep:matched?null:stage,
    selectorRequested:false,receiptCreated:false,recoveryOutput:false,
    independentlyAuthenticated:false,signingEnabled:false,release:false});
  try{
    const {opts,round,outside,receipt,retained,parts}=load();
    step('RETAINED_RECEIPT');
    need(Buffer.isBuffer(receipt)&&receipt.length>0&&receipt.length<=1024&&
      bytes(receipt)===retained,'retained receipt');
    step('ORDINARY_FILES');
    const held=parts();
    const result=rebuild(held,opts,round,outside,step);
    step('ORIGINAL_COMPARISON');
    need(receipt.equals(encode(result.receipt)),'different record');
    return summary(true);
  }catch{return summary(false)}
}

export function diagnose(args){
  return inspectArchive(()=>{
    need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal)&&
      args.length===8,'offline Linux and original inputs');
    const [n,parent,roles,salt,ref,dir,record,prior]=args;
    return {opts:settings(n,parent,roles),round:pin(salt),outside:pin(ref),
      receipt:one(record,1024),retained:pin(prior),parts:()=>openParts(dir)};
  });
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const result=diagnose(process.argv.slice(2));
  console.log(JSON.stringify(result));
  if(!result.matched)process.exitCode=2;
}
