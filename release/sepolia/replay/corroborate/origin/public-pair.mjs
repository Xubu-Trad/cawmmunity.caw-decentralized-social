// Public samples only. A pair of files alone cannot prove a process exit.
// Keep this explanation visible even on success. Never overwrite a file.
import assert from 'node:assert/strict';
import {closeSync,constants,fsyncSync,lstatSync,openSync,readFileSync,readdirSync} from 'node:fs';
import {encode,store} from './collect.mjs';

const notice='READ-FIRST.txt';
const caution=Buffer.from(
  'Public Sepolia downloads only. These files cannot prove the download finished.\n'+
  'Require exit 0 and the matching terminal report. If unsure, stop. Keep the originals separate.\n'+
  '公開 Sepolia のデータです。ファイルがあっても、処理が完了したとは限りません。\n'+
  '終了コード 0 と端末の結果を確認してください。不明な場合は作業を止め、元のファイルを別に保管してください。\n');
const allowed=['publicnode','lodestar'];

function syncDirectory(){
  if(process.platform!=='linux')return false;
  const fd=openSync('.',constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{fsyncSync(fd)}finally{closeSync(fd)}
  return true;
}

export function checkEmpty(){
  assert.deepEqual(readdirSync('.'),[]);
  if(process.platform==='linux'){
    const dir=lstatSync('.');
    assert(dir.isDirectory()&&dir.uid===process.getuid()&&!(dir.mode&0o022));
  }
}

export function writePublicPair(kind,packets){
  const edge=kind==='boundary';
  assert(edge||kind==='early');
  assert(Array.isArray(packets)&&packets.length===2);
  const payload=packets.map((p,i)=>{
    assert(p.label===allowed[i]&&p.chain===11155111&&
      p.schema===(edge?'caw/sepolia/boundary-public/1':'caw/sepolia/direct-finality/1'));
    const name=edge?'boundary-'+p.label+'.json':p.label+'-early.json';
    const bytes=encode(p);
    assert(bytes.length<=(edge?262144:1048576));
    return {name,bytes};
  });
  const saved=[];
  const put=(name,bytes)=>{
    const digest=store(name,bytes);
    const stat=lstatSync(name,{bigint:true});
    saved.push({name,bytes,stat});
    return digest;
  };
  checkEmpty();
  put(notice,caution);
  syncDirectory();
  const pins=payload.map(p=>put(p.name,p.bytes));
  const directorySynced=syncDirectory();
  assert.deepEqual(readdirSync('.').sort(),saved.map(p=>p.name).sort());
  for(const {name,bytes,stat} of saved){
    const f=lstatSync(name,{bigint:true});
    assert(f.isFile()&&f.nlink===1n&&f.ino===stat.ino&&f.dev===stat.dev&&f.size===BigInt(bytes.length));
    assert(readFileSync(name).equals(bytes));
  }
  return {pins,directorySynced,originalSaveProved:false};
}
