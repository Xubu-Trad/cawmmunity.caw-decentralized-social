// Mount on a loopback listener for rehearsal or behind an HTTPS endpoint.
// The operator supplies one relay and one permitted application origin.
// No request can select an upstream, sender, deployment or transport.
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';

const limit=16*1024;
const word=x=>typeof x==='string' && /^0x[0-9a-f]{64}$/.test(x);
const known=new Set(['submitted','mined','reverted']);
const unresolved=new Set(['unknown','submitting','ambiguous']);
const jsonType=/^application\/json(?:\s*;\s*charset=utf-8)?$/i;

export function relayHandler({relay,origin,host}){
  const url=new URL(origin);
  if(url.origin!==origin || !(url.protocol==='https:' ||
    (url.protocol==='http:' && ['127.0.0.1','[::1]','localhost'].includes(url.hostname))) ||
    !(typeof host==='function' || (typeof host==='string' && host)) ||
    typeof relay?.submit!=='function' || typeof relay.status!=='function')
    throw Error('Invalid relay HTTP configuration');

  return async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Vary','Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const reply=(code,data)=>{
      if(!req.complete){res.setHeader('Connection','close');req.resume();}
      res.writeHead(code);
      res.end(code===204 ? undefined : JSON.stringify(data));
    };
    const stop=(code,error)=>reply(code,{error});
    try{
      const h=req.headers;
      if(h.host!==(typeof host==='function'?host():host) || h.origin!==origin ||
          req.headersDistinct.host?.length!==1 || req.headersDistinct.origin?.length!==1 ||
          h.cookie!==undefined || h.authorization!==undefined || h['proxy-authorization']!==undefined)
        return stop(403,'Relay access denied');
      res.setHeader('Access-Control-Allow-Origin',origin);
      const submit=req.url==='/submit';
      const id=/^\/status\/(0x[0-9a-f]{64})$/.exec(req.url)?.[1];
      if(!submit && !id)return stop(404,'Unknown route');
      const method=submit?'POST':'GET';
      if(req.method==='OPTIONS'){
        const headers=(h['access-control-request-headers']??'').toLowerCase().trim();
        if(h['access-control-request-method']!==method || (headers && (!submit || headers!=='content-type')))
          return stop(403,'Preflight denied');
        res.setHeader('Access-Control-Allow-Methods',method);
        if(submit)res.setHeader('Access-Control-Allow-Headers','Content-Type');
        return reply(204);
      }
      if(req.method!==method){
        res.setHeader('Allow',method+', OPTIONS');
        return stop(405,'Unsupported method');
      }
      if(!submit){
        if(h['transfer-encoding'] || Number(h['content-length']??0)!==0)return stop(400,'Unexpected body');
        const result=await relay.status(id);
        if(result.id!==id || !(known.has(result.state)?word(result.hash):
          unresolved.has(result.state) && result.hash===null))throw Error();
        return reply(200,{id,state:result.state,hash:result.hash});
      }
      if(req.headersDistinct['content-type']?.length!==1 || !jsonType.test(h['content-type']) ||
        h['content-encoding']!==undefined)return stop(415,'Expected UTF-8 JSON');
      if(Number(h['content-length'])>limit)return stop(413,'Envelope too large');
      const chunks=[];
      let total=0;
      for await(const chunk of req.iterator({destroyOnReturn:false})){
        total+=chunk.length;
        if(total>limit)return stop(413,'Envelope too large');
        chunks.push(chunk);
      }
      let packet;
      try{
        const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
        packet=parseBoundedJson(text,limit);
      }catch{return stop(400,'Invalid JSON');}
      const response=await relay.submit(packet);
      if(!word(response.id) || !word(response.hash))throw Error();
      return reply(200,{id:response.id,hash:response.hash});
    }catch(error){
      if(error?.message==='Invalid signed authorization')return stop(400,'Invalid signed authorization');
      if(error?.message==='Nonce already reserved' || error?.message?.startsWith?.('Delivery unresolved.'))
        return stop(409,'Check delivery before retrying');
      if(error?.message?.startsWith?.('Relay check failed.'))return stop(422,'Relay check failed');
      return stop(503,'Relay unavailable. Check delivery before retrying.');
    }
  };
}
