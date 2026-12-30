// Only the current compressed catalogs are embedded. Support tabs opened on
// 17.4.7 (a shorter catalog) and 17.4.8 (two different strings) by exact digest.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const digest=s=>createHash('sha256').update(s).digest('hex');
const filename=/^words-[a-z-]+-[a-f0-9]{16}\.json$/;

// Offsets are code units into a known JSON string. Apply the rightmost change
// first. The table is fixed at build time. Request data never enters it.
function restoreText(text,changes){
  for(const [start,end,prior] of changes)
    text=text.slice(0,start)+prior+text.slice(end);
  return text;
}

export function retainOpenTabs(generated,history){
  const retained={...generated.prior},edits=new Map();
  const ids=Object.keys(generated.index).filter(k=>generated.index[k]);
  assert.deepEqual(Object.keys(history).sort(),ids.sort());
  for(const id of ids){
    const active=generated.assets[generated.index[id].file];
    const [locale,,extra]=JSON.parse(active);
    assert.equal(locale,id);
    const {digest:pin,picker,edition}=history[id];
    assert(/^[a-f0-9]{64}$/.test(pin));
    const earlier='words-'+id.toLowerCase()+'-'+pin.slice(0,16)+'.json';
    assert(!Object.hasOwn(retained,earlier)&&!Object.hasOwn(generated.assets,earlier));
    const changes=[[extra[3],picker],[extra[5]['visit.edition'],edition]].map(([now,old])=>{
      assert(typeof now==='string'&&now.length>0&&typeof old==='string'&&old.length>0);
      const key=JSON.stringify(now),start=active.indexOf(key);
      assert(start>=0&&active.lastIndexOf(key)===start,id);
      return [start,start+key.length,JSON.stringify(old)];
    }).sort((a,b)=>b[0]-a[0]);
    assert(changes[1][1]<=changes[0][0]);
    const prior=restoreText(active,changes);
    assert.equal(digest(prior),pin,'Keep the published language file for '+id);
    retained[earlier]=prior;
    edits.set(earlier,changes);
  }
  return {...generated,prior:retained,edits};
}

export function pairedCatalogs(builder,generated){
  const older=new Map();
  for(const [prior,old] of Object.entries(generated.prior)){
    const [id]=JSON.parse(old);
    const name=generated.index[id].file;
    assert(filename.test(name)&&filename.test(prior)&&name!==prior);
    if(generated.edits.has(prior)){
      older.set('/'+prior,['/'+name,generated.edits.get(prior)]);
      continue;
    }
    assert(old.endsWith(']\n')&&generated.assets[name].startsWith(old.slice(0,-2)+','));
    older.set('/'+prior,['/'+name,Buffer.byteLength(old)]);
  }
  assert.equal(older.size,56);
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
    '      if(Array.isArray(entry[3])){',
    '        const priorText=('+restoreText.toString()+')(await new Response(stream).text(),entry[3]);',
    '        return new Response(priorText,{headers});',
    '      }',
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
  if(Array.isArray(length)){
    const prior=Buffer.from(restoreText(bytes.toString('utf8'),length));
    assert(name.endsWith('-'+digest(prior).slice(0,16)+'.json'));
    return prior;
  }
  assert(length>2&&length<bytes.length&&bytes[length-2]===44);
  const old=bytes.subarray(0,length);
  old[length-2]=93;old[length-1]=10;
  return old;
}
