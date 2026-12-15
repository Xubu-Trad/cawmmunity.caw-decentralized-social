import {recover} from './evidence.mjs';

self.onmessage=async event=>{
  try{
    const {buffer,anchor,digest}=event.data;
    if(!(buffer instanceof ArrayBuffer) || buffer.byteLength>1048576)throw Error();
    const text=new TextDecoder('utf8',{fatal:true}).decode(buffer);
    const result=await recover(text,{anchor,digest});
    self.postMessage({result});
  }catch{
    // Never echo an untrusted file or provider message into the wallet UI.
    self.postMessage({unresolved:true});
  }
};
