// Informational prerequisite check, independent of CAW data. No network,
// auto-install, signing, learned paths or recovery inputs. Run on Linux.
import {createRequire} from 'node:module';
import {readFileSync,realpathSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

const origin=path=>fileURLToPath(new URL(path,import.meta.url));
const consoleRoot='../../../../integration/local-console/';
const bound='@noble/curves/bls12-381';

// This checks module resolution in a trusted checkout. It is not a
// substitute for verifying the lockfile and the installed code.
function resolution(){
  const require=createRequire(origin(consoleRoot+'package.json'));
  const pkg='node_modules/@noble/curves';
  const read=p=>JSON.parse(readFileSync(origin(consoleRoot+p),'utf8'));
  const version=read('package-lock.json').packages[pkg].version;
  const dir=origin(consoleRoot+pkg);
  const found=realpathSync(require.resolve(bound));
  return found.startsWith(realpathSync(dir)+'/')&&version==='1.2.0'&&
    read(pkg+'/package.json').version===version;
}

function command(dir,argv){
  const p=spawnSync('go',argv,{cwd:origin(dir),timeout:180000,
    env:{...process.env,GOENV:'off',GOFLAGS:'',GOWORK:'off',GOPROXY:'off',GOTOOLCHAIN:'local',
      CGO_ENABLED:'0',GOVCS:'*:off',GOAUTH:'off',GOTELEMETRY:'off'},maxBuffer:65536,stdio:['ignore','pipe','pipe']});
  if(p.error||p.signal||p.status!==0)return false;
  return argv[0]!=='version'||/^go version go1\.27\.5 linux\//.test(p.stdout.toString());
}
export function review(resolveLibrary=resolution,run=command){
  const attempt=fn=>{try{return fn()===true}catch{return false}};
  const library=attempt(resolveLibrary);
  const go=attempt(()=>run('./',['version']));
  const compile=(cwd,target)=>go&&attempt(()=>run(cwd,['build','-mod=readonly','-o','/dev/null',target]));
  const execution=compile('../geth/','../corroborate/lineage.go');
  const consensus=compile('../onboard/chain/','.');
  const source=rel=>compile('../onboard/chain/','../../corroborate/origin/'+rel);
  const roster=source('roster/verify.go'),native=source('native/derive.go');
  return {library,go,execution,consensus,roster,native,
    ready:library&&go&&execution&&consensus&&roster&&native,
    testsRun:0,proofAccepted:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const r=review();
  console.log(JSON.stringify({node:process.version,...r}));
  if(!r.library)console.error('From the repository root install the lock in integration/local-console with npm ci --ignore-scripts --no-audit --no-fund. See REVIEW.md.');
  if(!r.go)console.error('The full comparison needs Go 1.27.5 on Linux. See REVIEW.md.');
  else if(!r.execution||!r.consensus||!r.roster||!r.native)console.error('Offline build incomplete. Check the geth and onboard/chain module caches. See REVIEW.md.');
  if(process.version!=='v24.20.0')console.error('Record your Node version. The comparison below used v24.20.0.');
  if(!r.ready)process.exitCode=2;
}
