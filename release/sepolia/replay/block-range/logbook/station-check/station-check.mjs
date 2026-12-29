// Optional, local rehearsal check. Run on a dedicated Linux guest in the
// normal shell, never inside the per-command network namespace. An absence
// of visible warnings is not evidence of isolation, custody or a restart.
import {openSync,readSync,closeSync,readlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const local=new Set('ext2 ext3 ext4 xfs btrfs f2fs zfs'.split(' '));
const system=new Set(('proc sysfs cgroup cgroup2 devpts devtmpfs tmpfs ramfs pstore bpf debugfs '+
  'tracefs configfs securityfs fusectl hugetlbfs mqueue binfmt_misc efivarfs selinuxfs').split(' '));

function lines(raw){
  if(typeof raw!=='string'||!raw.endsWith('\n')||raw.includes('\0')||raw.length>1048576)
    throw Error('incomplete');
  const rows=raw.slice(0,-1).split('\n');
  if(!rows.length||rows.length>4096||rows.some(line=>!line.length||line.length>32768))
    throw Error('incomplete');
  return rows;
}

function interfaces(data,add){
  const [first,second,...entries]=lines(data);
  if(!/^Inter-\|\s*Receive\s*\|\s*Transmit/.test(first)||!/^\s*face\s*\|/.test(second)||!entries.length)
    throw Error('interface table');
  let loopback=false;
  for (const line of entries) {
    const row=/^\s*([^:\s]+):\s*(\d+(?:\s+\d+){15})\s*$/.exec(line);
    if(!row)throw Error('interface row');
    if(row[1]!=='lo')add('EXTRA_INTERFACE');
    else if(loopback)throw Error('repeated interface');
    else loopback=true;
  }
  if(!loopback)throw Error('no loopback');
}

function mounts(data,add){
  const ids=new Set(),disks=new Set();
  let roots=0;
  for (const line of lines(data)){
    const cols=line.split(' '),sep=cols.indexOf('-',6);
    if(sep<6||cols.length!==sep+4||!cols.every(Boolean)||!/^\d+$/.test(cols[0])||
        !/^\d+$/.test(cols[1])||!/^\d+:\d+$/.test(cols[2])||
        !cols[3].startsWith('/')||!cols[4].startsWith('/')||ids.has(cols[0]))throw Error('mount row');
    ids.add(cols[0]);
    if (cols[4]==='/')roots++;
    const fs=cols[sep+1].toLowerCase();
    // Test the filesystem type, not a conventional path such as /mnt/c.
    if(/^(9p|drvfs|virtiofs|vboxsf|vmhgfs|fuse(?:blk)?(?:\..+)?|nfs4?|cifs|smb3?|smbfs|afs|ceph|davfs2|glusterfs)$/.test(fs)){
      add('SHARE_OR_USERSPACE_MOUNT');
    }else if(local.has(fs)){
      if(cols[3]!=='/'||disks.has(cols[2]))add('LOCAL_SUBTREE_OR_REPEAT');
      disks.add(cols[2]);
    }else if(!system.has(fs)||cols[4]==='/')add('OTHER_FILESYSTEM');
  }
  if(roots!==1)throw Error('root mount');
}

function read(path){
  // Proc files normally report zero length. A bounded read must reach EOF.
  const fd=openSync(path,'r');
  try{
    const buf=Buffer.alloc(1048577);
    let n=0;
    while(n<buf.length){
      const size=readSync(fd,buf,n,buf.length-n,null);
      if(size===0)return new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,n));
      n+=size;
    }
    throw Error('oversized');
  }finally{closeSync(fd)}
}

const systemView={linux:process.platform==='linux',root:process.geteuid?.()===0,
  read,link:readlinkSync,has:key=>Object.hasOwn(process.env,key)};

// An injectable view supports repeatable controls. The CLI never accepts
// caller-selected paths, evidence, guest IDs or manufactured views.
export function inspect(view=systemView){
  const flags=new Set(),add=v=>flags.add(v);
  if(!view.linux)add('LINUX_REQUIRED');
  else{
    if(view.root)add('PRIVILEGED_OR_WRAPPED');
    for (const ns of ['net','mnt']){
      try{
        const a=view.link('/proc/self/ns/'+ns),b=view.link('/proc/1/ns/'+ns);
        const pattern=new RegExp('^'+ns+':\\[\\d+\\]$');
        if(!pattern.test(a)||!pattern.test(b))throw Error('namespace');
        if(a!==b)add(ns==='net'?'NETWORK_VIEW_DIFFERS':'MOUNT_VIEW_DIFFERS');
      }catch{add('NAMESPACE_UNREADABLE')}
    }
    // Inspect both even if one is masked or unreadable. A clean shell may be
    // sitting inside a guest that still has an adapter or mounted host drive.
    for (const scope of ['self','1']){
      try{interfaces(view.read('/proc/'+scope+'/net/dev'),add)}
      catch{add('INTERFACES_UNREADABLE')}
      try{mounts(view.read('/proc/'+scope+'/mountinfo'),add)}
      catch{add('MOUNTS_UNREADABLE')}
    }
    if(['WSL_INTEROP','WSL2_GUI_APPS_ENABLED'].some(view.has))add('HOST_INTEGRATION_HINT');
    if(['ALL_PROXY','HTTP_PROXY','HTTPS_PROXY','all_proxy','http_proxy','https_proxy',
        'SSH_AUTH_SOCK','SSH_CONNECTION','SSH_CLIENT','LISTEN_FDS'].some(view.has))add('PROXY_OR_FORWARDING_HINT');
  }
  // Never print the source rows, exception, address, mount path, owner or pin.
  return {scope:'LOCAL_SCREEN_ONLY',decision:flags.size?'STOP_AND_REVIEW':'NEEDS_WITNESS',
    flags:[...flags].sort(),isolationProved:false,custodyProved:false,shutdownAuthorized:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length!==2){console.error('No arguments accepted.');process.exitCode=2}
  else try{
    const result=inspect();
    console.log(JSON.stringify(result));
    if(result.flags.length)process.exitCode=2;
  }catch{
    console.error('STOP_AND_REVIEW. No local check completed.');
    process.exitCode=2;
  }
}
