// Pure preference storage for the reader. Never persist a post, author,
// detection, URL or arbitrary string. An unavailable store is tab-only.
export function choices(codes,read,write){
  const allowed=new Set(codes);
  const key='pairMode.1';
  const settings=new Map();
  const pair=(from,to)=>allowed.has(from)&&allowed.has(to)&&from!==to?from+'/'+to:'';
  const valid=value=>value==='auto'||value==='original';
  const raw=read(key);
  if(typeof raw==='string'&&raw.length<=24576){
    for(const row of raw.split(',')){
      const [from,to,value,...extra]=row.split('/'),name=pair(from,to);
      if(name&&valid(value)&&!extra.length)settings.set(name,value);
    }
  }
  const get=(from,to)=>settings.get(pair(from,to))||'default';
  function set(from,to,value){
    const name=pair(from,to);
    if(!name||(!valid(value)&&value!=='default'))return false;
    if(value==='default')settings.delete(name);else settings.set(name,value);
    const text=[...settings].sort().map(([k,v])=>k+'/'+v).join(',');
    write(key,text);
    return read(key)===text;
  }
  function has(to,mode){
    for(const [name,value] of settings)if(name.endsWith('/'+to)&&(!mode||value===mode))return true;
    return false;
  }
  function auto(from,to,standard){
    // If the reader has exceptions for this destination and we cannot
    // establish a source, keep the original. Never bypass via a cached guess.
    if(!from&&has(to))return false;
    const mode=get(from,to);
    return mode==='auto'||(mode==='default'&&standard);
  }
  return {get,set,has,auto};
}
