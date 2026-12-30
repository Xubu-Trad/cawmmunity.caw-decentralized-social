// For a fresh, private run directory. Never truncate an earlier progress
// file. A partial run must not be picked up as a finished browser report.
import fs from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';

export function browserReports(directory,io=fs){
  const progress=join(directory,'browser.partial.json');
  const final=join(directory,'browser.json');
  let sealed=false;
  function store(value,finish){
    assert(!sealed,'This browser run is already closed');
    assert(Array.isArray(value.rows)&&value.rows.length,'No browser observations');
    const body=Buffer.from(JSON.stringify(value,null,2)+'\n');
    const temp=join(directory,'.browser-'+randomUUID()+'.tmp');
    const check=name=>assert(io.readFileSync(name).equals(body),'Browser report failed readback');
    const fd=io.openSync(temp,'wx',0o600);
    let staged=true;
    try{
      try{
        io.writeFileSync(fd,body);
        io.fsyncSync(fd);
      }finally{io.closeSync(fd)}
      check(temp);
      if(finish){
        // Publish only after all observations and browser shutdown. A hard
        // link fails if another output already occupies the destination.
        io.linkSync(temp,final);
        check(final);
        sealed=true;
      }else{
        io.renameSync(temp,progress);
        staged=false;
        check(progress);
      }
    }finally{
      if(staged)io.unlinkSync(temp);
    }
    if(finish){
      try{io.unlinkSync(progress)}
      catch(e){if(e.code!=='ENOENT')throw e}
    }
  }
  return {update:value=>store(value,false),finish:value=>store(value,true)};
}
