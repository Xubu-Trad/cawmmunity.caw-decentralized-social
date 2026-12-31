// Fixed file names, no network addresses or free-form RPC. Never put the
// challenge, answers or the requested account on a child command line.
import {readFileSync,existsSync,statfsSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {heldInputs} from './custody-intake.mjs';
import {main as holder} from './custody-holder.mjs';
import {witness} from './custody-witness.mjs';
import {first} from './custody-first.mjs';

const archive=process.env.CAW_LOCAL_ROOT,notes=process.cwd();
const slot=k=>notes+'/'+k+'.json';
const plain=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const encoder=new TextDecoder('utf8',{fatal:true});
async function run(){
  const role=process.argv[2];
  const observer=role==='witness';
  need(process.argv.length===3&&['a','b','witness'].includes(role)&&process.platform==='linux'&&
    notes!=='/'&&(observer?archive===undefined:!!archive&&existsSync(archive)),'role');
  const devices=readFileSync('/proc/self/net/dev','utf8').trim().split('\n').slice(2);
  need(devices.length===1&&devices[0].trimStart().startsWith('lo:')&&
    Object.keys(networkInterfaces()).every(k=>k==='lo'),'external interface present');
  const mounts=readFileSync('/proc/self/mountinfo','utf8').split('\n').map(line=>line.split(' '));
  const mounted=(name,mode)=>mounts.some(r=>r[4]===name&&r[5]?.split(',').includes(mode));
  need(mounted('/','ro')&&mounted(notes,'rw')&&(observer||mounted(archive,'ro')),'isolation');
  const input=readFileSync(0);
  need(input.length>0&&input.length<=8192,'request size');
  const x=parseBoundedJson(encoder.decode(input),8192);
  function only(keys){
    const fields=['op',...keys.split(' ').filter(Boolean)];
    need(x&&typeof x==='object'&&plain(Object.keys(x).sort(),fields.sort())&&
      Object.values(x).every(v=>typeof v==='string'&&v.length>0&&v.length<=128),'request fields');
  }
  if(x.op==='probe'){
    only('');
    return {privateOutput:true,role,archive:observer?'absent':'read-only',interfaces:['lo'],
      storage:statfsSync(notes).type===0x01021994?'tmpfs':'other',independentCustody:false};
  }
  if(observer){
    const {op,prior,error}=x;
    if(op==='lock'){
      only('run revision kind round reference a b seal error');
      return witness(['lock',notes,'-',error,x.run,x.revision,x.kind,x.round,x.reference,
        x.a,x.b,x.seal,slot('a-arrival'),slot('b-arrival')]);
    }
    if(op==='arm'||op==='stopped'){
      only('prior error observation');
      return witness([op,notes,prior,error,x.observation]);
    }
    if(op==='issue'||op==='review'){
      only('prior error');
      return witness([op,notes,prior,error,...(op==='review'?[slot('a-report'),slot('b-report')]:[])]);
    }
    if(op==='freeze'){
      only('issued error');
      return first([op,notes,x.issued,error]);
    }
    only('issued pairPin finalPin');
    need(op==='audit','witness operation');
    return first([op,notes,x.issued,x.pairPin,x.finalPin]);
  }
  const base='kind round reference',mode=role==='a'?'records':'held';
  const args=[x.kind,mode,x.round,x.reference,archive];
  need(['example-paths','trial-legacy-zero','trial-paths'].includes(x.kind),'ordinary archive');
  if(x.op==='select'){
    only(base+' backup name');
    need(/^[a-z0-9]{1,64}$/.test(x.name),'name');
    const saved=await heldInputs(...args);
    need(x.backup===saved.backupPin,'earlier backup');
    return saved.standalone(x.name);
  }
  if(x.op==='solo'){
    only(base+' backup');
    return holder(['restore-alone','solo',...args,x.backup]);
  }
  const attendance=base+' revision cardPin a b seal';
  const evidence=[role,...args,slot('card'),x.cardPin,x.a,x.b,x.seal];
  if(x.op==='attend'){
    only(attendance);
    return holder(['attend',...evidence,x.revision]);
  }
  if(x.op==='report'){
    only(attendance+' challenge peer');
    return holder(['report',...evidence,x.revision,x.challenge,x.peer]);
  }
  need(['hold','release','open'].includes(x.op),'holder operation');
  only(attendance+' challenge issued backup'+(x.op==='hold'?'':' pairPin'));
  return first([x.op,notes,x.issued,...(x.op==='hold'?[]:[x.pairPin]),
    x.challenge,x.revision,x.backup,...evidence]);
}

run().then(privateResult).catch(()=>{process.exitCode=2});
