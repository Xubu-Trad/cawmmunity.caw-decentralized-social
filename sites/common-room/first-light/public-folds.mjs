// Read-only check against the public fold=1 contract. Compare structural
// metadata in memory. No sign-in, body text, names or record IDs in output.
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const check=x=>{if(!x)throw Error('Stop. Feed changed, partial response or grouping mismatch.')};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const projection=rows=>rows.map(({id,parent,board})=>({id,parent,board}));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let calls=0;
async function get(args){
  check(++calls<=64);
  if(calls>1)await delay(270);
  const visit=randomUUID();
  const u=new URL('https://cawmmunity.tech/api/flock');
  u.search=new URLSearchParams(args);
  const r=await fetch(u,{method:'GET',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'X-CAW-View':'public','X-CAW-Request':visit}});
  check(r.status===200&&r.headers.get('X-CAW-Request')===visit);
  const v=await r.json();
  check(v.me===null&&v.signedIn===false&&!v.author&&!v.focus&&Array.isArray(v.posts)&&v.posts.length<=25
    &&v.posts.every(p=>pos(p.id)&&!p.removed&&typeof p.board==='string'&&(!args.board||p.board===args.board))
    &&typeof v.more==='boolean'&&(!v.more||v.posts.length===25));
  return v;
}
async function all(filter,sort){
  const query={...filter},items=[];
  let last=sort==='after'?0:Infinity;
  while(true){
    const page=await get(query);
    for(const p of page.posts){
      const value=sort==='latest'?p.latest:p.id;
      check(pos(value)&&(sort==='after'?value>last:value<last));
      last=value;
      items.push(p);
    }
    if(!page.more)return items;
    if(sort==='latest')query.until=items[0].latest;
    query[sort==='after'?'after':'before']=last;
  }
}
function group(items){
  const byId=new Map(),families=new Map();
  for(const row of [...items].reverse()){
    const parent=byId.get(row.parent),attached=parent&&parent.board===row.board;
    const root=attached?parent.root:row.id,depth=attached?parent.depth+1:0;
    check(!byId.has(row.id));
    byId.set(row.id,{root,depth,board:row.board});
    if(!attached)families.set(root,[]);
    families.get(root).push({...row,root,depth});
  }
  return [...families.values()].sort((a,b)=>b.at(-1).id-a.at(-1).id);
}
async function verify(items,filter={}){
  const families=group(items),roots=await all({...filter,fold:1},'latest');
  check(same(projection(families.map(f=>f[0])),projection(roots)));
  let replies=0,threads=0;
  for(const [i,f] of families.entries()){
    const root=roots[i];
    check(root.descendants===f.length-1&&root.latest===f.at(-1).id);
    if(f.length===1)continue;
    const branch=await all({...filter,fold:1,branch:root.id,until:root.latest},'after');
    check(same(f.slice(1),branch.map(({id,parent,board,root,depth})=>({id,parent,board,root,depth}))));
    replies+=branch.length;
    threads++;
  }
  check(replies+roots.length===items.length);
  return {records:items.length,visibleCards:roots.length,replies,withReplies:threads};
}
const rows=projection(await all({},'id'));
const summary=await verify(rows);
const boards=[...new Set(rows.map(p=>p.board))];
for(const board of boards)await verify(rows.filter(p=>p.board===board),{board});
check(same(rows,projection(await all({},'id'))));
console.log(JSON.stringify({utc:new Date().toISOString(),...summary,nonemptyBoards:boards.length,
  duplicateRows:0,omittedRows:0,unchangedWhileReading:true,publicGETs:calls,writes:0}));
