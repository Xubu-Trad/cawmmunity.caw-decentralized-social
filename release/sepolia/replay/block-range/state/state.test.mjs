import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readState} from './read.mjs';
import {input} from './state.mjs';
import {table,word} from './trie.mjs';

const path=file=>fileURLToPath(new URL(file,import.meta.url));
const first=input(path('example/before.json')),last=input(path('example/after.json'));
const pins=JSON.parse(input(path('example/pins.json')));
const request={name:'mist',point:7,...pins};
const read=(raw=first,p={})=>readState(raw,{...request,...p});
const change=f=>{const row=JSON.parse(first);f(row);return Buffer.from(JSON.stringify(row)+'\n')};
const toggle=s=>s.slice(0,-1)+(s.endsWith('f')?'a':'f');

test('an invented transfer changes owner, keeps earnings and names the original writer',()=>{
  const a=read(),b=read(last,{point:8});
  assert.equal(a.headers,2);assert.equal(b.headers,1);
  assert.equal(a.account.Epoch,'1');assert.equal(b.account.Epoch,'2');
  assert.notEqual(a.account.owner,b.account.owner);
  assert.deepEqual({...b.account,owner:a.account.owner,Epoch:'1'},a.account);
  assert.deepEqual(b.pool,{totalCredit:'40',totalStaked:'5',escrow:'45'});
  const {posts,Credit,Stake,Direct,Rewards,Pending}=b.account;
  assert.deepEqual([Credit,Stake,Direct,Rewards,Pending],['25','3','4','13','4']);
  assert.equal(posts[0].Body,'A light in the valley. 灯');
  assert.equal(posts[0].Writer,a.account.owner);
  assert.equal(posts[0].Epoch,'1');
  assert.equal(b.transactionReplay,false);
  assert.equal(b.operatorIndependenceProved,false);
});
test('another name selected after collection, opposite reward branch',()=>{
  const b=read(last,{point:8,name:'fern'});
  assert.equal(b.account.Credit,'15');
  assert.equal(b.account.Pending,'3');
  assert.equal(b.account.posts,null);
  assert.equal(b.checkedPublications,1);
});
test('short inline siblings, two final nibbles and retained zero',()=>{
  const key='0x'+'ab'.repeat(31)+'0';
  const rows=[[key+'1','0x0'],[key+'a','0x1']];
  const {root}=table(rows);
  assert.notEqual(root,table(rows.slice(1)).root);
  assert.notEqual(root,table([]).root);
  assert.equal(table([]).get(word(0n)),0n);
  assert.throws(()=>table(rows.reverse()),/cell order/);
});
for(const [label,overrides,pattern] of [
  ['missing name',{name:'other'},/owner/],['wrong case',{name:'MIST'},/selection/],
  ['external tip',{tip:toggle(pins.tip)},/header hash/],
  ['missing binding',{binding:undefined},/program pin/],
  ['wrong binding',{binding:toggle(pins.binding)},/program order/],
  ['earlier instead of end',{point:8},/interval/],
  ['truncated interval',{end:7},/interval/],
  ['unpinned point',{point:null},/interval/],
])test('refuse '+label,()=>assert.throws(()=>read(first,overrides),pattern));

for(const [label,fn,pattern] of [
  ['schema',p=>p[0]+='!',/packet/],
  ['extra field',p=>p.push('extra'),/packet/],
  ['changed older header',p=>p[1][0][3]=toggle(p[1][0][3]),/header hash/],
  ['changed later header',p=>p[1][1][0]=toggle(p[1][1][0]),/header hash/],
  ['truncated header',p=>p[1][0].pop(),/Cancun header/],
  ['incorrect position',p=>p[1].reverse(),/header position/],
  ['nonminimal quantity',p=>p[1][0][8]='0x0007',/header quantity/],
  ['wrong code',p=>p[3][0][1]=toggle(p[3][0][1]),/program order/],
  ['changed role order',p=>p[3].reverse(),/program order/],
  ['omitted account node',p=>p[2].pop()],
  ['extra node',p=>{p[2].push('0xc0');p[2].sort()},/unused account/],
  ['mixed state heights',p=>p[2]=JSON.parse(last)[2]],
  ['duplicate node',p=>p[2].unshift(p[2][0]),/account nodes/],
  ['stale owner',p=>p[3][1][2]=JSON.parse(last)[3][1][2],/storage root/],
  ['extra storage word',p=>p[3][2][2].push(p[3][2][2].at(-1)),/cell order/],
  ['changed balance',p=>p[3][0][2][0][1]='0xff',/storage root/],
  ['changed reward or stake',p=>p[3][2][2][0][1]='0xfe',/storage root/],
  ['drop touched zeros',p=>p[3][2][2]=p[3][2][2].filter(r=>r[1]!=='0x0'),/storage root/],
  ['quantity alias',p=>p[3][0][2][0][1]='0x01',/cell quantity/],
  ['lost post',p=>p[4].pop(),/publication count/],
  ['duplicate publication',p=>p[4].push(p[4][0]),/publication count/],
  ['changed post body',p=>p[4][0][2]+='!',/post commitment/],
  ['foreign token',p=>p[4][0][0]=toggle(p[4][0][0]),/post commitment/],
  ['moved to new epoch',p=>p[4][0][1]='2',/post commitment/],
  ['invalid Unicode',p=>p[4][0][2]='\ud800',/post text/],
])test('refuse '+label,()=>assert.throws(()=>read(change(fn)),pattern));
test('unused bytes rejected',()=>assert.throws(()=>read(Buffer.concat([first,Buffer.from(' ')])),/packet/));
test('CLI takes name on stdin and failures expose no account',()=>{
  for(const [name,ok] of [['mist',true],['other',false],['mist\nfern',false]]){
    const p=spawnSync(process.execPath,[path('state.mjs'),path('example/after.json'),'8','8',pins.tip,pins.binding],
      {encoding:'utf8',input:name+'\n',timeout:15000});
    assert.equal(p.status,ok?0:1);
    if(ok)assert.equal(JSON.parse(p.stdout).account.Credit,'25');
    else{assert.equal(p.stdout,'');assert.match(p.stderr,/^INCOMPLETE/);assert.ok(!p.stderr.includes(name))}
  }
});
