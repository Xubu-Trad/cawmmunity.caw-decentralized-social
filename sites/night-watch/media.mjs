// Shared by the browser, Worker and offline tests. Readers never fetch arbitrary
// URLs. Local attachments have one public byte representation, no filenames,
// EXIF, ID3 or page-provided MIME dispatch. Limits are exact, inclusive bytes.
export function journalMedia() {
  const budget=896*1024;
  const types=Object.freeze({jpg:'image/jpeg',gif:'image/gif',wav:'audio/wav',mp4:'video/mp4'});
  const check=ok=>{ if(!ok)throw Error('Invalid media.'); };
  const str=(a,i,n)=>String.fromCharCode(...a.subarray(i,i+n));
  function base64(bytes) {
    let text='';
    for(let i=0;i<bytes.length;i+=8192)text+=str(bytes,i,8192);
    return btoa(text);
  }
  function bytes(data){
    check(typeof data==='string' && data.length && data.length<=4*Math.ceil(budget/3) && data.length%4===0);
    const decoded=atob(data);
    check(decoded.length<=budget && btoa(decoded)===data);
    const a=new Uint8Array(decoded.length);
    for(let i=0;i<decoded.length;i++)a[i]=decoded.charCodeAt(i);
    return a;
  }
  // A raw CIDv1 names one exact attachment. No upload to an IPFS node is
  // implied. Anyone can retain and compare the same bytes independently.
  async function cid(a) {
    check(a instanceof Uint8Array && a.length>0 && a.length<=budget);
    const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',a));
    const alphabet='abcdefghijklmnopqrstuvwxyz234567';
    let id='b',word=0,bits=0;
    for(const byte of [1,0x55,0x12,32,...sum]) {
      word=(word<<8)|byte;
      bits+=8;
      while(bits>=5){bits-=5;id+=alphabet[(word>>>bits)&31];}
    }
    if(bits)id+=alphabet[(word<<(5-bits))&31];
    return id;
  }
  function gif(src){
    const u=i=>src[i]|src[i+1]<<8;
    const width=u(6),height=u(8),area=width*height;
    check(['GIF87a','GIF89a'].includes(str(src,0,6)) && width && height && width<=1024 && height<=1024);
    const table=i=>src[i]&128?3<<(1+(src[i]&7)):0;
    let i=13+table(10),frames=0,ticks=0,written=0,blocks=0,gce=false;
    const dst=new Uint8Array(src.length);
    const take=until=>{
      check(until<=src.length && until>=i);
      dst.set(src.subarray(i,until),written);written+=until-i;i=until;
    };
    const header=i;
    i=0;take(header);
    function chunks(){
      let j=i;
      while(j<src.length && src[j]){
        check(++blocks<=20000);
        j+=1+src[j];
      }
      check(j<src.length);
      return j+1;
    }
    let loop=false;
    while(i<src.length&&src[i]!==0x3b){
      check(++blocks<=20000);
      if(src[i]===33){
        const label=src[i+1];
        if(label===0xf9){
          check(!gce && i+8<src.length && src[i+2]===4 && src[i+7]===0 && !(src[i+3]&0xe2) && ((src[i+3]>>2)&7)<=3);
          const delay=Math.max(5,u(i+4));
          ticks+=delay;
          const at=written;
          take(i+8);
          dst[at+4]=delay&255;dst[at+5]=delay>>8;
          gce=true;
        }else if(label===0xff && !loop && !frames && src[i+2]===11 &&
          str(src,i+3,11)==='NETSCAPE2.0' && src[i+14]===3 && src[i+15]===1 && src[i+18]===0){
          loop=true;
          take(i+19);
        }else{
          // Comments and extension metadata are never republished.
          check(label===0xfe || label===0xff);
          i+=2;i=chunks();
        }
        continue;
      }
      check(src[i]===44 && i+11<src.length && !(src[i+9]&24) && ++frames<=140 && area*frames<=20000000);
      const w=u(i+5),h=u(i+7);
      check(w && h && u(i+1)+w<=width && u(i+3)+h<=height && (table(10)||table(i+9)));
      const size=i+10+table(i+9);
      check(size+2<src.length && src[size]>=2 && src[size]<=8 && src[size+1]>0);
      if(!gce)ticks+=10;
      gce=false;
      take(size+1);
      take(chunks());
    }
    check(frames>0 && !gce && i===src.length-1 && src[i]===0x3b && ticks<=3000);
    take(i+1);
    return {data:dst.slice(0,written),width,height,frames,ms:frames>1?ticks*10:0};
  }
  // Browser resampling produces mono 16-bit PCM, 22.05 kHz. Exactly two
  // chunks, no metadata, secondary streams, URLs or executable containers.
  function wav(a){
    const v=new DataView(a.buffer,a.byteOffset,a.length),u=i=>v.getUint32(i,true),h=i=>v.getUint16(i,true);
    check(a.length>=46 && a.length%2===0 && str(a,0,4)==='RIFF' && u(4)===a.length-8 &&
      str(a,8,8)==='WAVEfmt ' && u(16)===16 && h(20)===1 && h(22)===1 && u(24)===22050 &&
      u(28)===44100 && h(32)===2 && h(34)===16 && str(a,36,4)==='data' && u(40)===a.length-44 && u(40)<=20*44100);
    return {data:a,ms:Math.ceil(1000*u(40)/44100)};
  }
  function voice(samples) {
    check(samples instanceof Float32Array && samples.length>0 && samples.length<=20*22050);
    const a=new Uint8Array(44+samples.length*2),v=new DataView(a.buffer);
    const write=(i,name)=>{for(const c of name)a[i++]=c.charCodeAt(0);};
    const d=(i,n)=>v.setUint32(i,n,true),h=(i,n)=>v.setUint16(i,n,true);
    write(0,'RIFF');d(4,a.length-8);write(8,'WAVEfmt ');d(16,16);h(20,1);h(22,1);
    d(24,22050);d(28,44100);h(32,2);h(34,16);write(36,'data');d(40,2*samples.length);
    samples.forEach((s,i)=>v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,s))*32767),true));
    return a;
  }
  // A conservative progressive MP4 subset. No playlists, encrypted,
  // fragmented, virtual, subtitle, URL-based or multiple-angle tracks.
  // Validate byte ranges before release. Browser decoders still decide
  // codec support. This is a container check, not a bitstream decoder.
  function mp4(a) {
    const v=new DataView(a.buffer,a.byteOffset,a.length),u=i=>v.getUint32(i),h=i=>v.getUint16(i);
    let count=0;
    const tag=i=>str(a,i,4);
    const clean=(start,end)=>{check(start<=end&&end<=a.length);a.fill(0,start,end);};
    function list(i,end,allowed){
      const found=new Map();
      while(i<end){
        check(++count<=256 && i+8<=end);
        const size=u(i),name=tag(i+4);
        check(size>=8 && i+size<=end);
        if(['free','skip','udta','meta'].includes(name)){
          // Replace metadata with padding. Chunk offsets stay intact.
          a.set([102,114,101,101],i+4); clean(i+8,i+size);
        }else{
          check(allowed.includes(name) && (!found.has(name)||name==='trak'));
          const box={p:i+8,end:i+size,len:size-8};
          if(name==='trak')found.set(name,[...(found.get(name)||[]),box]);
          else found.set(name,box);
        }
        i+=size;
      }
      check(i===end);
      return found;
    }
    const get=(map,key,min=0)=>{
      const b=map.get(key);check(b&&b.len>=min);return b;
    };
    const children=(map,key,names)=>{const b=get(map,key,8);return list(b.p,b.end,names);};
    const head=(map,key,min)=>{
      const {p}=get(map,key,min);
      check(a[p]===0);
      clean(p+4,p+12);
      return p;
    };
    function duration(p) {
      const scale=u(p+12),n=u(p+16);
      check(scale>0 && n>0 && n<=scale*31);
      return Math.ceil(n*1000/scale);
    }
    const top=list(0,a.length,['ftyp','moov','mdat']);
    const type=get(top,'ftyp',8),body=get(top,'mdat',1);
    check(type.p===8 && type.len<=64 && type.len%4===0 && ['isom','mp42','mp41','avc1','iso2','iso5','iso6','M4V '].includes(tag(8)));
    const movie=children(top,'moov',['mvhd','trak']);
    const ms=duration(head(movie,'mvhd',100)),tracks=movie.get('trak');
    check(ms<=30000 && tracks && tracks.length<=2);
    let width=0,height=0,sound=false;
    const ranges=[];
    for(const entry of tracks){
      const track=list(entry.p,entry.end,['tkhd','edts','mdia']);
      head(track,'tkhd',84);
      if(track.has('edts')){
        const edits=children(track,'edts',['elst']);
        const b=get(edits,'elst',8);
        check(a[b.p]===0 && u(b.p+4)<=3 && b.len===8+12*u(b.p+4));
      }
      const media=children(track,'mdia',['mdhd','hdlr','minf']);
      const clock=head(media,'mdhd',24);
      duration(clock);
      const handler=get(media,'hdlr',24),name=tag(handler.p+8),video=name==='vide';
      clean(handler.p+24,handler.end);
      check(video?!width:name==='soun'&&!sound);
      const info=children(media,'minf',[video?'vmhd':'smhd','dinf','stbl']);
      get(info,video?'vmhd':'smhd',8);
      const refs=children(info,'dinf',['dref']);
      const ref=get(refs,'dref',20);
      check(ref.len===20 && u(ref.p)===0 && u(ref.p+4)===1 && u(ref.p+8)===12 &&
        tag(ref.p+12)==='url ' && u(ref.p+16)===1);
      const table=children(info,'stbl',['stsd','stts','ctts','stsc','stsz','stco','co64','stss','sdtp','sgpd','sbgp']);
      const sample=get(table,'stsd',16);
      check(u(sample.p)===0 && u(sample.p+4)===1);
      const spec=list(sample.p+8,sample.end,[video?'avc1':'mp4a']);
      const decoder=get(spec,video?'avc1':'mp4a',video?78:28);
      const {p,end}=decoder;
      check(h(p+6)===1);
      if(video){
        width=h(p+24);height=h(p+26);
        check(width && height && width<=1920 && height<=1920 && width*height<=2073600);
        clean(p+42,p+74);
        const codec=list(p+78,end,['avcC','pasp','colr','btrt','clap','fiel']);
        const avc=get(codec,'avcC',7);
        check(a[avc.p]===1 && avc.len<=4096);
      }else{
        check(h(p+8)===0 && [1,2].includes(h(p+16)) && h(p+24)<=48000);
        const codec=list(p+28,end,['esds','btrt','chan']);
        const stream=get(codec,'esds',8);
        check(stream.len<=256);sound=true;
      }
      const sizes=get(table,'stsz',12),constant=u(sizes.p+4),n=u(sizes.p+8);
      check(n>0 && n<=4096 && sizes.len===12+(constant?0:4*n));
      const array=(name,each)=>{
        const b=get(table,name,8),length=u(b.p+4);
        check(length>0 && length<=4096 && b.len===8+length*each);
        return Array.from({length},(_,i)=>b.p+8+i*each);
      };
      let samples=0,elapsed=0;
      for(const time of array('stts',8)){
        check(u(time)>0 && u(time+4)>0 && u(time)<=n);
        samples+=u(time);elapsed+=u(time)*u(time+4);
      }
      check(samples===n && elapsed<=u(clock+12)*31);
      const large=table.has('co64');
      check(large!==table.has('stco'));
      const slots=array(large?'co64':'stco',large?8:4);
      const pattern=array('stsc',12);
      check(u(pattern[0])===1);
      for(let i=0;i<pattern.length;i++){
        const e=pattern[i];
        check(u(e)<=slots.length && u(e+4)>0 && u(e+8)===1 && (!i||u(e)>u(pattern[i-1])));
      }
      let index=0,step=0;
      for(let k=0;k<slots.length;k++){
        if(step+1<pattern.length && u(pattern[step+1])===k+1)step++;
        const m=u(pattern[step]+4);
        check(m<=n-index && (!large||!u(slots[k])));
        const from=u(slots[k]+(large?4:0));
        let stop=from;
        for(let j=0;j<m;j++){
          const len=constant||u(sizes.p+12+4*index);
          index++;
          check(len>0);
          stop+=len;
        }
        check(from>=body.p && stop<=body.end);
        ranges.push([from,stop]);
      }
      check(index===n);
    }
    check(width>0);
    ranges.sort((x,y)=>x[0]-y[0]);
    let last=body.p;
    for(const [from,stop] of ranges){clean(last,from);last=stop;}
    clean(last,body.end);
    return {data:a,width,height,ms,sound};
  }
  function normalize(kind,a) {
    check(a instanceof Uint8Array && a.length>0 && a.length<=budget);
    if(kind==='gif')return gif(a);
    if(kind==='wav')return wav(a);
    if(kind==='mp4')return mp4(a.slice());
    check(false);
  }
  async function prepare(kind,a) {
    const {data,...info}=normalize(kind,a);
    const label={version:1,kind,bytes:data.length,cid:await cid(data),...info};
    return {data:base64(data),label};
  }
  return Object.freeze({types,budget,base64,bytes,cid,normalize,prepare,voice});
}
