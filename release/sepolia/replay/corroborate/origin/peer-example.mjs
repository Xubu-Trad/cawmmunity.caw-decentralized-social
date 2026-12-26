// Historical exercise only. Never supply these example pins for a new start.
import assert from 'node:assert/strict';
import {copyFileSync,mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {check} from './peer-start.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const old=join(root,'corroboration');
export const fresh=join(root,'peer-cycle');
export const pins=Object.freeze({
  "p": "eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648",
  "hk": "bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053",
  "old": "e9519758b845cb2a5a5dddb021ac7c81a6e6cfad56e93fcfbe7f1256ad2fe1b1",
  "wd": "0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81",
  "wdstart": "fb779cfb3cdae8b7f147886cbf373b9a8a3790bed849ae52c488f00970f4eed0",
  "links": "ae64dc72291ec3f21f266acbbe8bb361d5aeeddd707b64ca48cbb70e1aa57ea4",
  "v": "67ccc9ae40aaf445ebba782c914c60f688403036e172054ecf55d86ada7729ff",
  "head": "1f8ca6543cb02e3d2f6c0b8b35044ade1cba8775077f0f17ca98127952897de1",
  "signed": "6e3aeddf161951844d43b35f1c7582da8f396480a1eeed4c9aa1a233b1a37f48",
  "parents": "66dc7d458d92bcc62f59b41baf4a04659e67ebf231bd8d20b63d7c1113ed9d06",
  "wdproof": "fd7ca7e6c0e9fea7b938c52a54073f742cdfab414481461628db02f570ee0a7f",
  "carry": "6dbf5b840bfc92422ebf002365b479b4f22b899216ad6050bfa1bbc3361f9597",
  "endProof": "df54c7292b1684da48b466e0f1bbd9ea86ec759d9f01c1ca5a6563fbf62768f5",
  "later": "35c47e5d77afd0acb8c490bc2e3a36997555f8ac6c9c4a83adf843353507b87f",
  "p12": "d3e4e6c66f8aa4a4009ff7eed3eff0292f346dd2d465d8756c5920e1e78efaf9",
  "w12": "dda7e09e0ac24e9993ab066603d2204b1a280f78af1e501201e9bd56af4a4b2d"
});

export function sample(){
  // The earlier folder also has a short check called when-recent.json.
  // Use the actual eleventh acceptance record and keep both originals intact.
  const prior=mkdtempDisposableSync(join(tmpdir(),'prior-'));
  try{
    for(const k of ['origin','header','later'])copyFileSync(join(old,k+'.json'),join(prior.path,k+'.json'));
    copyFileSync(join(old,'eleven-recent.json'),join(prior.path,'when-recent.json'));
    const outside=[join(old,'other-holder.json'),pins.wd,'1797824934',join(old,'extended.json'),
      pins.links,pins.wdstart,pins.wdproof,'--current-inputs'];
    const base=['sample','historical','15',join(root,'origins.json'),pins.p,
      join(root,'header-source.json'),pins.hk,prior.path,pins.old,fresh,pins.v,
      pins.head,pins.signed,pins.parents,'-',pins.carry];
    return {outside,base,old:prior.path,close:()=>prior.remove()};
  }catch(e){prior.remove();throw e}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const x=sample();
  try{
    const tail=process.argv.slice(2);
    assert(tail.length===0||tail[0]==='--long','optional complete chain');
    const extra=tail.length?['--',pins.endProof,pins.later,'12','tenderly',...tail.slice(1),
      join(fresh,'twelve'),pins.p12,pins.w12]:[];
    const report=await check([tail.length?'joined':'short',...x.outside,...x.base,...extra]);
    console.log(JSON.stringify(report,null,2));
  }catch{
    console.error('INCOMPLETE. Check retained observations, history and witness inputs.');
    process.exitCode=2;
  }finally{x.close()}
}
