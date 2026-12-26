// One-operator process test. The witness has no archive, name, or network.
// It retains its own evidence across commands in a separate mount.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createConnection} from 'node:net';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {readerFiles} from './custody-reader-files.mjs';

const cli=fileURLToPath(new URL('custody-witness.mjs',import.meta.url));
export function observer(work,session,revision,run){
  const dir=join(work,'witness');
  mkdirSync(dir,{mode:0o700});
  let calls=0,arm,port,issued;
  const save=(name,value)=>{
    const dest=join(dir,name+'.json');
    writeFileSync(dest,JSON.stringify(value),{mode:0o600,flag:'wx'});
    return dest;
  };
  function check(stage,earlier,args,code=0){
    const paths=[...session.blocked,session.a.base,session.a.notes,session.b.base,session.b.notes];
    const guard=`
      import {existsSync} from 'node:fs';
      import {networkInterfaces} from 'node:os';
      if(Object.keys(networkInterfaces()).some(k=>k!=='lo')||
        JSON.parse(process.env.BLOCKED).some(p=>existsSync(p)))process.exit(86);
    `;
    const child=spawnSync('bwrap',['--unshare-user','--unshare-net','--unshare-pid','--die-with-parent',
      '--new-session','--ro-bind','/usr/lib','/usr/lib','--ro-bind','/lib','/lib','--ro-bind','/lib64','/lib64',
      '--ro-bind',process.execPath,'/node','--dev','/dev','--proc','/proc',
      ...[...readerFiles,cli].flatMap(p=>['--ro-bind',p,p]),'--bind',dir,dir,
      '--chdir',dir,'--remount-ro','/','--','/node','--import','data:text/javascript,'+encodeURIComponent(guard),
      cli,stage,dir,earlier,...(stage==='audit'?[]:['1']),...args],
      {env:{PATH:'/usr/bin:/bin',BLOCKED:JSON.stringify(paths)},encoding:'utf8',input:'',
        timeout:30000,maxBuffer:16384});
    calls++;
    if(child.status!==code)throw Error('unexpected a '+stage+' exit '+child.status);
    if(code===2){assert.equal(child.stdout,'');assert.match(child.stderr,/^INCOMPLETE/);return}
    assert.equal(child.stderr,'');
    return JSON.parse(child.stdout);
  }
  const pair=fn=>['a','b'].map((k,i)=>fn(k,i,session[k].keys));
  async function prepare(activePort,joined){
    port=activePort;
    const [kind,,round,fp]=session.a.options;
    const arrivals=pair((k,i,keys)=>save('arrival-'+k,run(k,'attend',[...keys,revision])));
    const params=['practice',revision,kind,round,fp,...joined];
    check('lock','-',[...params,...arrivals.slice().reverse()],2);
    const locked=check('lock','-',[...params,...arrivals]);
    check('issue',locked.nextPin,[],2);
    arm=check('arm',locked.nextPin,['practice']);
    // This service is still present after the second reader was reopened.
    const response=await fetch('http://127.0.0.1:'+port,{method:'POST',signal:AbortSignal.timeout(4000),
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]})});
    assert.equal((await response.json()).result,'0xaa36a7');
  }
  async function challenge(){
    const refused=await new Promise(resolve=>{
      const s=createConnection({host:'127.0.0.1',port:Number(port)});
      const finish=result=>{s.destroy();resolve(result)};
      s.once('connect',()=>finish(false)).once('error',e=>finish(e.code==='ECONNREFUSED'));
      s.setTimeout(3000,()=>finish(false));
    });
    assert(refused);
    const stopped=check('stopped',arm.nextPin,['practice']);
    issued=check('issue',stopped.nextPin,[]);
    check('issue',stopped.nextPin,[],2);
    return issued.challenge;
  }
  function finish(answers){
    const reports=pair((k,i,keys)=>save('outcome-'+k,
      run(k,'report',[...keys,revision,issued.challenge,answers[1-i]])));
    check('review',issued.nextPin,[reports[0],reports[0]],2);
    const reviewed=check('review',issued.nextPin,reports);
    const publicView=check('audit',reviewed.finalPin,[]);
    assert.deepEqual(reviewed.comparison,publicView);
    assert.equal(publicView.revision,revision);
    assert(publicView.practice&&publicView.strictlyOrderedRanges&&publicView.reciprocalRepliesMatch&&
      publicView.restoredOutputComparisonMatches&&!publicView.witnessesClaimed&&
      !publicView.independentCustody&&!publicView.builderAbsenceProved);
    const {revision:ignored,...masked}=publicView;
    return {witnessProcesses:calls,sourceReachableAfterArm:true,sourceRefusedBeforeChallenge:true,...masked};
  }
  return {prepare,challenge,finish};
}
