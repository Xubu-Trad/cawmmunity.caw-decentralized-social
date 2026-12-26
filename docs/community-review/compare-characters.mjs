// Run on the review checkout. A second clean tree can supply two inert
// historical evidence files. No module from that tree is ever imported.
import {constants,openSync,fstatSync,readFileSync,closeSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {rehearsal} from './character-history.mjs';
import {checked} from './review.mjs';
import {compareCounts,replay,controls} from './character-review.mjs';

function acquire(root,name){
  const dest=resolve(realpathSync(root),name);
  if(!constants.O_NOFOLLOW||realpathSync(dest)!==dest)throw new Error('direct local files only');
  const fd=openSync(dest,constants.O_NOFOLLOW|constants.O_RDONLY|constants.O_NONBLOCK);
  try{
    const st=fstatSync(fd);
    if(!st.isFile()||st.size<=0||st.size>262144)throw new Error('retained evidence file');
    return readFileSync(fd);
  }finally{closeSync(fd)}
}
export function decision(read){
  const scope=checked();
  if(scope.round!=='9de0f40c10143465d45448921d918582e30676ac2fcd156484b70f0effafeef8'||
    !scope.rows.includes('09')||!scope.openConflicts.includes('C-004'))throw new Error('changed round');
  return {question:'09',conflict:'C-004',round:scope.round,
    ...compareCounts(),demonstration:rehearsal(),recorded:read?replay(read):'NOT RUN',
    damagedCopiesRejected:read?controls(read):'NOT RUN',actionByteLimitAdopted:false,communityAgreementEstablished:false,signingEnabled:false,
    releaseAuthorized:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    if(args.length&&!(args[0]==='--evidence'&&args.length===2))throw new Error('usage');
    const value=decision(args.length?n=>acquire(args[1],n):null);
    console.log(JSON.stringify({node:process.version,unicode:process.versions.unicode,
      icu:process.versions.icu,...value},null,2));
  }catch{
    console.error('INCOMPLETE. Recheck the round, runtime and byte-exact retained files.');
    process.exitCode=2;
  }
}
