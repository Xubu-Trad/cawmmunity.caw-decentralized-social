// Usage: node display/build.mjs PAIR_171 NEW_PAIR (preview|FULL_SOURCE_SHA)
// Requires both previous locked public inputs. Never opens the hosting checkout.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,cpSync,mkdirSync,readdirSync,lstatSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const here=fileURLToPath(new URL('.',import.meta.url));
const [src,dest,id]=process.argv.slice(2);
assert.equal(process.argv.length,5);
assert(/^(?:preview|[0-9a-f]{40})$/.test(id),'source revision required');
const before='Reading 17.1 · The Common Room · ce7a67707d · 2026-12-20';
const after='Reading 17.2 · The Common Room · '+id.slice(0,10)+' · 2026-12-20';
assert(!existsSync(dest),'use a fresh output directory');
const data=f=>readFileSync(join(here,f),'utf8');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const old={
  codes:'d871c77a58c55a314b981207a892e9106e1d64e367d7c963a0b6327dd3fe5244',
  tech:'97a64efb6e05e1f0258d807f845bbb3f134d6f2897e14dd522a35619cb5fc482'
};
function sub(s,a,b){
  const i=s.indexOf(a);
  if(!a||i===-1||s.lastIndexOf(a)!==i)throw Error('Expected exactly one input for '+a.slice(0,91));
  return s.slice(0,i)+b+s.slice(i+a.length);
}
const prev=JSON.parse(readFileSync(join(src,'build.json'),'utf8'));
assert.equal(prev.after,before);
function upgrade(s){
  const a=s.indexOf('  let frameJob=0, delayed=0');
  const b=s.indexOf('new ResizeObserver(fitSoon).observe(document.documentElement);',a);
  assert(a>0&&b>a&&b-a<2200,'expected the previous viewport controller');
  s=s.slice(0,a)+data('viewport.js')+s.slice(s.indexOf('\n',b));
  // During rotation the previous visual viewport can be a frame behind.
  // At 1:1 use layout width, as for the frame. Keep the actual clipped
  // rectangle for zoomed, custom and keyboard-open placement.
  s=sub(s,'const right=left+Math.min(innerWidth,root.clientWidth,v?.width || innerWidth);',
    'const within=v && Math.abs(v.scale-1)>.012 ? v.width : innerWidth;\n    const right=left+Math.min(innerWidth,root.clientWidth,within);');
  s=sub(s,"  const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;",
    "  const resize=typeof ResizeObserver==='function'?new ResizeObserver(position):null;");
  s=sub(s,"  addEventListener('resize',schedule);\n  addEventListener('orientationchange',schedule);",
    "  addEventListener('resize',position,{passive:true});\n  addEventListener('orientationchange',position,{passive:true});");
  return sub(s,"  window.visualViewport?.addEventListener('resize',schedule);",
    "  window.visualViewport?.addEventListener('resize',position,{passive:true});");
}
function page(s){
  assert.equal(s.split(before).length,4);
  return s.replaceAll(before,after);
}
function checkTree(p){
  const st=lstatSync(p);if(st.isFile())return;
  assert(st.isDirectory(),'expected regular inputs');
  for(const n of readdirSync(p))checkTree(join(p,n));
}
function compile(cwd,apex){
  execFileSync(process.execPath,['build-worker.mjs',apex],{cwd,stdio:'inherit'});
  return sha(join(cwd,'dist/server/index.js'));
}
const report={after,builds:{}};
mkdirSync(dest,{recursive:true});
for(const site of ['codes','tech']){
  const apex='cawmmunity.'+site,base=resolve(src,apex),out=resolve(dest,apex);
  const pubs=join(out,'public'),touched=[];
  mkdirSync(out);
  for(const file of ['public','.openai/hosting.json','build-worker.mjs',...(site==='tech'?['flock-api.mjs','drizzle']:[])]){
    checkTree(join(base,file));cpSync(join(base,file),join(out,file),{recursive:true});
  }
  assert.equal(compile(out,apex),old[site],'baseline drift on '+apex);
  function edit(n,fn){
    const server=n==='flock-api.mjs'||n==='build-worker.mjs';
    assert(/^[a-zA-Z0-9_.-]+$/.test(n)&&!n.includes('..'));
    const p=join(server?out:pubs,n);
    const s=fn(readFileSync(p,'utf8'));
    writeFileSync(p,s);touched.push(server?n:'public/'+n);
  }
  const files={...prev.builds[site].files};
  assert.equal(prev.builds[site].worker,old[site]);
  for(const [n,hash] of Object.entries(files)){
    assert(/^(?:public\/)?[a-zA-Z0-9_.-]+$/.test(n)&&!n.includes('..'));
    assert.equal(sha(join(out,n)),hash);
  }
  edit('reading.js',upgrade);
  edit('reading.css',s=>sub(s,'--display-w:100%;--display-h:100%;--display-h:100dvh;',
     '--display-w:100%;--display-h:100%;--display-h:min(100%,100dvh);'));
  for(const file of ['index.html',site==='codes'?'tech.html':'codes.html'])edit(file,page);
  for(const n of touched.filter(f=>f.endsWith('.js')||f.endsWith('.mjs')))
    execFileSync(process.execPath,['--check',n],{cwd:out});
  const digest=compile(out,apex);
  assert(lstatSync(join(out,'dist/server/index.js')).size<32*1024*1024,'32 MiB host object limit');
  report.builds[site]={previous:old[site],worker:digest,
    files:{...files,...Object.fromEntries(touched.sort().map(f=>[f,sha(join(out,f))]))}};
  console.log(apex,after,digest,touched.length);
}
writeFileSync(join(dest,'build.json'),JSON.stringify(report,null,2)+'\n');
