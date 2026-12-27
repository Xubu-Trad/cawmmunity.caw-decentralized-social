// An unsigned, two-stage local workload. The source and observer contribute
// to each stop. The inputs contain no selected name, key, address, program,
// endpoint, file path, method name, balance or caller-supplied transaction.
import {randomBytes} from 'node:crypto';
import {parseBoundedJson} from '../../public/bounded-json.mjs';
import {need,hash,word,data} from '../../release/sepolia/replay/block-range/state/trie.mjs';
import {bytes,encode,digest} from '../../release/sepolia/replay/block-range/logbook/range-reader.mjs';

const domain='caw/local-two-stops/1';
const valid=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&BigInt('0x'+x)>0n;
const label=x=>x==='source'||x==='observer';
const options=['like','recaw'];

function parse(raw,max){
  need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=max,'input bounds');
  return parseBoundedJson(new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(raw),max);
}

// Public randomness for a fictional exercise, never key material. Keep
// inputs between these two parties. A file cannot attest to its creator.
export function contribute(role,choice,prior=null){
  need(label(role)&&options.includes(choice)&&(prior===null||valid(prior)),'contribution');
  return encode([domain,role,prior,choice,randomBytes(32).toString('hex')]);
}

function read(raw,role,prior){
  const row=parse(raw,256);
  need(Array.isArray(row)&&row.length===5&&encode(row).equals(raw)&&
    row[0]===domain&&row[1]===role&&row[2]===prior&&options.includes(row[3])&&valid(row[4]),
    'wrong contribution, role or earlier stop');
  return row;
}

export function inputs(firstSource,firstObserver,extension=null){
  const first=[read(firstSource,'source',null),read(firstObserver,'observer',null)];
  const id=digest([domain,'first',...first]);
  let second=[],later=null;
  if(extension!==null){
    need(Array.isArray(extension)&&extension.length===3&&valid(extension[0]),'earlier commitment');
    const [prior,a,b]=extension;
    second=[read(a,'source',prior),read(b,'observer',prior)];
    later=digest([domain,'last',prior,...second]);
  }
  const cards=first.concat(second);
  const nonces=cards.map(c=>c[4]);
  need(new Set(nonces).size===cards.length&&!nonces.includes(extension?.[0]),'reuse');
  return {id,first:first.map(c=>c[3]),later,second:second.map(c=>c[3]),prior:extension?.[0]??null};
}

// Use the exact four creation hashes from the common holder revision.
// Inputs are the output of the existing offline compiler, never an archive.
const reviewed=[
  ['TestCaw','382dc1bddea13398d205465a9f87f21103776b4f0774a591acc8b7b6cce00ae9'],
  ['CawUsernameRegistration','387bbdff54046a4f05e594f4072d099596b09198a3aa529277927433cc9e9944'],
  ['FundedNames','5f47a4bc99e2c6332ccf043adf3671b556217ccd7eeecc52e54b5663beaf9bc5'],
  ['FundedWallet','9628a99fcdbcee1575c5e5cc466f8ffbfca6f1b2e445604c09332b0d7b5921ef']
];
export function programs(raw){
  const rows=parse(raw,256<<10);
  need(Array.isArray(rows)&&rows.length===4,'four roles');
  return rows.map((row,i)=>{
    const [name,pin]=reviewed[i];
    need(Array.isArray(row)&&row.length===3&&row[0]===name&&row[2]===pin&&
      typeof row[1]==='string'&&row[1].length<=49152&&/^(?:[0-9a-f]{2})+$/.test(row[1]),'program');
    const code=Buffer.from(row[1],'hex');
    need(bytes(code)===pin,'changed compiler output');
    return code;
  });
}

const w=n=>word(BigInt(n));
const padded=a=>Buffer.concat([Buffer.alloc(12),data(a,20)]);
const tokens=n=>w(BigInt(n)*10n**18n);
const join=(...parts)=>Buffer.concat(parts);
const blob=b=>join(w(b.length),b,Buffer.alloc((32-b.length%32)%32));
const call=(sig,...args)=>join(data(hash(Buffer.from(sig)),32).subarray(0,4),...args);
const action=(op,id,epoch,amount,target=w(0),toEpoch=0,body='')=>
  call('execute((uint8,uint256,uint256,uint256,bytes32,uint256,string))',
    w(32),w(op),id,w(epoch),tokens(amount),target,w(toEpoch),w(224),blob(Buffer.from(body)));
