// From a clean checkout. Produces two local reference bundles in a new folder.
// No download, live account, hosting credentials, deployment or database.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,writeFileSync,realpathSync,mkdirSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const revision='033a9d481109141e79149080a5635ca8852fe98a';
const digests={
  tech:'aed0bd105d10578501642c3093bb80dcfe6a61f131158fed24683502635e5d16',
  codes:'5794931481add0fadf24c2ad795a6119ea05a3ed90c0effea5bd6e3b42521ebd',
};
const sha=b=>createHash('sha256').update(b).digest('hex');
const here=realpathSync(fileURLToPath(new URL('.',import.meta.url)));
const repo=resolve(here,'..','..');
const check=(c,msg)=>assert(c,msg);
check(process.argv.length===3,'usage: node sites/common-room/rebuild.mjs NEW_DIRECTORY');
const out=resolve(process.argv[2]);
const source=join(out,'input'),build=join(out,'pair');
const index=readFileSync(join(here,'inputs/files.json'));
assert.equal(sha(index),'41e0f93ccc32a1030f889d5941aefd3f19201dd04fbc5300efe8cc399d741afa','wrong input index');
const files=JSON.parse(index);
assert.equal(files.length,311);
check(dirname(out)===realpathSync(dirname(out)),'choose a real parent directory');
mkdirSync(out,{mode:0o700});
const marked=new Set();
function put(path,bytes){
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  writeFileSync(path,bytes,{flag:'wx',mode:0o600});
}
for(const {source:ref,target,size,sha256} of files){
  check(/^(?:sites|integration\/local-console\/registration\/web-art)\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(ref),'bad source');
  check(/^(tech|codes)\/(?:(?:public|drizzle)\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*|build-worker\.mjs|flock-api\.mjs)$/.test(target),'bad destination');
  check(!marked.has(target),'another entry already has that target');
  marked.add(target);
  const path=join(repo,ref);
  check(realpathSync(path)===path&&lstatSync(path).isFile()&&lstatSync(path).size===size,'missing or changed input '+ref);
  const bytes=readFileSync(path);
  assert.equal(sha(bytes),sha256,'byte mismatch '+ref);
  put(join(source,'cawmmunity.'+target),bytes);
}
// The only manifest field the packaging step reads is the name of the
// in-memory database binding. These stubs never identify a project.
for(const role of Object.keys(digests)){
  const placeholder=role==='tech'?{d1:'DB'}:{};
  put(join(source,'cawmmunity.'+role,'.openai','hosting.json'),JSON.stringify(placeholder));
}
execFileSync(process.execPath,[join(here,'build.mjs'),source,build,revision],{stdio:'inherit'});
const result=JSON.parse(readFileSync(join(build,'build.json')));
for(const [role,expected] of Object.entries(digests)){
  const worker=readFileSync(join(build,'cawmmunity.'+role,'dist/server/index.js'));
  assert.equal(sha(worker),expected,'wrong output for '+role+' — verify Node, zlib and checkout line endings');
  assert.equal(result.builds[role].worker,expected);
}
console.log('Matched both published Reading 17 workers. Only local build files were created.');
