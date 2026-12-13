import {readFileSync,statSync} from 'node:fs';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {rpc} from './transport.mjs';
import {currentTip,beaconState} from './state.mjs';

async function main(args) {
  const [mode,database,root,file,name]=args;
  if(mode==='beacon' && args.length===3) return beaconState(currentTip(database,root),rpc);
  if(mode!=='funds' || args.length!==5)
    throw Error('account.mjs beacon DATABASE ROOT or funds DATABASE ROOT REVIEWED_RECORD USERNAME');
  const info=statSync(file);
  if(!info.isFile() || info.size>1048576) throw Error('Expected bounded deployment record');
  const record=parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(readFileSync(file)));
  const {readVerifiedFunds}=await import('../../../integration/local-console/registration/verified-funds.mjs');
  return readVerifiedFunds({database,root,record,name});
}
try {
  console.log(JSON.stringify(await main(process.argv.slice(2)),(_,v)=>typeof v==='bigint'?String(v):v,2));
} catch(error) { console.error('No verified state.',error.message); process.exitCode=1; }
