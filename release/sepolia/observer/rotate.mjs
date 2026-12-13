import {read,rpc,fetchAnchor,lightClient as base} from './transport.mjs';
import {verifyRotation,verifyWitnesses} from './witnesses.mjs';

async function main(args) {
  const [mode,root,s,b]=args;
  if(args.length!==4 || mode!=='--live' || !/^0x[0-9a-f]{64}$/.test(root) ||
     ![s,b].every(x=>/^[1-9][0-9]{0,9}$/.test(x)))
    throw Error('Use --live <trusted beacon root> <beacon slot> <child execution block number>');
  const slot=Number(s), child=Number(b);
  // Consult both witnesses before requesting proof material from Lodestar.
  const witnesses=await fetchAnchor(root,slot,child);
  verifyWitnesses(root,slot,child,witnesses,Math.floor(Date.now()/1000));
  const [bootstrap,update]=await Promise.all([read(base+'bootstrap/'+root),read(base+'finality_update')]);
  const first=Math.floor(slot/8192);
  const count=Math.floor(Number(update.data.signature_slot)/8192)-first;
  if(!Number.isInteger(count)||count<0||count>2) throw Error('Outside supported committee range');
  const transitions=count ? await read(base+'updates?start_period='+first+'&count='+count) : [];
  const hash=update.data.finalized_header.execution_block_hash;
  if(typeof hash!=='string'||!/^0x[0-9a-f]{64}$/.test(hash)) throw Error('Missing execution hash');
  const execution=await rpc('eth_getBlockByHash',[hash,false]);
  const now=Math.floor(Date.now()/1000);
  return {mode:'live',checkedAt:now,...verifyRotation(root,slot,child,{witnesses,bootstrap,update,transitions,execution},now)};
}
try { console.log(JSON.stringify(await main(process.argv.slice(2)),null,2)); }
catch(error) { console.error('No verified result.',error.message); process.exitCode=1; }
