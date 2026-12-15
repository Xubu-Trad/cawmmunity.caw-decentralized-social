// Narrow, offline CAR reader. Two levels of UnixFS at most. It accepts only
// the release profile produced by pack.py. Nothing from the archive is executed.
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const must=(ok,why)=>{if(!ok)throw Error(why);};
const sha=bytes=>createHash('sha256').update(bytes).digest();
const hex=b=>b.toString('hex');
const assets=['entry.js','index.html','vale.webp','wallet.css'];
const chunk=262144;
export function base32(b){
  const alphabet='abcdefghijklmnopqrstuvwxyz234567';
  let output='b',value=0,bits=0;
  for(const byte of b){
    value=(value<<8)|byte;
    bits+=8;
    while(bits>=5){bits-=5;output+=alphabet[(value>>>bits)&31];}
  }
  if(bits)output+=alphabet[(value<<(5-bits))&31];
  return output;
}
function reader(bytes){
  let i=0;
  const take=n=>{
    must(n>=0 && n<=bytes.length-i,'Truncated archive');
    const part=bytes.subarray(i,i+n);
    i+=n;
    return part;
  };
  const number=()=>{
    let total=0;
    for(let at=0;at<28;at+=7){
      const x=take(1)[0];
      total+=(x&127)*2**at;
      if(x<128){must(!at||x>0,'Non-minimal length');return total;}
    }
    throw Error('Size exceeds release profile');
  };
  const next=()=>take(number());
  const key=v=>must(number()===v,'Unexpected protobuf field');
  const end=()=>must(i===bytes.length,'Trailing data');
  return {take,number,key,next,peek:()=>bytes[i],more:()=>i<bytes.length,end};
}
function pb(bytes,named){
  const node=reader(bytes);
  const links=[];
  while(node.peek()===18){
    node.key(18);
    const part=reader(node.next());
    part.key(10);
    const hash=part.next();
    must(hash.length===36,'Link CID');
    let name;
    if(named){
      part.key(18);
      const bytes=part.next();
      name=assets[links.length];
      must(!!name&&bytes.equals(Buffer.from(name)),'Unexpected file name or order');
    }
    part.key(24);
    const size=part.number();
    part.end();
    links.push({hash,name,size});
    must(links.length<32,'Too many links');
  }
  node.key(10);
  const file=reader(node.next());
  node.end();
  file.key(8);file.key(named?1:2);
  let length=0;
  if(named)must(links.length===4,'Directory');
  else{
    file.key(24);
    length=file.number();
    must(length>chunk&&length<=4*1024*1024&&links.length===Math.ceil(length/chunk),'File length');
    for(let j=0;j<links.length;j++){
      file.key(32);
      must(links[j].size===Math.min(chunk,length-j*chunk)&&file.number()===links[j].size,'Chunk length');
    }
  }
  file.end();
  return {links,length};
}

export function unpack(data,expected){
  must(Buffer.isBuffer(data)&&data.length<7*1024*1024&&/^b[a-z2-7]{58}$/.test(expected),'Expected external CIDv1 and bounded CAR');
  const car=reader(data),header=reader(car.next());
  must(hex(header.take(13))==='a265726f6f747381d82a582500','Invalid CAR roots header');
  const root=header.take(36);
  must(base32(root)===expected && root[1]===112,'Independent root mismatch');
  must(hex(header.take(9))==='6776657273696f6e01','Unexpected CAR version');
  header.end();
  const blocks=new Map();
  while(car.more()){
    const section=car.next();
    const cid=section.subarray(0,36),body=section.subarray(36);
    must(cid[0]===1&&[112,85].includes(cid[1])&&cid[2]===18&&cid[3]===32&&
      body.length>0&&body.length<=chunk&&sha(body).equals(cid.subarray(4)),'CID or block mismatch');
    must(!blocks.has(hex(cid)) && (blocks.size>0||cid.equals(root)) && blocks.size<40,'Duplicate, misplaced or excessive blocks');
    blocks.set(hex(cid),body);
  }
  const used=new Set();
  const get=cid=>{
    const key=hex(cid);
    must(blocks.has(key),'Missing block');
    used.add(key);
    return blocks.get(key);
  };
  const result=new Map();
  for(const {hash,name,size} of pb(get(root),true).links){
    const bytes=get(hash);
    if(hash[1]===85){
      must(size===bytes.length,'Raw size');result.set(name,bytes);continue;
    }
    const {links,length}=pb(bytes,false);
    const contents=Buffer.concat(links.map(link=>{
      const chunk=get(link.hash);
      must(link.hash[1]===85&&chunk.length===link.size,'Chunk type or size');
      return chunk;
    }));
    must(contents.length===length&&size===bytes.length+length,'File or cumulative size');
    result.set(name,contents);
  }
  must(used.size===blocks.size,'Unreachable block');
  return result;
}
export function recover(source,cid,target){
  const stat=lstatSync(source);
  must(stat.isFile()&&stat.size<7*1024*1024,'Use a small regular archive');
  const data=readFileSync(source);
  const files=unpack(data,cid);
  const rows={};
  mkdirSync(target,{mode:0o700});
  for(const [name,bytes] of files){
    const path=join(target,name);
    writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
    const copy=readFileSync(path);
    must(copy.equals(bytes),'Recovery write');
    rows[name]=hex(sha(copy));
  }
  return {result:'PASS_WITHIN_SCOPE',root:cid,carSha256:hex(sha(data)),files:rows,network:false};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [source,cid,target,...other]=process.argv.slice(2);
  must(source&&cid&&target&&!other.length,'Usage: node recover.mjs ledger.car EXPECTED_CID NEW_DIRECTORY');
  console.log(JSON.stringify(recover(source,cid,target),null,2));
}
