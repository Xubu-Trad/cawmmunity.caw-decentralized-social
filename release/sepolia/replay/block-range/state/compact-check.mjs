// Read-only cost comparison for two proof request strategies. Inputs and
// queries stay local. Never present these counts as a universal minimum.
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {path,hash,word,table,data,mapping,rlp} from './trie.mjs';
import {split} from './pieces.mjs';
import {answer} from './project.mjs';
import {fromTables,fromProofs,fromTrialProofs} from './account.mjs';
import {input} from './state.mjs';
import {start,next,repair} from './plan.mjs';
import {compare} from './compare.mjs';

const folder=fileURLToPath(new URL('../logbook/example/',import.meta.url));
const read=f=>input(join(folder,f));
const encode=v=>Buffer.from(JSON.stringify(v)+'\n');

// An invented one-header accounting fixture. Reuse the existing example's
// four program labels and header format only. Make an all-new state root.
// This is a state-only exercise. There is no matching event log or execution.
export function unbonded({retainZero=false}={}) {
  const [,headers,,original]=JSON.parse(read('after.json'));
  const header=headers.at(-1),name='ash';
  const token=data(hash(Buffer.from(name)),32);
  const roles=original.map(row=>row.slice(0,2));
  const branch=Array.from({length:17},()=>Buffer.alloc(0));
  const cell=(k,n)=>[path(k),'0x'+n.toString(16)];
  const account=i=>mapping(word(BigInt(roles[i][0])),0n);
  const cells=[
    [cell(account(2),790n),cell(account(3),12n)],
    [cell(mapping(token,2n),0x1234n),cell(mapping(token,8n),1n)],
    [cell(mapping(token,1n),790n),cell(mapping(token,3n),42n),
      cell(mapping(token,4n),9n),cell(word(5n),790n)],
    [cell(word(0n),5n)]
  ];
  if(retainZero)cells[2].push(cell(word(6n),0n)); // Legacy trial fixture only.
  const nodes=[];
  const record=node=>{const bytes=rlp(node);nodes.push('0x'+bytes.toString('hex'));return hash(bytes);};
  const accounts=roles.map(([address,program],i)=>{
    const rows=cells[i].sort(([x],[y])=>x<y?-1:x===y?0:1);
    const key=path(data(address,20)).slice(2),index=parseInt(key[0],16);
    assert.equal(branch[index].length,0); // disjoint leading nibbles in this fixture
    const body=rlp([Buffer.of(1),Buffer.alloc(0),data(table(rows).root),data(program)]);
    branch[index]=data(record([Buffer.from('3'+key.slice(1),'hex'),body]));
    return [address,program,rows];
  });
  header[3]=record(branch);
  const tip=hash(rlp(header.map(x=>data(x))));
  const pins={point:12,end:12,tip,name,binding:JSON.parse(read('pins.json')).binding};
  const frame=encode(['caw/local-storage/1',[header],nodes.sort(),accounts,[]]);
  return {frame,pins,roles,headers:[split(frame).headers]};
}

function run(frame,pins,headers,{trial=false}={}){
  const {state}=split(frame);
  const roles=JSON.parse(frame)[3].map(row=>row.slice(0,2));
  const expect=fromTables([...headers,state],pins);
  const receiver=trial?fromTrialProofs:fromProofs;
  const count=q=>q.reduce((n,row)=>n+row.params[1].length,0);
  const options={localTrial:trial};
  const test=compact=>{
    let pending=start(headers,roles,pins,{compact});
    const block=pending[0].params[2].blockHash;
    const slots=[],files=[],asked=new Set();
    let responseBytes=0;
    while(pending.length){
      assert.ok(slots.length<(compact?3:2));
      slots.push(count(pending));
      for(const {params:[addr,keys,selector]} of pending){
        assert.deepEqual(selector,{blockHash:block,requireCanonical:true});
        for(const k of keys){
          const id=addr+'/'+k;
          assert.ok(!asked.has(id));
          asked.add(id);
        }
      }
      const {raw}=answer(frame,pins,pending);
      files.push(raw);
      responseBytes+=raw.length;
      pending=compact||files.length>1?
        repair(headers,roles,files,pins,options):next(headers,roles,files,pins,options);
      if(pending.length)assert.throws(()=>receiver(headers,roles,files,pins),/missing holding path/);
    }
    assert.deepEqual(repair(headers,roles,files,pins,options),[]);
    const v=receiver(headers,roles,files,pins);
    assert.equal(v.checkedSlots,asked.size);
    assert.equal(v.status,'INCOMPLETE_HISTORY');
    for(const key of ['account','pool','walletNonce','walletTokens'])assert.deepEqual(v[key],expect[key]);
    return {slots,unique:asked.size,responseBytes};
  };
  const fast=test(false),compact=test(true);
  assert.equal(fast.slots[0],13);
  assert.equal(compact.slots[0],11);
  const staked=expect.account.Stake!=='0';
  assert.equal(compact.unique,fast.unique-(staked?0:2));
  assert.equal(compact.slots.length,staked?3:1);
  return {point:pins.point,fast,compact};
}

export function check(args){
  const [mode,tip,binding,first,second,headerFile,execution,control]=args;
  const views=[];
  if(mode==='example'){
    assert.equal(args.length,1);
    const empty=unbonded();
    views.push(run(empty.frame,empty.pins,empty.headers));
    const pins=JSON.parse(read('pins.json')),headers=[read('blocks.ndjson')];
    for(const point of [11,12])for(const name of ['mist','fern']){
      views.push(run(read(point===11?'before.json':'after.json'),{...pins,point,name},headers));
    }
  }else{
    assert.equal(mode,'trial');assert.equal(args.length,8);
    const headers=[input(headerFile)];
    for(const point of [97,170]){
      const file=point===97?first:second;
      const ref=compare(file,point,170,tip,binding,execution,control);
      assert.ok(ref.allFieldsAgreed);
      const names=Object.keys(JSON.parse(input(execution)).views.find(row=>row.height===point).names);
      assert.equal(ref.matchedNames,names.length);
      for(const name of names)views.push(run(input(file),{point,end:170,tip,binding,name},headers,{trial:true}));
    }
  }
  return {scope:mode==='example'?'INVENTED_PROOF_COSTS':'LOCAL_TRIAL_PROOF_COSTS',
    views,status:'INCOMPLETE_HISTORY',originalBuilderContacted:false,
    operatorIndependenceProved:false,tipAuthenticationEstablished:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{console.log(JSON.stringify(check(process.argv.slice(2)),null,2));}
  catch{console.error('INCOMPLETE. Check the local captures and point-specific inputs.');process.exitCode=1;}
}
