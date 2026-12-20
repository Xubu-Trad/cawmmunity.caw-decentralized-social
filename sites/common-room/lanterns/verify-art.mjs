// Node 24 and ffmpeg with WebP decoding. Only reads regular bundled files.
// Decoded RGB catches distinct encodings of the same image. The second
// check ranks near matches for human review; it is not proof of originality.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {themes,locations,artwork} from './catalog.mjs';
const dir=resolve(process.argv[2]);
const rawHashes=new Set(),previews=[],top=[];
const fp=data=>createHash('sha256').update(data).digest('hex');
const hash=createHash('sha256');
let minWidth=10000,minHeight=10000;
const names=new Set();
for(const theme of themes) for(const section of locations){
  const name=artwork(theme,section)+'.webp',file=join(dir,name);
  assert(!names.has(name),'image reused at '+theme+' '+section);
  names.add(name);
  const st=lstatSync(file);
  assert(st.isFile()&&st.size>128&&st.size<1000000,'image size '+name);
  const f=readFileSync(file);
  assert(f.subarray(0,4).toString()==='RIFF'&&f.subarray(8,12).toString()==='WEBP'&&f.readUInt32LE(4)+8===f.length);
  const rgb=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-i',file,
    '-frames:v','1','-pix_fmt','rgb24','-vcodec','ppm','-f','image2pipe','pipe:1'],{maxBuffer:20000000});
  const head=/^P6\s+(\d+)\s+(\d+)\s+255\n/.exec(rgb.subarray(0,70).toString('ascii'));
  assert(head,'decode '+name);
  const w=+head[1],h=+head[2],pixels=rgb.subarray(head[0].length);
  assert(w>=300&&h>=88&&pixels.length===w*h*3,name+' dimensions');
  minWidth=Math.min(minWidth,w);minHeight=Math.min(minHeight,h);
  const digest=fp(pixels);
  assert(!rawHashes.has(digest),'same pixels at '+name);
  rawHashes.add(digest);
  hash.update(name+' '+w+' '+h+' '+digest+'\n');
  // Tiny average grid in three channels. Compare across dimensions.
  const grid=new Float32Array(24*8*3);
  for(let by=0;by<8;by++)for(let bx=0;bx<24;bx++){
    const n=(by*24+bx)*3;
    let count=0;
    for(let y=Math.floor(by*h/8);y<Math.floor((by+1)*h/8);y+=2)
      for(let x=Math.floor(bx*w/24);x<Math.floor((bx+1)*w/24);x+=2){
        const p=(y*w+x)*3;
        grid[n]+=pixels[p];grid[n+1]+=pixels[p+1];grid[n+2]+=pixels[p+2];count++;
      }
    grid[n]/=count;grid[n+1]/=count;grid[n+2]/=count;
  }
  for(const prev of previews){
    let distance=0;
    for(let i=0;i<grid.length;i++)distance+=Math.abs(prev.grid[i]-grid[i]);
    distance/=grid.length;
    if(top.length<8||distance<top.at(-1)[0]){
      top.push([+distance.toFixed(3),prev.name,name]);top.sort((x,y)=>x[0]-y[0]);
      if(top.length>8)top.pop();
    }
  }
  previews.push({name,grid});
}
console.log(JSON.stringify({themes:themes.length,destinations:locations.length,paths:names.size,distinctRGB:rawHashes.size,
  minWidth,minHeight,aggregateRGB:hash.digest('hex'),nearestMeanAbsoluteRGB:top},null,2));
