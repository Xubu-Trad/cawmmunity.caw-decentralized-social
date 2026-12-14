// Trusted local executables must be provisioned separately from the archive.
// Only the raw SSZ bytes go to each guest. Neither engine sees the other's
// answers, the original authorization, credential material or RPC endpoints.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {requestRoot} from './request.mjs';

const check=ok=>{if(!ok)throw Error('Independent execution failed');};
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pythonScript=fileURLToPath(new URL('./eels/run.py',import.meta.url));

export function accept(output,root){
  check(Buffer.isBuffer(output) && output.length===43 &&
    output.readUInt16LE(41)===0x1501 && output.readBigUInt64LE(33)===11155111n &&
    output[32]===1 && '0x'+output.subarray(0,32).toString('hex')===root);
  return output.toString('hex');
}

export function execute(bytes,{binary,binarySha256,eels}){
  check(Buffer.isBuffer(bytes) && bytes.length>=18 && bytes.length<=16*1048576 &&
    bytes.readUInt16BE(0)===0x1501 && bytes.readBigUInt64LE(10)===11155111n);
  const root=requestRoot(bytes);
  const executable=snapshot(binary,64*1048576);
  check(sha(executable)===binarySha256);
  const dir=mkdtempSync(join(tmpdir(),'caw-engines-'));
  try{
    // Snapshot before launch so that the verified bytes are the executed bytes.
    const path=join(dir,'ethrex');
    writeFileSync(path,executable,{flag:'wx',mode:0o700});
    const options={cwd:dir,input:bytes,timeout:480000,killSignal:'SIGKILL',maxBuffer:8192,
      stdio:['pipe','pipe','pipe'],env:{LANG:'C',LC_ALL:'C',HOME:dir}};
    const approved=accept(execFileSync(path,[],options),root);
    const engines=['Ethrex'];
    if(eels!==undefined){
      check(eels.python && eels.source);
      const env={...options.env,PYTHONPATH:resolve(eels.source),PYTHONNOUSERSITE:'1'};
      const result=execFileSync(resolve(eels.python),['-B','-P',pythonScript],{...options,env});
      check(accept(result,root)===approved);
      engines.push('EELS');
    }
    return {engines,requestRoot:root,validationResult:approved,binarySha256};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
