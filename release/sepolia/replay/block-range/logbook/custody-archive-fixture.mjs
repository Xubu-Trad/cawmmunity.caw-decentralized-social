// Test support only. Turn retained hash-only data into an ordinary
// loopback archive. The Go process receives no precomputed path answers.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {read} from '../../../observer/transport.mjs';
import {input} from '../state/state.mjs';
import {unpack} from './recover.mjs';

const here=k=>fileURLToPath(new URL(k,import.meta.url));
export function rawData(name,streams,proofs){
  const example=name==='example',end=example?12:170;
  assert(['first','second','example'].includes(name));
  const dir=example?here('example'):join(streams,name);
  const raw=['blocks','receipts','proofs'].map(k=>input(join(dir,k+'.ndjson')));
  const parts=unpack(raw,end);
  const points=[example?11:97,end];
  const frames=points.map((n,i)=>input(example?join(dir,i?'after.json':'before.json'):
    join(proofs,name+'-'+n+'.json')));
  const roles=JSON.parse(frames[1])[3].map(r=>r.slice(0,2));
  return {name,end,raw,parts,points,frames,roles};
}

export function derivedData(name,folder){
  assert(name==='first'||name==='second');
  const dir=join(folder,name),points=[97,170];
  const raw=['blocks','receipts','proofs'].map(k=>input(join(dir,k+'.ndjson')));
  const parts=unpack(raw,170);
  const tag='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex');
  assert(parts.blocks.size===170);
  for(const rows of parts.blocks.values())assert(rows.length===1&&rows[0].extraData===tag);
  const frames=points.map(n=>input(join(dir,n+'.json')));
  for(const frame of frames)assert.equal(JSON.parse(frame)[0],'caw/derived-practice/1');
  const roles=JSON.parse(frames[1])[3].map(r=>r.slice(0,2));
  return {name,end:170,derived:true,raw,parts,points,frames,roles};
}

async function fixture(bin,work,payload,old,job){
  const child=spawn(resolve(bin),old?['--local-zero-v1']:[],{cwd:work,timeout:180000,
    env:{GOMAXPROCS:'2'},stdio:['pipe','pipe','pipe']});
  child.stderr.resume();
  child.stdin.on('error',()=>{});
  const closed=once(child,'close');
  try{
    child.stdin.end(JSON.stringify(payload));
    const url=await Promise.race([once(child.stdout,'data').then(([b])=>b.toString().trim()),
      closed.then(()=>{throw Error('local proof fixture closed')})]);
    assert(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{3,4}$/.test(url));
    return await job(req=>read(url,req));
  }finally{if(child.exitCode===null)child.kill();await closed}
}

export async function produce(bin,work,source,job){
  const byHash=new Map();
  async function start(i){
    if(i===2)return job(byHash);
    const [,h,nodes,cells]=JSON.parse(source.frames[i]);
    const header=source.parts.blocks.get(source.points[i])[0];
    assert.equal(h[0][3],header.stateRoot);
    return fixture(bin,work,{header,nodes,tables:cells.map(r=>r[2])},source.end===170&&!source.derived,query=>{
      byHash.set(header.hash,query);
      return start(i+1);
    });
  }
  return start(0);
}

export async function endpoint(parts,proofs,job){
  const allow={count:0,storage:0,receipts:0,refused:0,drop:0,denyReceipt:0};
  const http=createServer(async (req,res)=>{
    try{
      assert(req.method==='POST'&&req.url==='/'&&!req.headers.origin&&!req.headers.authorization&&
        !req.headers.cookie&&req.headers.host==='127.0.0.1:'+http.address().port);
      let raw='';for await(const piece of req){raw+=piece;assert(raw.length<=4096)}
      const q=JSON.parse(raw);
      assert(q.jsonrpc==='2.0'&&Number.isSafeInteger(q.id)&&Array.isArray(q.params));
      const [p,s,point]=q.params;
      allow.count++;
      if(allow.observe)await allow.observe(q);
      let result;
      if(q.method==='eth_chainId'){assert(!q.params.length);result='0xaa36a7'}
      else if(q.method==='eth_getBlockByNumber'){
        assert(q.params.length===2&&s===false);result=parts.blocks.get(Number(p))[0];
      }else if(q.method==='eth_getTransactionReceipt'){
        assert(allow.single&&q.params.length===1);
        const matches=[];
        for(const [n,[b]] of parts.blocks){
          const i=b.transactions.indexOf(p);
          if(i>=0)matches.push({...parts.batches.get(n)[0][i],transactionHash:p});
        }
        assert.equal(matches.length,1);
        allow.receipts++;
        result=matches[0];
      }else if(q.method==='eth_getBlockReceipts'){
        assert(!allow.single&&q.params.length===1);allow.receipts++;
        if(allow.denyReceipt===Number(p))throw Error('withheld receipt');
        result=parts.batches.get(Number(p))[0];
      }else{
        assert(q.method==='eth_getProof'&&q.params.length===3&&Array.isArray(s)&&/^0x[0-9a-f]{40}$/.test(p));
        if(!s.length){
          assert(Number(p)!==0&&typeof point==='string');
          result=parts.proofs.find(x=>x.address===p);
        }else{
          assert(s.length<=16&&s.every(k=>/^0x[a-f0-9]{64}$/.test(k)));
          assert(point.requireCanonical&&Object.keys(point).length===2&&proofs.has(point.blockHash));
          allow.storage++;
          if(allow.drop===allow.storage)throw Error('missing proof');
          const reply=await proofs.get(point.blockHash)(q);
          assert(reply?.id===q.id&&reply.jsonrpc==='2.0');
          result=reply.result;
        }
      }
      assert(result);
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({jsonrpc:'2.0',id:q.id,result}));
    }catch{allow.refused++;res.writeHead(503);res.end()}
  });
  http.requestTimeout=5000;http.headersTimeout=5000;
  http.listen(0,'127.0.0.1');await once(http,'listening');
  try{return await job(String(http.address().port),allow)}
  finally{const closed=once(http,'close');http.close();http.closeAllConnections();await closed}
}
