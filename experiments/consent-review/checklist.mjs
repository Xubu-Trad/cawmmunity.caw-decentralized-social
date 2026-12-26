// Node 24. Create a stand-alone offline preview, never change the evidence.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {extract} from './approvals.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const sha=(s,to)=>createHash('sha256').update(s).digest(to);
const raw=read('expected.json');
assert.equal(sha(raw,'hex'),'d700ee85735f22019ae44081a1675a59a98f6d37aad779b728c06895d7d7f103','review the new evidence before rebuilding');
const data=extract(JSON.parse(raw));
const script=read('approvals.mjs').replace(/^export /gm,'')+
  '\nconst cases='+JSON.stringify(data)+';\n'+read('checklist.js');
const css=read('checklist.css');
assert(!/<\/script/i.test(script)&&!/<\/style/i.test(css));
const html=read('checklist.template.html').replace('@SCRIPT_HASH@',sha(script,'base64'))
  .replace('@STYLE_HASH@',sha(css,'base64')).replace('@SCRIPT@',()=>script).replace('@STYLE@',()=>css);
assert(process.argv.length===3,'node checklist.mjs NEW_FILE.html');
const out=resolve(process.argv[2]);
assert(out.endsWith('.html'));
writeFileSync(out,html,{mode:0o600,flag:'wx'});
console.log(sha(html,'hex'));
