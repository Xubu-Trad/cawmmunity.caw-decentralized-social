// Output contains only a public execution block and a fixed sample account.
// A provider's finality label is not independent consensus verification.
import {rpc} from '../../observer/transport.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';

const address='0x000000000000000000000000000000000000dead';
let result;
for(const source of ['panda','publicnode']){
  try{
    const block=await rpc('eth_getBlockByNumber',['finalized',false],source);
    const {number,stateRoot,hash}=verifySepoliaHeader(block,{now:Math.floor(Date.now()/1000),maxAgeSeconds:7200});
    const account=await rpc('eth_getProof',[address,[],{blockHash:hash,requireCanonical:true}],source);
    inspectEthereumStateProof(account,{stateRoot,address,storageKeys:[]});
    result={address,block,account};
    console.error(source,number,hash,'provider-reported finality');
    break;
  }catch{console.error(source,'could not supply a checked block and proof');}
}
if(!result)throw Error('No live observation. Report this check as incomplete.');
console.log(JSON.stringify(result));
