// Offline JSON-RPC request generator only. No network, credentials, signing,
// wallet or public schedule. Slot requests are sensitive and may reveal a
// guessable name. Use them only with a suitable archive or private local node.
import {pathToFileURL} from 'node:url';
import {checkpoint,verifiedPaths,gaps} from './account.mjs';
import {verifyRoles,rewardKeys} from './read.mjs';
import {input,selection} from './state.mjs';
import {word,mapping,hash,data,need,rlp} from './trie.mjs';

function requests(roles,keys,headers,firstId){
  const blockHash=hash(rlp(headers[0].map(v=>data(v))));
  const rows=[];
  for(const [i,slots] of keys.entries()){
    const unique=[...new Set(slots.map(b=>'0x'+b.toString('hex')))];
    for(let k=0;k<unique.length;k+=16){
      rows.push({jsonrpc:'2.0',id:firstId+rows.length,method:'eth_getProof',
        params:[roles[i][0],unique.slice(k,k+16),{blockHash,requireCanonical:true}]});
    }
  }
  return rows;
}
function tokenFor(name){
  need(typeof name==='string'&&/^[a-z0-9]{1,64}$/.test(name),'selection');
  return data(hash(Buffer.from(name)),32);
}
export function start(headers,roles,pins,{compact=false}={}){
  verifyRoles(roles,pins.binding);
  const {from}=checkpoint(headers,pins);
  need(!from.copies.length,'headers only');
  return requests(roles,baseKeys(roles,tokenFor(pins.name),compact),from.headers,1);
}
// The default front-loads depth and index. A compact start defers both
// until a proven stake calls for the reward tree. Never infer a zero.
function baseKeys(roles,token,compact){
  const account=compact?[1n,2n,3n,4n]:[1n,2n,3n,4n,8n];
  const totals=compact?[5n,6n]:[5n,6n,10n];
  return [
    [mapping(word(BigInt(roles[2][0])),0n),mapping(word(BigInt(roles[3][0])),0n)],
    [mapping(token,2n),mapping(token,8n)],
    account.map(i=>mapping(token,i)).concat(totals.map(word)),
    [word(0n)]
  ];
}
export function next(headers,roles,responses,pins,{localTrial=false}={}){
  const {access,from}=verifiedPaths(headers,roles,responses,pins,localTrial);
  const token=tokenFor(pins.name);
  // The fast two-round interface still needs metadata for a positive
  // stake. Without it, use repair to obtain the missing paths first.
  for(const [i,keys] of baseKeys(roles,token,true).entries())for(const slot of keys)access[i](slot);
  return requests(roles,route(access,token),from.headers,5);
}
function route(access,token,needMetadata){
  const owner=access[1](mapping(token,2n));
  need(owner>0n&&owner<1n<<160n&&access[1](mapping(token,8n))>0n,'unregistered');
  const pool=access[2];
  if(!pool(mapping(token,2n)))return [[],[],[],[]];
  if(needMetadata){
    const meta=[[],[],[mapping(token,8n),word(10n)],[]];
    if(needMetadata(meta))return meta;
  }
  const {nodes,leaf}=rewardKeys(pool(word(10n)),pool(mapping(token,8n)));
  const keys=nodes.flatMap(n=>[n.parent,n.remainder,n.left]).concat([leaf]);
  return [[],[],keys,[]];
}
export function repair(headers,roles,responses,pins,{localTrial=false}={}){
  verifyRoles(roles,pins.binding);
  const token=tokenFor(pins.name);
  // A repair starts with authenticated principal data only. Do not request
  // reward slots for a proven zero, even if a fast start included them.
  let metadata=false;
  const gap=gaps(headers,roles,responses,pins,localTrial,baseKeys(roles,token,true),
    (access,missing)=>route(access,token,meta=>{
      metadata=missing(meta)[2].length>0;
      return metadata;
    }));
  return requests(roles,gap.keys,gap.headers,gap.second?(metadata?5:6):1);
}
// Plan every ID in the verified receipt book. No name, cursor or preferred
// profile as input. After a partial response, repeat with all retained files.
// The first pass uses the claimed stake only as a request-size hint. There is
// no reward path until the state independently proves that stake.
export function inventoryRequests(headers,roles,responses,pins,records,{localTrial=false}={}){
  verifyRoles(roles,pins.binding);
  need(records instanceof Map && records.size>0 && records.size*6+5<=1024,'inventory size');
  const ids=[...records.keys()].sort();
  const groups=roles.map(()=>new Map());
  let count=0;
  function add(keys){
    const unique=roles.map(()=>[]);
    for(const [i,slots] of keys.entries())for(const slot of slots){
      const k=slot.toString('hex');
      if(!groups[i].has(k)){
        need(++count<=1024,'inventory bound');
        groups[i].set(k,slot);
        unique[i].push(slot);
      }
    }
    return unique;
  }
  for(const id of ids){
    const row=records.get(id);
    need(row.tokenId===id&&typeof row.Stake==='string'&&/^(0|[1-9][0-9]{0,77})$/.test(row.Stake),'record');
    add(baseKeys(roles,data(id,32),row.Stake==='0'));
  }
  const initial=groups.map(m=>[...m.values()]);
  const gap=gaps(headers,roles,responses,pins,localTrial,initial,access=>{
    const more=roles.map(()=>[]);
    for(const id of ids){
      const token=data(id,32);
      need(String(access[2](mapping(token,2n)))===records.get(id).Stake,'stake mismatch');
      for(const [i,keys] of add(route(access,token)).entries())more[i].push(...keys);
    }
    return more;
  });
  return requests(roles,gap.keys,gap.headers,gap.second?101:1);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,p,n,tip,binding,manifest,...files]=process.argv.slice(2);
    need(['start','compact','next','trial-next','repair','trial-repair'].includes(mode)&&[p,n].every(s=>/^[1-9][0-9]{0,3}$/.test(s))&&
      manifest&&files.length>0&&files.length<=64,'arguments');
    const bytes=input(manifest);
    need(bytes.length<=2048,'roles');
    const roles=JSON.parse(bytes.toString('utf8'));
    const pins={point:Number(p),end:Number(n),tip,binding,name:selection()};
    function* read(paths){for(const file of paths)yield input(file);}
    const i=files.indexOf('--');
    let query;
    if(mode==='start'||mode==='compact'){
      need(i===-1,'argument split');
      query=start(read(files),roles,pins,{compact:mode==='compact'});
    }else{
      need(i>0&&i<files.length-1&&files.lastIndexOf('--')===i,'argument split');
      const plan=mode.endsWith('repair')?repair:next;
      query=plan(read(files.slice(i+1)),roles,read(files.slice(0,i)),pins,{localTrial:mode.startsWith('trial-')});
    }
    if(query.length)process.stdout.write(query.map(q=>JSON.stringify(q)+'\n').join(''));
    else console.error('No additional paths requested. Run account.mjs to verify the holdings.');
  }catch{
    console.error('INCOMPLETE. Check the external pins, role order, requested height and first replies.');
    process.exitCode=1;
  }
}
