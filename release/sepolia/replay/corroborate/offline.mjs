// Data-only handoff. Use two separate processes. The second one authenticates
// the recovered chain again, even without the first process's status files.
import assert from 'node:assert/strict';
import {mkdirSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assemble} from './stitch.mjs';
import {restore} from './restore-link.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {directory} from '../archive-recovery/rebuild.mjs';
import {run as projected} from './projected.mjs';

// For the fixed historical exercise only. Verify the observation pins with
// the operators who retained the inputs. They never select a trust root.
const pin=Object.freeze({
  "p1": "85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5",
  "p2": "f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd",
  "p3": "2d21b236f3e171b4eddf4507dc90c17d5752535babf6c885e7714124816adcee",
  "p4": "fdb0a74263aa71c158542326f7993b5d4efa7c8ec3b01854a810779d7ad8d3f2",
  "w3": "1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b",
  "w4": "916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f",
  "p5": "08a51e7267739d402b38f74c31cb6952f422613489696207b2482da4d03f6392",
  "w5": "2d59b6459cc99e599a772510d460a3063fbb932e8e01e38614304a702c65b8e8",
  "p6": "cae8da63f9988d22222efb901f387e9de2a129b19da3f59404b5291cb482387a",
  "p7": "d55bbb5e9f03d4678c27318aad4bbc77001e79cbcda36d007d327bd6c0f19fc7",
  "w7": "6f279260971665ee902c4995be87d988afb7aa8109280c15a54727395e365678",
  "alternate": "e0e5b489e0d5556b4b63972573e438c0698b91c76a133e278d01be7f45009085",
  "inventory": "944d70645e284ada28df22cd7feae829d9888707ebcb403d866ebaa9f36bd00a"
});
const source=fileURLToPath(new URL('./source.json',import.meta.url));

export function selection(root,folder,work){
  const policy=decode(snapshot(source,16384));
  assert(/^0x[0-9a-f]{64}$/.test(root)&&root===policy.root&&policy.slot===11800064&&
    policy.network===11155111,'different outside starting root');
  const path=name=>join(folder,name);
  const history='rotations-v1:'+pin.inventory+':'+join(work,'joined');
  const head=['verify','tenderly',source,history,path('point1'),pin.p1,path('point2'),pin.p2,
    path('point3'),pin.p3,pin.w3,path('point4'),pin.p4,pin.w4,path('point5'),pin.p5,pin.w5];
  const tail=[pin.p6,path('point7'),pin.p7,pin.w7];
  return {head,tail,path};
}

export async function run([mode,folder,work,root,engine,...rest]){
  assert(folder&&work&&!rest.length&&
    ((mode==='--rebuild'&&!engine)||(mode==='--verify'&&/^[a-f0-9]{64}$/.test(engine))),'arguments');
  folder=resolve(folder);
  work=resolve(work);
  assert(work!==folder&&!work.startsWith(folder+'/')&&!folder.startsWith(work+'/'),'separate inputs');
  const {head,tail,path}=selection(root,folder,work);
  directory(folder);
  const repaired=join(work,'repair');
  if(mode==='--rebuild'){
    mkdirSync(work,{mode:0o700});
    directory(work);
    const inventory=assemble(path('secondary'),path('supplement'),join(work,'joined'));
    assert(inventory.manifest===pin.inventory&&inventory.secondaryUpdates===251&&
      inventory.lockedUpdates===87&&inventory.supplementalBatches===11,'different coverage');
    const r=await restore(['--offline',repaired,path('alternative.json'),pin.alternate,
      ...head,path('point6'),...tail]);
    return {phase:'HISTORICAL_LINK_RECOVERED',slot:r.checkedSlot,height:r.checkedHeight,
      inventory:pin.inventory,rechecked:r.completeChecks,accountVerificationRequired:true,
      initialTrustEstablished:false,signingEnabled:false};
  }
  directory(work);
  const info=lstatSync(work);
  assert(info.uid===process.getuid()&&(info.mode&0o077)===0,'private work area');
  // No inventory.json, candidates.json or verified.json is consumed.
  const summary=await projected(['--pieces',path('paths'),path('accounts'),
    '--join',engine,path('body'),path('receipts'),...head,join(repaired,'gap'),...tail]);
  assert(summary.inventory===pin.inventory&&summary.scope==='HISTORICAL_ONLY'&&
    summary.snapshots.length===2&&summary.receipts===152,'historical control');
  return summary;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the independently chosen root and verifier, inputs and private workspace.');
    process.exitCode=1;
  });
}
