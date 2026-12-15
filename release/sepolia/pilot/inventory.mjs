// Run only in a clean source checkout. Worktree permissions can differ on a
// Windows archive export, so include the repository mode explicitly. Compare
// git rev-parse <source>^{tree} separately to authenticate that association.
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
export const root=fileURLToPath(new URL('../../../',import.meta.url));
export const base='8db517ff48884b2aa2edaf11fadd989aa448c2f5';
export const sha=data=>createHash('sha256').update(data).digest('hex');
const output=['release/sepolia/pilot/manifest.json','release/sepolia/pilot/REPORT.md'];
const executable='integration/local-console/registration/test-operator-checkpoint.sh';
const ignored=new Set(['node_modules','__pycache__','.pytest_cache','target']);
const git=(kind,data)=>createHash('sha1').update(kind+' '+data.length+'\0').update(data).digest();
const compare=(a,b)=>Buffer.compare(Buffer.from(a),Buffer.from(b));
const pack=rows=>sha(JSON.stringify(rows));
export function inventory(dir=root){
  const records=[],groups=new Map();
  function fold(rel){
    const nodes=[];
    for(const name of readdirSync(join(dir,rel))){
      const file=rel?rel+'/'+name:name;
      if(file==='.git'||file==='sites/dist'||output.includes(file))continue;
      const target=join(dir,file),st=lstatSync(target);
      assert.ok(!st.isSymbolicLink(),'Unexpected link in source tree');
      if(st.isDirectory()){
        if(ignored.has(name))continue;
        const value=fold(file);
        if(value)nodes.push([name+'/',Buffer.concat([Buffer.from('40000 '+name+'\0'),value])]);
        continue;
      }
      assert.ok(st.isFile() && st.size<=4194304,'Unexpected file in source tree');
      const mode=file===executable?'100755':'100644';
      const data=readFileSync(target),digest=sha(data);
      const id=git('blob',data);
      nodes.push([name,Buffer.concat([Buffer.from(mode+' '+name+'\0'),id])]);
      const entry=[file,mode,data.length,digest];
      records.push(entry);
      const group=rel?file.split('/')[0]:'(root)';
      if(!groups.has(group))groups.set(group,[]);
      groups.get(group).push(entry);
    }
    if(!nodes.length)return null;
    return git('tree',Buffer.concat(nodes.sort(([a],[b])=>compare(a,b)).map(x=>x[1])));
  }
  const tree=fold('')?.toString('hex');
  const digest=r=>({files:r.length,sha256:pack(r.sort(([a],[b])=>compare(a,b)))});
  return {tree,...digest(records),groups:Object.fromEntries([...groups.keys()].sort(compare)
    .map(k=>[k,digest(groups.get(k))])),excludedOutputs:output};
}
