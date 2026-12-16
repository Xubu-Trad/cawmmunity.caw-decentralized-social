// This fixture exposes a general block range, without accepting a name,
// a storage slot or a call. Run in an empty directory with only a range.
// It has no access to a wallet or application service and never forwards.
import {createServer} from 'node:http';
import {readFileSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';

const [file,...extra]=process.argv.slice(2);
assert(file && !extra.length && statSync(file).size <= 16*(1<<20));
const {schema,blocks=[],accounts=[],addresses,head}=JSON.parse(readFileSync(file,'utf8'));
const bodyOnly=schema==='test/range-only',stateOnly=schema==='test/end-only';
if(bodyOnly)assert(blocks.length>=4&&accounts.length===0&&!addresses&&!head);
else if(stateOnly)assert(!blocks.length&&accounts.length===4&&addresses.length===4&&head);
else assert(schema==='community.caw/local/block-range/1'&&accounts.length===4);
const index=new Map();
function add(method,params,result){
  const key=JSON.stringify([method,params]);
  assert(result!==undefined && !index.has(key));
  index.set(key,result);
}
add('eth_chainId',[],'0xaa36a7');
for(const {header,entries} of blocks){
  add('eth_getBlockByHash',[header.hash,false],{
    ...header,transactions:entries.map(x=>x.txid),uncles:[],withdrawals:[]
  });
  for(const {txid,raw,receipt} of entries){
    add('eth_getRawTransactionByHash',[txid],raw);
    if(bodyOnly)assert.equal(receipt,undefined);
    else add('eth_getTransactionReceipt',[txid],receipt);
  }
}
for(const [i,accountProof] of accounts.entries()){
  const address=stateOnly?addresses[i]:blocks[i].entries[0].receipt.contractAddress;
  const blockHash=stateOnly?head:blocks.at(-1).header.hash;
  add('eth_getProof',[address,[],{blockHash,requireCanonical:true}],{address,accountProof});
}
const server=createServer(async(req,res)=>{
  try{
    assert(req.method==='POST' && req.url==='/' && req.headers['content-type']==='application/json');
    assert(!req.headers.origin && req.headers.host==='127.0.0.1:'+server.address().port);
    let total=0,parts=[];
    for await(const b of req){assert((total+=b.length)<=1024);parts.push(b)}
    const {jsonrpc,id,method,params}=JSON.parse(Buffer.concat(parts).toString('utf8'));
    const key=JSON.stringify([method,params]);
    assert(jsonrpc==='2.0' && Number.isSafeInteger(id) && index.has(key));
    res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
    res.end(JSON.stringify({id,jsonrpc,result:index.get(key)}));
  }catch{res.writeHead(400);res.end()}
});
server.requestTimeout=5000;
server.headersTimeout=5000;
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
process.once('SIGTERM',()=>{server.close();server.closeAllConnections()});
