// Compact immutable build inputs. No data from requests, attachments or D1
// is ever encoded or decoded here. Two printable characters carry 13 bits.
// Distinct from compression of image pixels. Byte equality is a build invariant.
import assert from 'node:assert/strict';

export function packBytes(bytes) {
  const alphabet=[];
  for(let n=33;n<=126;n++)if(n!==34&&n!==92&&n!==96)alphabet.push(n);
  const packed=new Uint8Array(Math.ceil(bytes.length*8/13)*2);
  let word=0,bits=0,offset=0;
  function pair(v){
    packed[offset++]=alphabet[v%91];
    packed[offset++]=alphabet[Math.floor(v/91)];
  }
  for(const byte of bytes){
    word|=byte<<bits;
    bits+=8;
    if(bits>=13){
      pair(word&8191);
      word>>>=13;
      bits-=13;
    }
  }
  if(bits)pair(word);
  return Buffer.from(packed).toString('ascii');
}

// This function alone also runs on the host, once per requested asset. HEAD
// responses use no decoder. Validate bounds before allocating the output.
export function unpackArt(text,length) {
  if(!Number.isSafeInteger(length)||length<0||length>2*1024*1024||
      typeof text!=='string'||text.length!==Math.ceil(length*8/13)*2)
    throw Error('Artwork length mismatch');
  const index=new Int16Array(128).fill(-1);
  let i=0;
  for(let n=33;n<=126;n++)if(n!==34&&n!==92&&n!==96)index[n]=i++;
  const bytes=new Uint8Array(length);
  let word=0,bits=0,out=0;
  for(let k=0;k<text.length;k+=2){
    const low=index[text.charCodeAt(k)],high=index[text.charCodeAt(k+1)];
    const value=low+91*high;
    if(!(low>=0&&high>=0&&value<=8191))throw Error('Artwork character mismatch');
    word|=value<<bits;
    bits+=13;
    while(bits>=8&&out<length){
      bytes[out++]=word&255;
      word>>>=8;
      bits-=8;
    }
  }
  if(word!==0||out!==length)throw Error('Artwork padding mismatch');
  return bytes;
}

export function packWorker(original) {
  let source=original.toString();
  function change(from,to){
    assert.equal(source.split(from).length,2,'Review packaging near '+from);
    source=source.replace(from,()=>to);
  }
  const start='const packed=entries.map(([name,[type,raw]])=>{';
  change(start,[packBytes.toString(),unpackArt.toString(),start,
    "  if(type==='image/webp'){",
    "    const bytes=Buffer.from(raw,'base64'),packed=packBytes(bytes);",
    "    if(!bytes.equals(unpackArt(packed,bytes.length)))throw Error('Art mismatch '+name);",
    "    return [name,[type,packed,2,bytes.length]];",
    "  }"
  ].join('\n'));
  const at='const files = new Map(';
  change(at, '$'+'{unpackArt.toString()}\n'+at);
  const read='    const binary = atob(base64);';
  change(read,"    if(zipped===2)return new Response(unpackArt(base64,entry[3]),{headers});\n"+read);
  return Buffer.from(source);
}
