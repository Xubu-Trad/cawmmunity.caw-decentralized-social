// Amsterdam 0x1501, EIP-8025. Independently hash the NewPayloadRequest
// consumed by the execution client. Witness contents are outside this root.
// EIP-7916 progressive lists and EIP-7495 progressive containers.
import {createHash} from 'node:crypto';

const check=ok=>{if(!ok)throw Error('Invalid Sepolia stateless input');};
const hash=(a,b)=>createHash('sha256').update(a).update(b).digest();
const zeros=[Buffer.alloc(32)];

function lengthChunk(n){
  const bytes=Buffer.alloc(32);
  bytes.writeBigUInt64LE(BigInt(n));
  return bytes;
}

// The table belongs to the surrounding SSZ scope, never the full input.
function split(bytes,fixed,offsets){
  check(bytes.length>=fixed);
  const starts=offsets.map(pos=>bytes.readUInt32LE(pos));
  check(starts[0]===fixed);
  starts.push(bytes.length);
  return offsets.map((_,i)=>{
    check(starts[i]<=starts[i+1] && starts[i+1]<=bytes.length);
    return bytes.subarray(starts[i],starts[i+1]);
  });
}

function variableList(bytes,limit,maxSize){
  if(!bytes.length)return [];
  check(bytes.length>=4);
  const first=bytes.readUInt32LE(0);
  check(first>0 && first%4===0 && first<=bytes.length && first/4<=limit);
  const items=split(bytes,first,Array.from({length:first/4},(_,i)=>4*i));
  check(items.every(x=>x.length>0 && x.length<=maxSize));
  return items;
}

// Retain the zero hash for each depth to avoid materializing padded leaves.
function tree(count,leaf,depth=Math.ceil(Math.log2(count)),start=0){
  if(start>=count){
    while(zeros.length<=depth)zeros.push(hash(zeros.at(-1),zeros.at(-1)));
    return zeros[depth];
  }
  if(depth===0)return leaf(start);
  return hash(tree(count,leaf,depth-1,start),tree(count,leaf,depth-1,start+2**(depth-1)));
}

// Each successive left subtree holds four times as many chunks.
function progressive(count,leaf,start=0,depth=0){
  if(start>=count)return zeros[0];
  return hash(tree(count,leaf,depth,start),progressive(count,leaf,start+2**depth,depth+2));
}

function fields(roots){
  return hash(progressive(roots.length,i=>roots[i]),lengthChunk(2**roots.length-1));
}

function list(count,leaf){
  return hash(progressive(count,leaf),lengthChunk(count));
}

function chunks(bytes,progressiveBytes=false){
  const count=Math.ceil(bytes.length/32);
  const leaf=i=>{
    const part=bytes.subarray(i*32,i*32+32);
    if(part.length===32)return part;
    const padded=Buffer.alloc(32);
    part.copy(padded);
    return padded;
  };
  if(progressiveBytes)return hash(progressive(count,leaf),lengthChunk(bytes.length));
  return count?tree(count,leaf):zeros[0];
}

// The elements of these lists are ordinary fixed-size SSZ containers.
function records(bytes,widths,limit=65536){
  const width=widths.reduce((a,b)=>a+b,0);
  const count=bytes.length/width;
  check(Number.isInteger(count) && count<=limit);
  return list(count,i=>{
    let cursor=i*width;
    const roots=widths.map(size=>{
      const field=bytes.subarray(cursor,cursor+size);
      cursor+=size;
      return chunks(field);
    });
    return tree(roots.length,j=>roots[j]);
  });
}

function payloadRoot(payload){
  const [extra,transactions,withdrawals,access]=split(payload,540,[436,504,508,528]);
  check(extra.length<=32);
  const tx=variableList(transactions,4096,16*1048576);
  const field=(pos,size=32)=>chunks(payload.subarray(pos,pos+size));
  return fields([
    field(0),field(32,20),field(52),field(84),field(116,256),field(372),
    field(404,8),field(412,8),field(420,8),field(428,8),
    hash(chunks(extra),lengthChunk(extra.length)),field(440),field(472),
    list(tx.length,i=>chunks(tx[i],true)),records(withdrawals,[8,8,20,8],16),
    field(512,8),field(520,8),chunks(access,true),field(532,8)
  ]);
}

export function requestRoot(bytes){
  check(bytes instanceof Uint8Array && bytes.length>=18 && bytes.length<=16*1048576);
  const input=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes);
  check(input.readUInt16BE(0)===0x1501 && input.readBigUInt64LE(10)===11155111n);
  const [request,witness]=split(input.subarray(2),16,[0,4]);
  // Match the archive reader's bounded profile and validate all offsets.
  // Node and code preimages are authenticated by execution, not this digest.
  const [state,codes,headers]=split(witness,12,[0,4,8]);
  variableList(state,65536,1024);
  variableList(codes,8192,65536);
  variableList(headers,256,1024);
  const [payload,hashes,requests]=split(request,44,[0,4,40]);
  const count=hashes.length/32;
  check(Number.isInteger(count) && count<=4096);
  const versions=hash(tree(count,i=>hashes.subarray(i*32,i*32+32),12),lengthChunk(count));
  const sizes=[[48,32,8,96,8],[20,48,8],[20,48,48],[48,32,8,96],[20,48]];
  const actions=split(requests,20,[0,4,8,12,16]).map((b,i)=>records(b,sizes[i]));
  const root=fields([payloadRoot(payload),versions,request.subarray(8,40),fields(actions)]);
  return '0x'+root.toString('hex');
}
