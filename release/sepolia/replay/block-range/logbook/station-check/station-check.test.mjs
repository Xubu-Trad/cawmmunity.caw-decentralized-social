import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {inspect} from './station-check.mjs';

const top='Inter-|   Receive                                                |  Transmit\n'+
 ' face |bytes packets errs drop fifo frame compressed multicast|bytes packets errs drop fifo colls carrier compressed\n';
const iface=name=>' '+name+': '+Array(16).fill('0').join(' ')+'\n';
const ordinary=top+iface('lo');
const mounts='1 0 8:1 / / rw,relatime shared:1 - ext4 /dev/sample rw\n'+
 '2 1 0:2 / /proc rw,nosuid - proc proc rw\n'+
 '3 1 0:3 / /sys rw,nosuid,nodev - sysfs sysfs rw\n'+
 '4 1 0:4 / /run rw,nosuid - tmpfs tmpfs rw\n';
const share=fs=>'55 1 1:5 / /outside/a-private-name\\040folder rw,nodev master:21 - '+fs+' example-private-source rw\n';
const files=['/proc/self/net/dev','/proc/self/mountinfo','/proc/1/net/dev','/proc/1/mountinfo'];
const syms=['/proc/self/ns/net','/proc/1/ns/net','/proc/self/ns/mnt','/proc/1/ns/mnt'];
function sample(entries={},links={},env=[]){
  return {linux:true,root:false,has:key=>env.includes(key),
    read:path=>{
      assert(files.includes(path));
      const v=Object.hasOwn(entries,path)?entries[path]:path.endsWith('net/dev')?ordinary:mounts;
      if(v===false)throw Error('unexpected-a-private-name '+path);
      return v;
    },
    link:path=>{
      assert(syms.includes(path));
      if(links[path]===false)throw Error('example-private-source');
      return links[path]??(path.split('/').at(-1)+':[148810023]');
    }};
}
function expect(view,flags){
  const result=inspect(view);
  assert.deepEqual(result,{scope:'LOCAL_SCREEN_ONLY',decision:flags.length?'STOP_AND_REVIEW':'NEEDS_WITNESS',
    flags:[...flags].sort(),isolationProved:false,custodyProved:false,shutdownAuthorized:false});
  assert.doesNotMatch(JSON.stringify(result),/a-private-name|example-private-source|\/proc|148810023|outside|SSH_|9p/);
}

test('ordinary guest still requires witness and manual checks',()=>{
  expect(sample(),[]);
  expect({...sample(),root:true},['PRIVILEGED_OR_WRAPPED']);
  expect({...sample(),linux:false},['LINUX_REQUIRED']);
});
test('command-only namespace does not hide host connection from the comparison',()=>{
  expect(sample({'/proc/1/net/dev':ordinary+iface('spare99')},{'/proc/1/ns/net':'net:[4]'}),
    ['EXTRA_INTERFACE','NETWORK_VIEW_DIFFERS']);
  expect(sample({},{'/proc/self/ns/net':'net:[4]'}),['NETWORK_VIEW_DIFFERS']);
  expect(sample({'/proc/self/net/dev':ordinary+iface('spare-without-ip')}),['EXTRA_INTERFACE']);
});
test('a share outside the shell mount namespace is still visible in the guest view',()=>{
  expect(sample({'/proc/1/mountinfo':mounts+share('9p')},{'/proc/1/ns/mnt':'mnt:[88]'}),
    ['MOUNT_VIEW_DIFFERS','SHARE_OR_USERSPACE_MOUNT']);
  expect(sample({},{'/proc/self/ns/mnt':'mnt:[91]'}),['MOUNT_VIEW_DIFFERS']);
});
test('detect redirected drive or user mount regardless of path or spelling',()=>{
  for(const fs of ['drvfs','9p','CIFS','virtiofs','fuse.sshfs','fuseblk','fuse','fuse.vmhgfs-fuse',
    'nfs','nfs4','smb3','ceph','vboxsf','davfs2'])
    expect(sample({'/proc/self/mountinfo':mounts+share(fs)}),['SHARE_OR_USERSPACE_MOUNT']);
  for(const fs of ['overlay','autofs','new-driver'])
    expect(sample({'/proc/1/mountinfo':mounts+share(fs)}),['OTHER_FILESYSTEM']);
});
test('flag a repeated device or a local subtree whose origin requires inspection',()=>{
  for(const file of [share('ext4').replace('1:5','8:1'),share('btrfs').replace('1:5 / ','1:5 /part ')])
    expect(sample({'/proc/1/mountinfo':mounts+file}),['LOCAL_SUBTREE_OR_REPEAT']);
});
test('partial, empty and oversized mount tables fail closed',()=>{
  for(const value of [false,'','/a-private-name\n',mounts.slice(1),mounts.slice(0,-1),mounts+mounts,
    mounts.replace(' - ',' '),mounts.replace(' / / ',' / /temp '),mounts.replace('8:1','a:b'),
    mounts+'X'.repeat(1048576)+'\n'])expect(sample({'/proc/1/mountinfo':value}),['MOUNTS_UNREADABLE']);
});
test('partial or missing interfaces never imply an offline guest',()=>{
  for(const value of [false,'',top,ordinary+iface('lo'),ordinary.slice(0,-1),ordinary.slice(0,-7)+'\n',
    ordinary.replace('face','?'),ordinary.replace('0','-'),ordinary.replace('lo','')])
    expect(sample({'/proc/self/net/dev':value}),['INTERFACES_UNREADABLE']);
});
test('denied namespace reads never suppress other objections',()=>{
  expect(sample({'/proc/1/net/dev':false,'/proc/self/mountinfo':mounts+share('drvfs')},
    {'/proc/1/ns/net':false,'/proc/1/ns/mnt':false}),
    ['NAMESPACE_UNREADABLE','INTERFACES_UNREADABLE','SHARE_OR_USERSPACE_MOUNT']);
  expect(sample({},{'/proc/1/ns/mnt':'mnt:[-1]'}),['NAMESPACE_UNREADABLE']);
});
test('environment warnings use only the presence of known variable names',()=>{
  expect(sample({}, {},['WSL_INTEROP','ALL_PROXY','SSH_AGENT_PID','SSH_AUTH_SOCK','LISTEN_FDS']),
    ['HOST_INTEGRATION_HINT','PROXY_OR_FORWARDING_HINT']);
  expect(sample({}, {},['WSL2_GUI_APPS_ENABLED']),['HOST_INTEGRATION_HINT']);
  expect(sample({}, {},['no_proxy','NO_PROXY','UNRELATED']),[]);
});
test('no CLI file or guest selector and no echo of arguments',()=>{
  const script=fileURLToPath(new URL('./station-check.mjs',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[script,'a-private-name'],{stdio:'pipe'}),e=>
    e.status===2&&e.stdout.length===0&&e.stderr.toString().trim()==='No arguments accepted.');
});
