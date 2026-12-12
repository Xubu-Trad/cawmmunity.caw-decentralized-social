const transientCodes=new Set(['ECONNRESET','EPIPE','ETIMEDOUT','UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT']);
export function interrupted(error){
  return error?.name==='TimeoutError'||transientCodes.has(error?.cause?.code??error?.code);
}

// A challenge is already consumed before page verification. Only that internal
// read can be rebuilt. Never replay a signed request or a relay write.
export async function retryRead(read){
  try{return await read();}
  catch(error){
    if(!interrupted(error))throw error;
    if(process.env.CAW_DM_DIAGNOSTICS==='1')console.warn('DM history verification transport retry');
    await new Promise(resolve=>setTimeout(resolve,120));
    return read();
  }
}

// The signed wall deadline still applies. A backward wall-clock correction
// cannot extend the one-minute window or make our own challenge look future-dated.
export function challengeClock(wall=()=>Date.now(),monotonic=()=>performance.now()){
  const start=monotonic(),issued=wall(),expires=issued+60000;
  const now=()=>Math.max(wall(),issued+Math.max(0,monotonic()-start));
  return {expires,now};
}
