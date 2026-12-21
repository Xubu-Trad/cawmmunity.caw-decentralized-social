// Offline launchers for differently held input sets. No project checkout,
// source service or output from the other reader is mounted with the data.
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {realpathSync,lstatSync,statfsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {readerFiles} from '../logbook/custody-reader-files.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {differentArrival,differentReport} from '../logbook/custody-dual.mjs';
import {worker} from './isolated-read.mjs';

const here=file=>fileURLToPath(new URL('../logbook/'+file,import.meta.url));
const entry=here('custody-receipts.mjs');

export function receipts(folder){
  const guard=`
    import {readFileSync,readdirSync} from 'node:fs';
    if(readdirSync('.').sort().join(',')!=='blocks.ndjson,proofs.ndjson,receipts.ndjson')process.exit(86);
    if(readFileSync('/proc/self/net/dev','utf8').trim().split('\\n').slice(2)
        .some(line=>!/^\\s*lo:/.test(line)))process.exit(86);
  `;
  const paths=[...readerFiles,entry,here('custody-comparison.mjs')];
  const data=['blocks.ndjson','proofs.ndjson','receipts.ndjson'];
  return ['/usr/bin/bwrap',['--unshare-user','--unshare-net','--unshare-pid','--die-with-parent',
    '--new-session','--cap-drop','ALL','--clearenv','--ro-bind','/usr/lib','/usr/lib',
    '--ro-bind','/lib','/lib','--ro-bind','/lib64','/lib64','--ro-bind',process.execPath,'/node',
    '--dev','/dev','--proc','/proc',...paths.flatMap(p=>['--ro-bind',p,p]),
    ...data.flatMap(p=>['--ro-bind',join(folder,p),join('/inputs',p)]),
    '--chdir','/inputs','--remount-ro','/','--','/node','--import','data:text/javascript,'+
    encodeURIComponent(guard),entry]];
}


export function ready(folder,kind){
  need(['body','receipts'].includes(kind)&&process.platform==='linux'&&
    typeof folder==='string'&&folder.length<2000&&folder===resolve(folder)&&folder===realpathSync(folder),
    'reader selection');
  const s=lstatSync(folder);
  need(s.isDirectory()&&s.uid===process.getuid()&&!(s.mode&0o077),'private directory');
  for(const k of kind==='body'?['blocks','proofs']:['blocks','proofs','receipts']){
    const f=lstatSync(join(folder,k+'.ndjson'));
    need(f.isFile()&&f.nlink===1&&f.uid===process.getuid()&&!(f.mode&0o077)&&
      f.size>0&&f.size<=8388608,'private input');
  }
  const {type}=statfsSync(folder);
  return /^\/(tmp|var\/tmp|run|dev\/shm)(\/|$)/.test(folder)||[0x01021994,0x858458f6].includes(type);
}

// Each launch reopens the selected inputs. No cache across the cutoff.
export function launch(folder,kind,mode,policy,round,fp,more,input=''){
  ready(folder,kind);
  const [exe,args]=kind==='body'?worker(folder,true,'custody_execute.py'):receipts(folder);
  const child=spawnSync(exe,[...args,mode,'/inputs',policy,round,fp,...more],
    {env:{},cwd:folder,encoding:'utf8',maxBuffer:1<<20,timeout:300000,input});
  need(child.status===0&&!child.error&&!child.signal&&!child.stderr,'incomplete reader');
  const output=JSON.parse(child.stdout);
  need(output.privateOutput===true&&output.views===166&&output.outageWitnessed===false&&
    output.scope===(kind==='body'?'LOCAL_EXECUTED_BODIES':'LOCAL_RECEIPTS_ONLY'),'reader scope');
  return output;
}

export function operate([kind,mode,folder,policy,round,fp,...more]){
  need(!process.stdout.isTTY&&['canonical','retained-zero'].includes(policy),'private output');
  if(['seal','book','answer','name','check'].includes(mode)){
    let input='';
    if(mode==='name'){
      need(!process.stdin.isTTY,'private stdin');
      input=selection()+'\n';
    }
    return launch(folder,kind,mode,policy,round,fp,more,input);
  }
  const open=mode==='reopen';
  need((open||mode==='report')&&more.length===(open?3:5),'operation');
  const [rev,a,b,challenge,other]=more;
  const args=kind==='receipts'?[a,b]:[b,a];
  const tmp=ready(folder,kind);
  const checked=launch(folder,kind,open?'seal':'check',policy,round,fp,
    open?[]:[...args,challenge,other]);
  const row=differentArrival(rev,policy,kind,round,fp,a,b,checked.seal,tmp);
  return open?row:differentReport(row,challenge,other,checked);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(operate(process.argv.slice(2)))}catch{
    console.error('INCOMPLETE. Check the private archive, prior pins, isolated runtime and challenge.');
    process.exitCode=2;
  }
}
