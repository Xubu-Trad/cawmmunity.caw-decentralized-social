import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {code} from './study.mjs';

import {checkRepair} from './request-cases.mjs';

function fixture(path,digest){
  const file=readFileSync(new URL('../corroborate/reference-window/'+path,import.meta.url));
  if(createHash('sha256').update(file).digest('hex')!==digest)throw Error('changed input');
  return JSON.parse(file);
}
const w=fixture('current/window.json','1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b');
const b=fixture('boundary.json','201f25fdc1b77a88b037d47ac0c7aa91e91009f9fc79143006557d8ee0ecf903');
const root='0xabcfd2fb9973cf17627807f14f676375c96ff4703ef3b655a25144d0fd8e9da2';
const parent={stateRoot:root,hash:'0x704e05ead4112ad3cdbcc42c33c677962fa7d85e09c81af6cd5495b3b88d780a'};
const report=[0,1].map(i=>checkRepair([w.sources[i].blocks,w.sources[i].roots,b.sources[i].roots],code,parent));
process.stdout.write(JSON.stringify(report,null,2)+'\n');
