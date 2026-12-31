// Explicit test-only diagnostics. Use only with the two built-in fictional
// examples. No command accepts a holder folder or a participant identity.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readlinkSync,readdirSync,realpathSync,statfsSync} from 'node:fs';
import {basename,dirname,join} from 'node:path';

const env={HOME:'/nonexistent',LANG:'C',LC_ALL:'C',TZ:'UTC',PATH:dirname(process.execPath)+':/usr/bin:/bin'};

function snapshot(root){
  const hash=createHash('sha256');
  const visit=path=>{
    const f=lstatSync(path,{bigint:true});
    hash.update(JSON.stringify([basename(path),...[f.dev,f.ino,f.mode,f.nlink,f.size,f.ctimeNs,f.mtimeNs].map(String)]));
    if(f.isDirectory()){
      const list=readdirSync(path).sort();
      hash.update(JSON.stringify(list));
      for(const file of list)visit(join(path,file));
    }else if(f.isSymbolicLink())hash.update(readlinkSync(path));
    else{assert(f.isFile());hash.update(readFileSync(path))}
  };
  visit(root);
  return hash.digest('hex');
}

export function measure(root,kind){
  assert(process.platform==='linux'&&(process.umask()&0o077)===0o077);
  assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
  assert(['archive','witness'].includes(kind)&&/^\/dev\/shm\/caw-(?:precheck|verified-example)-[a-zA-Z0-9]+$/.test(root));
  assert(realpathSync(root)===root&&statfsSync(root).type===0x01021994);
  let attempts=0,full=0,refusals=0,byteOnly=0;
  function run(program,args,options){
    assert.equal(program,'python3');
    assert(args[0]==='-I'&&args[1]==='-B'&&options.cwd.startsWith(root+'/'));
    const before=snapshot(root);
    const child=spawnSync('/usr/bin/python3',['-I','-B',join(import.meta.dirname,'fixture_guard.py'),...args],
      {...options,env});
    assert(!child.error&&!child.signal&&child.stderr==='','guard or reader incomplete');
    assert(before===snapshot(root),'fixture changed');
    if(child.status===0){
      if(basename(args[2])==='archive_check.py')byteOnly++;
      else full++;
    }else{assert.equal(child.status,2);refusals++}
    attempts++;
    return child;
  }
  function report(){
    assert.deepEqual([attempts,full,refusals,byteOnly],kind==='archive'?[70,4,66,0]:[50,6,30,14]);
    console.log(JSON.stringify({kind,attempts,full,refusals,byteOnly,
      fixtureChanges:0,socketControlsDenied:attempts*3,syntheticOnly:true,independentCustody:false}));
  }
  return {run,report};
}
