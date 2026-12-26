import {pathToFileURL} from 'node:url';
import {checked} from './review.mjs';
import {report} from './authority-review.mjs';

export function inspect(){
  const x=checked();
  if(x.round!=='9de0f40c10143465d45448921d918582e30676ac2fcd156484b70f0effafeef8'||
    !['C-005','C-009','C-016'].every(c=>x.openConflicts.includes(c))||
    !['10','11','13'].every(n=>x.rows.includes(n)))throw Error('reopen the source review');
  return {round:x.round,questions:['10','11','13'],...report()};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    if(process.argv.length!==2)throw Error('no external data');
    console.log(JSON.stringify(inspect(),null,2));
  }catch{
    console.error('INCOMPLETE. Use the pinned local review tree. Do not supply accounts or keys.');
    process.exitCode=2;
  }
}
