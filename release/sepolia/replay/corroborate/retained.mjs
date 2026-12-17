// No downloads and no replacement for an authenticated initial checkpoint.
import {retainedWindows} from './window.mjs';
try{
  const report=await retainedWindows(process.argv.slice(2));
  console.log(JSON.stringify(report,null,2));
}catch{
  console.error('INCOMPLETE. Check the chain, separate witness and storage pins, policy, history and recency.');
  process.exitCode=1;
}
