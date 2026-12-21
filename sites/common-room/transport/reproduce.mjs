// From a clean checkout run node sites/common-room/transport/reproduce.mjs NEW_PRIVATE_DIRECTORY [--package-only]
// Rebuild the original Reading 17.2 sites first. Use only public placeholder manifests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,cpSync,mkdirSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const here=fileURLToPath(new URL('.',import.meta.url));
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const run=(file,...args)=>execFileSync(process.execPath,[join(here,file),...args],{stdio:'inherit'});
const expected=JSON.parse(readFileSync(join(here,'verified-package.json'),'utf8'));
const sites=['codes','tech'];
const packageOnly=process.argv.length===4&&process.argv[3]==='--package-only';
assert((process.argv.length===3||packageOnly)&&process.argv[2]&&!process.argv[2].startsWith('--'),
  'usage: node reproduce.mjs NEW_PRIVATE_DIRECTORY [--package-only]');
const root=resolve(process.argv[2]);
mkdirSync(root,{mode:0o700}); // Requires a fresh path.
assert.equal(realpathSync(root),root);
const prior=join(root,'reading172'),pair=join(root,'pair');
run('../display/reproduce.mjs',prior,...process.argv.slice(3));
const original=join(prior,'pair');
const meta=JSON.parse(readFileSync(join(original,'build.json'),'utf8'));
assert.deepEqual(meta,JSON.parse(readFileSync(join(here,'../display/build-172.json'),'utf8')));
const before=[],after=[];
mkdirSync(pair,{mode:0o700});

function addTransport(builder) {
  const old=`export default {
  fetch(request, env) {
    const url = new URL(request.url);`;
  const updated=`export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = await serve(request, env, url);
    // Stage HSTS independently on each HTTPS hostname. Do not affect preview
    // origins, sibling hosts or localhost. No preload or subdomain inheritance.
    if (url.protocol === 'https:' && (url.host === apex || url.host === 'www.' + apex)) {
      response.headers.set('Strict-Transport-Security', 'max-age=86400');
    }
    return response;
  },
};
async function serve(request, env, url) {`;
  const end=`    return new Response(stream, { headers });
  },
};`;
  const newEnd=`    return new Response(stream, { headers });
}`;
  for (const marker of [old,end]) assert.equal(builder.split(marker).length,2);
  return builder.replace(old,updated).replace(end,newEnd);
}
for(const site of sites) {
  const name='cawmmunity.'+site;
  const oldDir=join(original,name), cwd=join(pair,name);
  const hashes=expected[site];
  for(const [file,record] of Object.entries(hashes))assert.equal(sha(join(oldDir,file)),record.before);
  before.push(oldDir);after.push(cwd);
  cpSync(oldDir,cwd,{recursive:true,force:false,errorOnExist:true});
  const builder=join(cwd,'build-worker.mjs');
  writeFileSync(builder,addTransport(readFileSync(builder,'utf8')));
  assert.equal(sha(builder),hashes['build-worker.mjs'].after);
  execFileSync(process.execPath,['build-worker.mjs',name],{cwd,stdio:'inherit'});
  assert.equal(sha(join(cwd,'dist/server/index.js')),hashes['dist/server/index.js'].after);
  meta.builds[site].previous=meta.builds[site].worker;
  meta.builds[site].worker=hashes['dist/server/index.js'].after;
  meta.builds[site].files['build-worker.mjs']=hashes['build-worker.mjs'].after;
}
writeFileSync(join(pair,'build.json'),JSON.stringify(meta,null,2)+'\n',{flag:'wx'});
if(packageOnly){
  console.log('Both HSTS packages match. Response and delivery checks were not run.');
}else{
  run('equivalence.mjs',...before,...after,'86400',join(root,'equivalence.json'));
  run('check.mjs','local',...after,'86400',join(root,'local.json'));
  console.log('Both HSTS builds match. No hosting configuration or private login required.');
}
