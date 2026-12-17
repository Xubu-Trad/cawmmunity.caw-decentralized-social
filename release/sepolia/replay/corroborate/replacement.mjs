// Explicitly select a different execution data source on one or more new
// observations. The advance, window and retained CLIs keep their old policy.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {windowProof,retainedWindows} from './window.mjs';

export async function replaceRoute([first,operation,...args]){
  assert(typeof first==='string'&&/^[2-5]$/.test(first),'first replacement checkpoint must be 2 to 5');
  assert(['--online','current','verify','retained-current','retained-verify'].includes(operation),'mode');
  const retained=operation.startsWith('retained-');
  const check=retained?retainedWindows:windowProof;
  const result=await check([operation.replace(/^retained-/,''),...args],Number(first));
  return {...result,firstReplacement:Number(first)};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  replaceRoute(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{
    console.error('INCOMPLETE. '+String(e.message).split('\n')[0].slice(0,145));
    process.exitCode=1;
  });
}
