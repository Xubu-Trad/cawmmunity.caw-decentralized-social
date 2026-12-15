// Re-run the fixed experiment with a second set of observations. The old
// report must still match in full before any supplemental result is shown.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha} from '../../release/sepolia/pilot/roots.mjs';
const path=x=>fileURLToPath(new URL(x,import.meta.url));
const read=x=>readFileSync(path(x),'utf8');
const pin='e418e8f6897b4ddfca61b0954612b4f5b4600a48e4ebd378b27d55211502f9ad';
const baseline='bf8fe9cfc9f495c8d56a2bc1987e722b03c34d74db9fcd81bd6e94880fba4239';
assert.equal(process.argv.length,3,'Pass the locally rebuilt four.json only');
const expected=read('../funded-consent/results.json');
let src=read('../funded-consent/simulate.mjs');
assert.equal(sha(src),pin);
assert.equal(sha(expected),baseline);
function change(before,after){
  assert.equal(src.split(before).length,2,'Ambiguous instrument location');
  src=src.replace(before,()=>after);
}
change('const output=[];',[
  'const output=[];',
  '  const audit=monitor({helper,second,reg,ledger,seller,operator,recipient,asset,token,rpc});'
].join('\n'));
change('async function refuse(args,rule,action=relay.settle,stamp=null){',[
  'async function refuse(args,rule,action=relay.settle,stamp=null,route={}){',
  '    const verify=await audit.watch(step,args[0],route);'
].join('\n'));
change("second.connect(operator).settle);","second.connect(operator).settle,null,{venue:second});");
change("venue.connect(operator).settle);",
  "venue.connect(operator).settle,null,{venue,registry:mirror,subject:mirror});");
change('    assert.deepEqual(await capture(args[0]),before);',[
  '    assert.deepEqual(await capture(args[0]),before);',
  '    await verify(receipt,rule);',
  "    if(step==='cancelled by sender'||step==='recipient refusal')await audit.clear(step,args[0],confirm,move,account);"
].join('\n'));
change("JSON.stringify({result:'PASS_WITHIN_SCOPE',scope:",
  "JSON.stringify({audit,result:'PASS_WITHIN_SCOPE',scope:");
src="import {monitor} from '../consent-review/monitor.mjs';\n"+src;
const temp=path('../funded-consent/read-'+randomUUID()+'.mjs');
writeFileSync(temp,src,{mode:0o600,flag:'wx'});
let output;
try{
  output=JSON.parse(execFileSync(process.execPath,[temp,resolve(process.argv[2])],
    {stdio:['ignore','pipe','inherit'],encoding:'utf8',timeout:240000,env:{PATH:process.env.PATH}}));
}finally{unlinkSync(temp);}
const {audit,...prior}=output;
assert.equal(JSON.stringify(prior,null,2)+'\n',expected);
const {observations,costs,clearance}=audit;
const previously=prior.output.filter(x=>x.outcome==='REFUSED');
assert.equal(observations.length,30);
assert.equal(costs.length,30);
assert.equal(clearance.length,2);
assert.equal(observations.filter(x=>x.before.source==='delivery double').length,2);
assert.deepEqual(observations.map(x=>[x.label,x.rule]),previously.map(x=>[x.label,x.rule]));
const pick=label=>observations.find(x=>x.label===label).before;
assert.equal(pick('return to seller under a new epoch').epoch,'3');
assert.equal(pick('same total different stake').stake,'0');
assert.equal(pick('same total different credit').stake,'4100000000000000000000');
const stable={scope:'LOCAL_OPT_IN_REFUSALS',parent:'65566e61e982ed49d3587c7fefdee7c9beaf4042',
  baseline,decimals:18,observations,clearance,publicTransactions:0};
const used=costs.map(x=>Number(x.gas));
const file=path('expected.json');
const original=readFileSync(file);
assert.equal(sha(original),'d700ee85735f22019ae44081a1675a59a98f6d37aad779b728c06895d7d7f103');
assert.deepEqual(stable,JSON.parse(original));
console.log(JSON.stringify({stable,variable:{minGas:Math.min(...used),maxGas:Math.max(...used),costs}},null,2));
