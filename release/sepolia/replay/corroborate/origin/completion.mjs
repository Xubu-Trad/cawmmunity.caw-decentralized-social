// One small, fixed status line. A console write can hide EPIPE. A successful
// write still cannot prove that the operator received or kept the message.
import {writeSync} from 'node:fs';
function line(fd,message){
  const b=Buffer.from(message+'\n');
  if(writeSync(fd,b)!==b.length)throw Error('incomplete local status');
}
export async function report(run,failure){
  try{
    const result=await run();
    line(1,result);
    process.exitCode=0;
  }catch{
    process.exitCode=2;
    try{line(2,failure)}catch{} // The error stream can also be closed.
  }
}
