// One local checkout, fabricated records, no listener or user files.
// Only fixed labels and counts leave this runner. Run a reviewed checkout.
import {run} from 'node:test';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {summarize} from './summary.mjs';

const specs=['source-window','stored-source','transfer-boundaries'];
async function main(){
  if(process.argv.length!==2||!process.execArgv.includes('--permission')||
    !process.versions.node.startsWith('24.')||process.env.NODE_OPTIONS){
    console.error('Use Node 24 with --permission --allow-fs-read=. from a clean checkout. No arguments.');
    process.exitCode=2;return;
  }
  const files=specs.map(stem=>fileURLToPath(new URL('../'+stem+'.test.mjs',import.meta.url)));
  const summary=await summarize(run({files,isolation:'none',concurrency:1}),files.map(f=>resolve(f)));
  console.log(summary.line);
  if(!summary.complete)process.exitCode=2;
}
main().catch(()=>{
  console.error('Software check incomplete. Check the local inputs. Keep raw errors private.');
  process.exitCode=2;
});
