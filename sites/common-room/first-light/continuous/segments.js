// One unit is a Unicode code point, matching the existing hosted writer.
// Breaks are UTF-16 indexes only inside the editor. The API receives slices,
// verifies each string and saves only the number of code points in each part.
function makeSegments(){
  const size=420, max=12, capacity=size*max;
  const points=s=>Array.from(s).length;
  const well=s=>typeof s==='string'&&!/[\u0000\r\ud800-\udfff]/u.test(s);
  const supported=()=>typeof Intl.Segmenter==='function';
  function layout(text){
    if(!well(text)||text.length>capacity*2||!text.trim()||!supported())return null;
    const unit=[0],sum=[0],ink=[0];
    for(const {segment,index} of new Intl.Segmenter('und',{granularity:'grapheme'}).segment(text)){
      const n=points(segment);
      if(n>size||sum.at(-1)+n>capacity)return null;
      unit.push(index+segment.length);
      sum.push(sum.at(-1)+n);
      ink.push(ink.at(-1)+(segment.trim()?1:0));
    }
    const end=unit.length-1;
    const fits=(a,b)=>b>a&&sum[b]-sum[a]<=size&&ink[b]>ink[a];
    const read=(a,b)=>text.slice(unit[a],unit[b]);
    function choices(a,b){
      const list=[];
      for(let i=a+1;i<b;i++)if(fits(a,i)&&fits(i,b))list.push(i);
      return list;
    }
    function cost(i){
      const last=read(i-1,i);
      if(last.includes('\n'))return 4;
      if(/^[。！？.!?؟।…]$/u.test(last))return 3;
      if(!last.trim())return i>=2&&/[。！？.!?؟।…]$/u.test(read(i-2,i-1))?3:2;
      return /^[,、，؛،:—]$/u.test(last)?1:0;
    }
    // Dynamic programming runs only on review. Prefer fewer parts, then a
    // nearby paragraph, sentence or word break. Never trim or add numbering.
    function propose(){
      const needed=new Uint16Array(end+1).fill(max+1),next=new Uint16Array(end);
      needed[end]=0;
      const rankAt=unit.map((_,i)=>i?cost(i):0);
      for(let a=end-1;a>=0;a--){
        let best=-1;
        for(let b=a+1;b<=end&&sum[b]-sum[a]<=size;b++){
          if(ink[b]===ink[a]||needed[b]>=needed[a]||needed[b]>=max)continue;
          const n=1+needed[b];
          if(n<needed[a])best=-1;
          needed[a]=n;
          const length=sum[b]-sum[a];
          const rank=length+(length>=280?150*rankAt[b]:0);
          if(rank>=best){best=rank;next[a]=b}
        }
      }
      if(needed[0]>max)return null;
      const stops=[0];
      for(let i=0;i<end;){i=next[i];stops.push(i)}
      return stops;
    }
    return {sum,end,choices,read,propose};
  }
  // A single, explicitly approved submission. No guessing at old replies,
  // quotes or the meaning of text like "1/3". Keep the original punctuation.
  function validate(parts){
    if(!Array.isArray(parts)||parts.length<2||parts.length>max)return null;
    const sizes=[],at=[];
    let body='',total=0;
    for(const part of parts){
      if(typeof part!=='string'||part.length>size*2||!well(part)||!part.trim())return null;
      const n=points(part);
      if(n>size)return null;
      if(body)at.push(body.length);
      body+=part;sizes.push(n);total+=n;
    }
    if(total<=size||total>capacity)return null;
    if(supported()){
      const graphemes=new Intl.Segmenter('und',{granularity:'grapheme'}).segment(body);
      for(const n of at)if(graphemes.containing(n)?.index!==n)return null;
    }else return null;
    return {body,sizes};
  }
  return Object.freeze({size,max,capacity,points,supported,layout,validate});
}
