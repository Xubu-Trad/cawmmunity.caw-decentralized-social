// Test-only Node preload for the separate client process. No packet or
// credential data leaves this process through the two empty marker files.
import {existsSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const directory=process.env.CAW_TEST_POLL_GAP;
const endpoint='http://127.0.0.1:34736/direct/poll';
if(!directory || process.env.CAW_DM_RELAY_PORT!=='34736')throw Error('Separate test relay required');
const original=globalThis.fetch;
const interrupted=new Map();
let resumed=0;
globalThis.fetch=async function(url,options){
  if(url!==endpoint || options?.method!=='POST' || !existsSync(join(directory,'armed')))
    return original(url,options);
  const {ticket,cursor}=JSON.parse(options.body);
  if(!interrupted.has(ticket) && interrupted.size<2){
    interrupted.set(ticket,cursor);
    throw new DOMException('Simulated local poll timeout','TimeoutError');
  }
  const response=await original(url,options);
  if(response.ok && Number.isSafeInteger(cursor) && interrupted.get(ticket)===cursor){
    interrupted.set(ticket,null);
    if(++resumed===2){
      globalThis.fetch=original;
      interrupted.clear();
      writeFileSync(join(directory,'resumed'),'',{flag:'wx'});
    }
  }
  return response;
};
