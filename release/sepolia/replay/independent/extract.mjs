// Two exact, digest-pinned .tar.zst inputs only. This is not a general
// tar reader. No filename or destination is ever taken from the archive.
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {createZstdDecompress} from 'node:zlib';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fixtures} from './fixtures.mjs';
import {snapshot} from './acquire.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const check=ok=>{if(!ok)throw Error('Incomplete batch');};

export async function extract(block,path,destination){
  check(Object.hasOwn(fixtures,block));
  return extractMember(block,path,destination,fixtures[block]);
}

// Additional fixed vectors may opt in with independently reviewed byte pins.
// Existing CLI and reference list remain restricted to the original pair.
export async function extractMember(block,path,destination,pin){
  check(/^[1-9][0-9]{0,11}$/.test(String(block)) && /^0x[0-9a-f]{64}$/.test(pin.hash) &&
    Number.isSafeInteger(pin.length) && pin.length>0 && pin.length<=90000000 &&
    Number.isSafeInteger(pin.bytes) && pin.bytes>0 && pin.bytes<=20*1048576 &&
    [pin.sha256,pin.digest].every(x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x)));
  const bytes=snapshot(path,pin.length);
  check(bytes.length===pin.length && sha(bytes)===pin.sha256);
  const name='blockchain_tests_engine/'+String(Math.floor(block/1000)).padStart(6,'0')+
    '/'+block+'-'+pin.hash.slice(2)+'.json';
  const stream=createZstdDecompress({chunkSize:256*1024});
  let total=0,head=Buffer.alloc(0),skip=0,take=0,member,offset=0;
  stream.end(bytes);
  for await(const chunk of stream){
    total+=chunk.length;
    check(total<=2**31);
    let pos=0;
    while(pos<chunk.length){
      if(take){
        const n=Math.min(take,chunk.length-pos);
        chunk.copy(member,offset,pos,pos+n);
        pos+=n;
        offset+=n;
        take-=n;
        if(!take){
          check(sha(member)===pin.digest);
          writeFileSync(destination,member,{mode:0o600,flag:'wx'});
          return {block,sha256:pin.digest,batchSha256:pin.sha256};
        }
      }else if(skip){
        const n=Math.min(skip,chunk.length-pos);
        pos+=n;
        skip-=n;
      }else{
        // Both reviewed GNU batches use a LongLink record followed by one
        // regular file. The digest above binds padding, order and metadata.
        const end=Math.min(chunk.length,pos+1536-head.length);
        head=Buffer.concat([head,chunk.subarray(pos,end)]);
        pos=end;
        if(head.length!==1536)continue;
        check(head[156]===76 && [0,48].includes(head[1180]));
        const size=parseInt(head.toString('ascii',1148,1159),8);
        check(Number.isSafeInteger(size) && size>0);
        if(head.toString('ascii',512,1024).split('\0')[0]===name){
          check(size===pin.bytes);
          member=Buffer.alloc(size);
          take=size;
        }else skip=Math.ceil(size/512)*512;
        head=Buffer.alloc(0);
      }
    }
  }
  throw Error('Missing member');
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    check(args.length===3);
    console.log(JSON.stringify(await extract(...args)));
  }catch{
    console.error('INCOMPLETE. Use a pinned height, matching archive and new output filename.');
    process.exitCode=1;
  }
}