const post=(ledger,n,id,epoch,body)=>data(hash(join(w(11155111),padded(ledger),w(n),id,
  w(epoch),data(hash(Buffer.from(body)),32))),32);

export const wrongEpoch=call('Error(string)',w(32),blob(Buffer.from('OWNER_EPOCH')));
export const firstHeight=20;
export const lastHeight=30;

const deriveFrom=(id,tag)=>data(hash(Buffer.from(domain+'/'+id+'/'+tag)),32);
export function candidates(id){
  need(valid(id),'opening choice');
  return [0,1].map(i=>deriveFrom(id,'invented-'+i).toString('hex').slice(0,16));
}

export function workload(plan,code,creation){
  const derive=(tag,id=plan.id)=>deriveFrom(id,tag);
  const actor=(label,late=false)=>'0x'+derive(label,late?plan.later:plan.id).subarray(12).toString('hex');
  const creator=actor('origin');
  const roles=code.map((_,i)=>creation(creator,i));
  const [asset,registry,pool]=roles;
  const args=[Buffer.alloc(0),padded(asset),padded(registry),
    join(w(96),derive('inert domain'),padded(pool),blob(Buffer.alloc(1952)))];
  const accounts=[actor('writer'),actor('reader')];
  const names=candidates(plan.id);
  const ids=names.map(n=>data(hash(Buffer.from(n)),32));
  const parent='0x'+derive('first parent').toString('hex');
  const by=Number(derive('order')[0]&1),other=1-by;
  const calls=[];
  const add=(sender,to,payload,refusal=false)=>calls.push({sender,to,payload,refusal});
  code.forEach((c,i)=>add(creator,null,join(c,args[i])));
  for(let i=0;i<2;i++){
    const a=accounts[i],id=ids[i],n=derive('amounts-'+i);
    const funds=200000+n[0]*100,stake=10000+n[1]*25;
    add(a,asset,call('claim()'));
    add(a,asset,call('approve(address,uint256)',padded(registry),tokens(1000000)));
    add(a,registry,call('register(string)',w(32),blob(Buffer.from(names[i]))));
    add(a,asset,call('approve(address,uint256)',padded(pool),tokens(funds)));
    add(a,pool,action(0,id,1,funds));
    add(a,pool,action(2,id,1,stake));
  }
  const send=(i,op,...args)=>add(accounts[i],pool,action(op,ids[i],...args));
  const write=(i,seq,epoch,text)=>{
    send(i,4,epoch,5000,w(0),0,text);
    return post(pool,seq,ids[i],epoch,text);
  };
  const react=(i,epoch,kind,target,targetEpoch)=>{
    need(options.includes(kind),'reaction');
    const [op,amount]=kind==='like'?[5,2000]:[6,4000];
    send(i,op,epoch,amount,target,targetEpoch);
  };
  const move=(i,label)=>{
    const a=accounts[i],b=actor(label,true);
    add(a,registry,call('transferFrom(address,address,uint256)',padded(a),padded(b),ids[i]));
    accounts[i]=b;
    return a;
  };
  // Let either opening author be the first to transfer. Both authors have
  // staked, published and earned at the earlier independently recorded stop.
  const p=write(by,1,1,'The trail at dusk. '+plan.id.slice(0,8));
  const q=write(other,2,1,'The river crossing. '+plan.id.slice(8,16));
  react(other,1,plan.first[0],p,1);
  react(by,1,plan.first[1],q,1);
  need(calls.length===firstHeight,'first height');
  if(plan.later){
    const old=move(by,'middle');
    react(other,1,plan.first[0]==='like'?'recaw':'like',p,2);
    const r=write(by,3,2,'The lamp is still lit. '+plan.later.slice(0,8));
    move(other,'second');
    react(other,2,plan.second[0],r,2);
    add(old,pool,action(1,ids[by],1,1),true);
    send(other,7,2,30000,ids[by],2);
    const middle=move(by,'final');
    // The second new holder can react to this fresh post after the transfer.
    const s=write(other,4,2,'We kept the directions. '+plan.later.slice(8,16));
    react(by,3,plan.second[1],s,2);
    need(calls.length===lastHeight&&middle!==accounts[by],'last height');
  }
  need(new Set([creator,...roles,...calls.map(c=>c.sender)]).size===5+(plan.later?5:2)&&
    names[0]!==names[1],'distinct people and roles');
  return {parent,roles,calls};
}
