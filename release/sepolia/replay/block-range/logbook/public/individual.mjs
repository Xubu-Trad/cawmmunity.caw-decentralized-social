// Fixed historical public block only. No input can select an endpoint,
// transaction, name, contract or block. No private trial material is used.
import {mkdirSync,lstatSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {parseBoundedJson} from '../../../../../../public/bounded-json.mjs';
import {read} from '../../../../observer/transport.mjs';
import {need} from '../../state/trie.mjs';
import {input} from '../../state/state.mjs';
import {individual} from '../individual.mjs';
import {endpoints,pin,head,receiptReport} from './check.mjs';

const number='0x'+pin.height.toString(16);
const names=Object.keys(endpoints);
const at=i=>names[i%2];
const get=(dir,key)=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(join(dir,key+'.json'))));
const have=(dir,key)=>lstatSync(join(dir,key+'.json'),{throwIfNoEntry:false})?.isFile();
const put=(dir,key,value)=>writeFileSync(join(dir,key+'.json'),JSON.stringify(value)+'\n',
  {flag:'wx',mode:0o600,flush:true});
async function request(name,method,params){
  const obj=await read(endpoints[name],{jsonrpc:'2.0',id:1,method,params});
  need(obj?.jsonrpc==='2.0'&&obj.id===1&&Object.keys(obj).length===3&&obj.result!=null,'RPC response');
  return obj.result;
}
function headers(dir){
  const pair=names.map(name=>{
    need(get(dir,name+'-chain')==='0xaa36a7','chain');
    const b=head(get(dir,name+'-header'));
    need(b.number===number&&b.hash===pin.hash&&b.transactions?.length===154,'profile');
    return b;
  });
  need(JSON.stringify(pair[0].transactions)===JSON.stringify(pair[1].transactions),'different lookup hints');
  return pair;
}
export async function obtain(dir){
  if(!lstatSync(dir,{throwIfNoEntry:false}))mkdirSync(dir,{mode:0o700});
  const s=lstatSync(dir);
  need(s.isDirectory()&&(s.mode&0o077)===0&&s.uid===process.getuid(),'private directory');
  // Re-acquire the two hash lists on resume. Never use a local file to
  // choose public RPC arguments. A provider sees only its own labels.
  const heads=[];
  for(const name of names){
    const chain=await request(name,'eth_chainId',[]);
    need(chain==='0xaa36a7','chain');
    const b=head(await request(name,'eth_getBlockByNumber',[number,false]));
    need(b.transactions.length===154&&b.hash===pin.hash&&b.number===number,'block');
    heads.push(b);
    if(!have(dir,name+'-chain'))put(dir,name+'-chain',chain);
    if(!have(dir,name+'-header'))put(dir,name+'-header',b);
  }
  const [disk]=headers(dir);
  for(const b of heads)
    need(JSON.stringify(b.transactions)===JSON.stringify(disk.transactions),'changed hints');
  await individual(heads[0],async(key,i)=>{
    const src=at(i),label=src+'-'+i;
    if(have(dir,label))return get(dir,label);
    await pause(750);
    const tx=await request(src,'eth_getTransactionReceipt',[heads[i%2].transactions[i]]);
    need(tx.transactionHash===key&&tx.blockHash===pin.hash&&tx.transactionIndex==='0x'+i.toString(16),'lookup');
    put(dir,label,tx);
    return tx;
  },512);
}

export async function offline(dir,engine){
  const [a,b]=headers(dir);
  const rows=await individual(a,(_key,i)=>get(dir,at(i)+'-'+i),512);
  const left=receiptReport(a,rows,engine),right=receiptReport(b,rows,engine);
  need(JSON.stringify(left)===JSON.stringify(right),'different results');
  let refused=0;
  for(const edit of [
    x=>x.splice(67,1),
    x=>{[x[4],x[5]]=[x[5],x[4]]},
    x=>{x[1].transactionHash=x[2].transactionHash},
    x=>{x[37].blockHash='0x'+'aa'.repeat(32)},
    x=>{x[128].type=x[128].type==='0x0'?'0x2':'0x0'}
  ]){
    const changed=structuredClone(rows);edit(changed);
    try{
      const batch=await individual(a,(_key,i)=>changed[i],512);
      receiptReport(a,batch,engine);
    }catch{refused++;continue}
    throw Error('accepted changed batch');
  }
  return {scope:'PUBLIC_SEPOLIA_RECEIPTS_BY_HASH',height:pin.height,hash:pin.hash,...left,
    lookups:names.map((source,i)=>({source,first:i,stride:2,receipts:77})),
    singleSourceFullRange:false,locallyAlteredCasesRefused:refused,readers:['JavaScript','Geth'],
    consensusFinality:false,transactionAssociation:false,independentFundedCustody:false,communityCAW:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,folder,engine,...rest]=process.argv.slice(2);
    need((mode==='online'||mode==='offline')&&folder&&engine&&!rest.length,'arguments');
    if(mode==='online')await obtain(folder);
    console.log(JSON.stringify(await offline(folder,engine),null,2));
  }catch{
    console.error('INCOMPLETE. Check the pinned public sources, missing responses, private working directory and Go reader.');
    process.exitCode=2;
  }
}
