// A post's signed text commits to its public JPEG. No arbitrary URLs, paths
// or remote fetches are encoded in the reference.
export const maxBytes=400*1024;
export const photoTag=hash=>'\n[image:sha256:'+hash+']';
export function decodePhoto(text) {
  const tag=/(?:^|\n)\[image:sha256:([a-f0-9]{64})\]$/.exec(text);
  return tag ? {text:text.slice(0,tag.index),hash:tag[1]} : {text};
}
export async function digestPhoto(bytes) {
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

// Accept a bounded, single-scan RGB JPEG with no EXIF, thumbnails or comments.
// The client strips application markers before computing the signed digest.
export function journalJPEG(bytes,strip=false) {
  const word=i=>bytes[i]*256+bytes[i+1];
  const segments=[bytes.subarray(0,2)];
  let frame=false,quant=false,huffman=false,i=2,count=0;
  if (bytes.length>maxBytes || word(0)!==0xffd8 || word(bytes.length-2)!==0xffd9) return;
  while (i+4<bytes.length && ++count<=64) {
    const marker=bytes[i+1],length=word(i+2),next=i+length+2;
    if(bytes[i]!==255 || length<2 || next>bytes.length-2)return;
    if(marker===0xc0) {
      if(frame || length!==17 || bytes[i+4]!==8 || bytes[i+9]!==3 ||
        !word(i+5) || word(i+5)>1800 || !word(i+7) || word(i+7)>1800)return;
      frame=true;
    }else if(marker===0xdb)quant=true;
    else if(marker===0xc4)huffman=true;
    else if(marker===0xda) {
      if(!frame || !quant || !huffman || length!==12 || bytes[i+4]!==3 || next>=bytes.length-2)return;
      for(let j=next;j<bytes.length-2;j++){
        if(bytes[j]!==255)continue;
        const code=bytes[++j];
        if(code!==0 && (code<0xd0 || code>0xd7))return;
      }
      if(!strip)return bytes;
      segments.push(bytes.subarray(i));
      const output=new Uint8Array(segments.reduce((n,s)=>n+s.length,0));
      let at=0;
      for(const part of segments){ output.set(part,at); at+=part.length; }
      return output;
    }else if(strip && (marker===0xfe || marker>=0xe0 && marker<=0xef)){
      i=next;
      continue;
    }else if(marker!==0xdd)return;
    segments.push(bytes.subarray(i,next));
    i=next;
  }
}
