// Both static versions stay usable. The first two fields of every new
// language file contain the exact prior file up to the closing bracket.
// Only the newer, already compressed copy needs to live inside the Worker.
import assert from 'node:assert/strict';
const filename=/^words-[a-z-]+-[a-f0-9]{16}\.json$/;
export function pairedCatalogs(builder,generated){
  const older=new Map();
  for(const [prior,old] of Object.entries(generated.prior)){
    const [id]=JSON.parse(old);
    const name=generated.index[id].file;
    assert(filename.test(name)&&filename.test(prior)&&name!==prior);
    assert(old.endsWith(']\n')&&generated.assets[name].startsWith(old.slice(0,-2)+','));
    older.set('/'+prior,['/'+name,Buffer.byteLength(old)]);
  }
  assert.equal(older.size,28);
  let text=builder.toString();
  function patch(from,to){
    assert.equal(text.split(from).length,2,from);
    text=text.replace(from,()=>to);
  }
  const start='const packed=entries.map(([name,[type,raw]])=>{';
  patch(start,[
    'const priorWords=new Map('+JSON.stringify([...older])+');',start,
    '  if(priorWords.has(name)){',
    '    const [target,n]=priorWords.get(name);',
    '    return [name,[type,target,3,n]];',
    '  }'
  ].join('\n'));
  patch('    const [type, base64, zipped] = entry;',[
    '    const prior=entry[2]===3;',
    '    const [type, base64, zipped] = prior?files.get(entry[1]):entry;'
  ].join('\n'));
  const reply='    return new Response(stream, { headers });';
  patch(reply,[
    '    if(prior){',
    '      const old=new Uint8Array(await new Response(stream).arrayBuffer()).slice(0,entry[3]);',
    '      old[old.length-2]=93;old[old.length-1]=10;',
    '      return new Response(old,{headers});',
    '    }',reply
  ].join('\n'));
  return Buffer.from(text);
}

export function originalLanguage(lookup,name,ref,length,inflate){
  const [mime,data,compressed]=lookup.get(ref);
  assert(mime.startsWith('application/json')&&compressed===1);
  assert(filename.test(name)&&ref.startsWith('/')&&filename.test(ref.slice(1)));
  const bytes=inflate(Buffer.from(data,'base64'));
  assert(length>2&&length<bytes.length&&bytes[length-2]===44);
  const old=bytes.subarray(0,length);
  old[length-2]=93;old[length-1]=10;
  return old;
}
