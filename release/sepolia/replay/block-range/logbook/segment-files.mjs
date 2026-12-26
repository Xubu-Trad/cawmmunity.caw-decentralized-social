// Run in an offline guest under the holder's control. Read exact files,
// write once and never read a selection until all intervals agree.
import {readdirSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {selection,privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {privateDir,one,openParts,pin,put,encode,settings} from './range-reader.mjs';
import {retainIntervals,reopenIntervals} from './segments.mjs';
import {render} from './reading.mjs';

export function exact(dir,files){
  privateDir(dir);
  need(JSON.stringify(readdirSync(dir).sort())===JSON.stringify([...files].sort()),'file inventory');
}
export function different(paths){
  for(const [i,p] of paths.entries()){
    need(typeof p==='string'&&p.startsWith('/')&&p.length>1&&p.length<1600&&!/[\x00-\x1f\x7f]/.test(p)&&!p.endsWith('/')&&
      !p.split('/').slice(1).some(s=>!s||s==='.'||s==='..'),'absolute local path');
    for(const q of paths.slice(0,i))
      need(p!==q&&!p.startsWith(q+'/')&&!q.startsWith(p+'/'),'separate objects');
  }
}
export function levelsOf(levels){
  need(typeof levels==='string'&&/^[1-9][0-9]{0,3}(,[1-9][0-9]{0,3}){1,7}$/.test(levels),'heights');
  const cuts=levels.split(',');
  need(cuts.every((n,i)=>+n>=5&&+n<=4096&&(!i||+cuts[i-1]<+n)),'ordered heights');
  return cuts;
}
function write(path,raw){
  need(raw.length>0&&raw.length<=2<<20,'private output budget');
  put(path,raw);need(one(path,2<<20).equals(raw),'private output readback');
}

export function run([mode,levels,pins,last,store,record,...more]){
  process.umask(0o077);
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(x=>x.internal),
    'isolated Linux reader');
  need((mode==='retain'&&!more.length)||(mode==='check'&&more.length===1)||
    (['book','page'].includes(mode)&&more.length===2),'explicit operation only');
  const cuts=levelsOf(levels);
  different([pins,last,store,record,...more]);
  exact(pins,['parent','roles.json',...cuts.flatMap(n=>[n+'.round',n+'.ref'])]);
  exact(store,cuts);
  const latest=pin(last);
  let size=0;
  const lots=cuts.map(n=>{
    const opts=settings(n,join(pins,'parent'),join(pins,'roles.json'));
    const round=pin(join(pins,n+'.round')),reference=pin(join(pins,n+'.ref'));
    const held=openParts(join(store,n));
    for(const file of held)size+=file.length;
    need(size<=64<<20,'total input');
    return {settings:opts,round,reference,held};
  });
  if(mode==='retain'){
    privateDir(dirname(record));
    const result=retainIntervals(lots,latest);
    write(record,encode(result.record));
    return {...result.summary,matchedOriginal:false};
  }
  const [heldPin,out]=more;
  const result=reopenIntervals(lots,latest,one(record,8192),pin(heldPin));
  if(mode==='page')write(out,render(result.page(selection()),result.blockTimes));
  if(mode==='book'){
    const safe=JSON.stringify(result.book).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
      c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    write(out,Buffer.from(safe+'\n'));
  }
  return {...result.summary,matchedOriginal:true,localSelection:mode==='page'};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(run(process.argv.slice(2)))}
  catch{console.error('INCOMPLETE. Check the retained intervals, outside pins and new output.');process.exitCode=2}
}
