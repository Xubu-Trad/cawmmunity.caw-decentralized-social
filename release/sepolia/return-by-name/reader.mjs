// Standalone local file reader. No network provider, signer or relay.
import {readFileSync,statSync} from 'node:fs';
import {need} from '../pilot/roots.mjs';
import {json} from '../pilot/history-reader.mjs';
import {offline} from './archive.mjs';
import {readByName,recentWindow} from './return.mjs';
const [artifactsPath,archivePath,name,height,hash]=process.argv.slice(2);
try{
  need(process.argv.length===7&&/^[1-9][0-9]{0,2}$/.test(height)&&statSync(archivePath).size<=16*1024*1024,
    'Expected four.json, public local archive, name, externally selected number and hash');
  const artifacts=JSON.parse(readFileSync(artifactsPath));
  const transcript=offline(readFileSync(archivePath,'utf8'));
  const input={rpc:transcript.rpc,anchor:{number:Number(height),hash},artifacts,name};
  const report=await readByName(input);
  const recent=await recentWindow(input);
  const reads=transcript.complete();
  console.log(json({result:'PASS_WITHIN_SCOPE',reads,recent,report}));
}catch(err){
  console.error('INCOMPLETE. The supplied local history was not verified. Do not resend.');
  process.exitCode=1;
}
