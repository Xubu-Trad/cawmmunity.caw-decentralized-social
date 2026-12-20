// Copy only pinned changes to the already opened source, after complete checking.
// Move no configuration, migrations, secrets or user data. Never call a hosting API.
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as write,readdirSync,lstatSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [base,final,domain,checkout,action]=process.argv.slice(2);
assert(['cawmmunity.codes','cawmmunity.tech'].includes(domain)&&['check','stage','audit'].includes(action));
const site=realpathSync(checkout);
assert.equal(site,resolve(checkout));
const old=join(base,domain),latest=join(final,domain),meta=JSON.parse(read(join(final,'release.json')));
assert.equal(meta.base,JSON.parse(read(join(base,'release.json'))).inventory);
const start=meta.edition==='Reading 16.3 · In Clear Light';
const timing=start||meta.edition==='Reading 16.2 · In Clear Light';
if(timing)assert.equal(meta.base,'ab11eaa92d446f7fbc8d7082f9833c2bb1e645d224f39b1e845049ed83a71592');
const arrived=meta.edition==='Reading 16.1 · In Clear Light';
if(arrived)assert.equal(meta.base,'ddb58640165c471f27ea8a77fa8727f1632a64ab29fe89cc381e19745d9801b3');
assert((timing||arrived||meta.edition==='Reading 16 · In Clear Light')&&/^[0-9a-f]{40}$/.test(meta.revision));
const tech=domain.endsWith('tech');
const allowed=arrived||timing?['public/index.html','public/reading.css',...(start?["i-tools.js","i-veil.js","i-scenes.js","i-social.js","i-intro.js","i-journal.js","i-motion.js","edition.js","reading.js"].map(name=>'public/'+name):timing?['public/i-social.js']:[]),tech?'public/codes.html':'public/tech.html'].sort():['public/index.html','public/i-social.js','public/reading.css',tech?'public/codes.html':'public/tech.html',...(tech?['flock-api.mjs']:[])].sort();
const changed=meta.changed.filter(p=>p.startsWith(domain+'/')).map(p=>p.slice(domain.length+1)).map(p=>p==='flock-api.mjs'?p:'public/'+p).sort();
assert.deepEqual(changed,allowed);
const digest=b=>createHash('sha256').update(b).digest('hex');
function bytes(tree,path){
 const dest=join(tree,path);
 assert.equal(realpathSync(dest),resolve(dest));
 assert(lstatSync(dest).isFile(),path);
 return read(dest);
}
const names=readdirSync(join(old,'public')).sort();
for(const path of [site,latest])assert.deepEqual(readdirSync(join(path,'public')).sort(),names);
const files=names.map(n=>'public/'+n).concat(['build-worker.mjs']);
if(tech){
  const sql=['0000_flock.sql','0001_note_photos.sql'];
  assert.deepEqual(readdirSync(join(site,'drizzle')).sort(),sql);
  files.push('flock-api.mjs',...sql.map(n=>'drizzle/'+n));
}
function check(source){
  for(const p of files){
    const a=bytes(old,p),b=bytes(latest,p),c=bytes(site,p);
    assert.equal(!a.equals(b),allowed.includes(p),p);
    assert(c.equals(source==='new'?b:a),'Checkout changed: '+p);
  }
}
const manifest=digest(bytes(site,'.openai/hosting.json'));
check(action==='audit'?'new':'old');
if(action==='stage'){
  for(const p of allowed)write(join(site,p),bytes(latest,p));
}
if(action!=='check'){
  check('new');
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:site});
  const worker=digest(bytes(site,'dist/server/index.js'));
  assert.equal(worker,meta.sites.find(s=>s.domain===domain).worker);
  assert.equal(digest(bytes(site,'.openai/hosting.json')),manifest);
  check('new');
  console.log('Identical worker',worker);
}
console.log(domain,action,files.length,'sources checked',allowed.length,'allowed changes');
