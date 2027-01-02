// Five public files from the 17.4.19 source 41c42b34b2.
// The second digest binds each transformed output. An asset digest does
// not authenticate a hosting operator, the application or chain history.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {files,update} from './patch.mjs';

const pins={
  'room.js':{
    released:[46956,"5574dfc70a3b793ca53e69ff19f96bc7b4c4760d6739b0fed86aa3d402a54637"],
    preview:[57575,"8463fa63f76929513160fd9a5e71e1d020e00e7772e28e2333227983b7f6b519"]
  },
  'practice.js':{
    released:[9942,"75c7177080806f3c82858f39d0b684853062760e248d9298d4ecc78908e7f03e"],
    preview:[10404,"3a4ea1e1c4e02306110cfde32b8445f2303f8fe61f961975c3a0d02a23deeee5"]
  },
  'wallet.js':{
    released:[14001,"2230fb2d4ebde94e43d216f74f97d1269260bcf5e774c5adb5d48a66ea779c19"],
    preview:[23580,"4f0a9bc62ad358c3449b86a5a54bf682d6d76e87ecaf57d3e3ec4d2e5f3c1abb"]
  },
  'i-social.js':{
    released:[272125,"d1cbaf44a23d496b62480c7dd7e68f4796f631ff61b3bd46e36419167c145e57"],
    preview:[273159,"491ee113a5113d9b95e2ed9fbb41fa86f6f24e89e566df628c2007f8f89abd25"]
  },
  'reading.css':{
    released:[228098,"a83f36c40afe25f65feb95367b9f59f91ed074976003fad4778a3505db900779"],
    preview:[231804,"66ca671d8c3595ce1e757e2af709eab3e9ce7237e12ea09dd6f95d19b74b5ccf"]
  }
};
assert.deepEqual(Object.keys(pins).sort(),[...files].sort());
export function verified(name,mode,bytes){
  const [length,digest]=pins[name][mode];
  assert.equal(bytes.length,length,name+' '+mode+' length');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,name+' '+mode+' digest');
  return bytes.toString('utf8');
}
export function client(folder,retain){
  const mode=retain?'released':'preview',contents=new Map();
  for(const name of files){
    const file=join(folder,name),st=lstatSync(file);
    assert(st.isFile()&&st.size===pins[name][mode][0],name+' expected '+mode+' file');
    const bytes=readFileSync(file);
    const input=verified(name,mode,bytes);
    contents.set(name,retain?verified(name,'preview',Buffer.from(update(name,input))):input);
  }
  return contents;
}
