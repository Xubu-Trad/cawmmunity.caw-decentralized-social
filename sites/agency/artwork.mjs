// Scope derived from the published files of #74 and #75. Count paths and
// distinct bytes separately. Ignore no unexpected files inside these areas.
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,lstatSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';

const root=fileURLToPath(new URL('../../',import.meta.url));
const registry='integration/local-console/registration';
const preview=resolve(process.argv[2]??join(root,'sites/dist'));
const image=name=>/\.(?:webp|png|jpg|jpeg|svg|avif)$/i.test(name);
const sha=b=>createHash('sha256').update(b).digest('hex');
const files=new Map(),counts={};
if(process.argv.length>3)throw Error('Expected just the distribution directory');
for(const scope of [registry+'/web-art','sites','dist/cawmmunity.codes','dist/cawmmunity.tech']){
  const dir=scope.startsWith('dist/')?join(preview,scope.slice(5)):join(root,scope);
  counts[scope]=0;
  for(const name of readdirSync(dir).filter(image)){
    const path=join(dir,name);
    if(!lstatSync(path).isFile())throw Error('Expected ordinary artwork files');
    files.set(scope+'/'+name,sha(readFileSync(path)));
    counts[scope]++;
  }
}
const lines=[...files.keys()].sort().map(path=>files.get(path)+'  '+path+'\n').join('');
const inventorySha256=sha(lines);
const originals=readdirSync(join(root,registry)).filter(image).length;
console.log(JSON.stringify({counts,paths:files.size,uniqueHashes:new Set(files.values()).size,
  inventorySha256,excludedRegistrationRootImages:originals},null,2));
// The inventory is fixed to the byte hashes and paths of the review, not a
// baseline rebuilt from the user's own copy during the comparison.
if(inventorySha256!=='f9a2f9c2152f52fcfe6c98f8ac791d0b0e241216db7e4d807093308651aea3dc')
  throw Error('Reconcile changed artwork paths or bytes with the review inventory');
