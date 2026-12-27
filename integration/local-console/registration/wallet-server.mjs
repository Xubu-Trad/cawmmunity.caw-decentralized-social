import {readSocial} from './social-reader.mjs';
import {serveCheckpointPortal,selectCheckpoint} from './checkpoint-portal.mjs';
import {singlePostProof} from './single-post-proof.mjs';
import http from 'node:http';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {Contract, JsonRpcProvider, getAddress, keccak256, parseEther} from 'ethers';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import {createLocalRpc} from '../local-rpc.mjs';

const [endpoint, address, portText = '34736'] = process.argv.slice(2);
const rpc = createLocalRpc(endpoint);
const port = Number(portText);
let host = '127.0.0.1:' + port;
const require = createRequire(import.meta.url);
const ethersFile = resolve(dirname(require.resolve('ethers')), '../dist/ethers.min.js');
const provider = new JsonRpcProvider(endpoint);
provider.pollingInterval = 150;
const genesis = (await rpc('eth_getBlockByNumber',['0x0',false])).hash;
async function checkChain() {
  if (await rpc('eth_chainId',[]) !== '0x539' ||
      (await rpc('eth_getBlockByNumber',['0x0',false])).hash !== genesis) throw Error('Disposable chain required');
}
await checkChain();
// A separately served reader can briefly outlive the local EVM. Reconnect
// only for public reads, and recheck the chain before returning new results.
async function publicRead(method,params,signal){
  for(let attempt=0;;attempt++){
    try{return await rpc(method,params,signal);}
    catch(error){
      if(process.env.CAW_PERSISTENT_PORTAL!=='1'||signal?.aborted||attempt>=5||
         !['fetch failed','terminated'].includes(error.message))throw error;
      await new Promise(resolve=>setTimeout(resolve,200*(attempt+1)));
    }
  }
}
async function publicChain(){
  if(await publicRead('eth_chainId',[])!=='0x539'||
     (await publicRead('eth_getBlockByNumber',['0x0',false])).hash!==genesis)throw Error('Local chain changed.');
}
const registry = new Contract(getAddress(address), ['function paymentToken() view returns(address)','function SINK() view returns(address)','function lookup(string) view returns(uint256,address)'],provider);
const tokenAddress = await registry.paymentToken();
const sink = await registry.SINK();
const signer = process.env.CAW_OPERATOR_READ_ONLY==='1'?provider:await provider.getSigner();
const token = new Contract(tokenAddress,['function symbol() view returns(string)','function balanceOf(address) view returns(uint256)','function transfer(address,uint256) returns(bool)'],signer);
const actions=process.env.CAW_RUNTIME_ACTIONS ? JSON.parse(process.env.CAW_RUNTIME_ACTIONS) : null;
const binding=(address,signature)=>new Contract(getAddress(address),['function '+signature+'() view returns(address)'],provider)[signature]();
if(actions){
  const hash=keccak256(await provider.getCode(tokenAddress));
  if(hash!=='0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256' ||
    await binding(actions.posts,'registry')!==registry.target || await binding(actions.posts,'token')!==tokenAddress ||
    await binding(actions.vault,'registry')!==registry.target || await binding(actions.vault,'TOKEN')!==tokenAddress ||
    await binding(actions.recaw,'source')!==getAddress(actions.likes))throw Error('Runtime deployment mismatch');
  for(const address of [actions.likes,actions.recaw,actions.follow]){
    if(await binding(address,'pool')!==getAddress(actions.posts))throw Error('Action pool mismatch');
  }
  if(actions.funded){
    const {verifyFundedRuntime}=await import('./lifecycle/runtime.mjs');
    const head=await rpc('eth_getBlockByNumber',['latest',false]);
    await verifyFundedRuntime(rpc,head.hash,registry.target,tokenAddress,actions.funded);
  }
}else if(await token.symbol()!=='FIX')throw Error('Wrong fixture token');
if(sink.toLowerCase()!=='0xdead000000000000000042069420694206942069')throw Error('Wrong sink');
const config = {endpoint, genesis, registry:registry.target, token:tokenAddress, sink, actions, readOnly:process.env.CAW_OPERATOR_READ_ONLY==='1'};
if(process.env.CAW_PERSISTENT_PORTAL==='1')config.persistent=true;
// A user running the reviewed UI locally can select a different local process
// for ciphertext storage. No scripts, assets or chain settings come from it.
const relayPort=process.env.CAW_DM_RELAY_PORT;
let history;
if(relayPort!==undefined){
  if(!actions || config.readOnly || !/^[1-9][0-9]{3,4}$/.test(relayPort) ||
     Number(relayPort)<1024 || Number(relayPort)>65535 || Number(relayPort)===port)
    throw Error('Select a separate loopback DM relay port for a disposable deployment.');
  config.history={mode:'participants-v3'};
}else if(actions && !config.readOnly){
  const {openHistory}=await import('./dm-history.mjs');
  history=await openHistory(config,rpc);
  config.history=history.publicConfig;
}
let funding = false;
const cap = parseEther(actions?'1100000':'1000000000000');
async function waitFunding(tx) {
  for (let i=0;i<120;i++) {
    const receipt=await rpc('eth_getTransactionReceipt',[tx.hash]);
    if(receipt){if(receipt.status!=='0x1')throw Error('Fixture funding reverted.');return;}
    await new Promise(done=>setTimeout(done,500));
  }
  throw Error('Fixture funding still pending: '+tx.hash);
}
async function fund(account) {
  if(process.env.CAW_OPERATOR_READ_ONLY==='1')throw Error('Funding disabled in operator verification mode.');
  if (funding) throw Error('Another fixture request is pending. Try again.');
  funding = true;
  try {
    await checkChain();
    const eth = await provider.send('eth_getBalance',[account,'latest']);
    if (BigInt(eth) < parseEther('0.01')) await waitFunding(await signer.sendTransaction({to:account,value:parseEther('0.02')}));
    const balance = await token.balanceOf(account);
    if (balance < cap) await waitFunding(await token.transfer(account,cap-balance));
  } finally { funding = false; }
}
const files = new Map([['/runtime-actions.mjs',['text/javascript','./runtime-actions.mjs']],['/', ['text/html','./wallet.html']],['/wallet.mjs',['text/javascript','./wallet.mjs']],['/ethers.mjs',['text/javascript',ethersFile]],['/website.css',['text/css','../../../public/website.css']],['/styles.css',['text/css','../../../public/styles.css']]]);
files.set('/quantum-transfer',['text/html','./quantum/transfer.html']);
files.set('/portal.css',['text/css','./portal.css']);
files.set('/payment-evidence.mjs',['text/javascript','./payment-evidence.mjs']);
files.set('/payment-terms.mjs',['text/javascript','./payment-terms.mjs']);
files.set('/portal-messages.mjs',['text/javascript','./portal-messages.mjs']);
files.set('/funded-actions.mjs',['text/javascript','./funded-actions.mjs']);
files.set('/mined-receipt.mjs',['text/javascript','./mined-receipt.mjs']);
files.set('/funded.css',['text/css','./funded.css']);
files.set('/post-media.css',['text/css','./post-media.css']);
for(const name of ['post-media','post-media.ui'])files.set('/'+name+'.mjs',['text/javascript','./'+name+'.mjs']);
files.set('/caw-symbol.png',['image/png','../../../public/caw-symbol.png']);
for(const module of ['social','threads','direct','direct-protocol','dm-crypto','dm-protocol','dm-inbox','dm-vault','succession','succession-proof','succession-protocol','succession-confirm','dm-archive','accent','illustrations','plates','skywriting','flight','dream-icons','dream']){
  files.set('/'+module+'.mjs',['text/javascript','./'+module+'.mjs']);
}
files.set('/dream.css',['text/css','./dream.css']);
for(const name of ['boards','board-routes','dm-recovery','dm-recovery-format']){
  files.set('/'+name+'.mjs',['text/javascript','./'+name+'.mjs']);
}
for(const name of ['boards','live']){
  files.set('/'+name+'.css',['text/css','./'+name+'.css']);
}
for(let n=0;n<3;n++)files.set('/relic'+n+'.png',['image/png','./relic'+n+'.png']);
files.set('/dream.png',['image/png','./dream.png']);
for(let n=0;n<12;n++)files.set('/vale'+n+'.webp',['image/webp','./web-art/vale'+n+'.webp']);
for(const view of ['following','threads','thread','profile','messages','compose','wallet','transfer','watch','checkpoint']){
  files.set('/scene-'+view+'.png',['image/png','./scene-'+view+'.png']);
}
for(const theme of ['xubu','eileen','cipher','gilgamesh','enkidu','shiba']){
  for(const sheet of [0,1]){
    const name='theme-'+theme+sheet+'.png';
    files.set('/'+name,['image/png','./'+name]);
  }
}
files.set('/panorama.css',['text/css','./panorama.css']);
files.set('/night.css',['text/css','./night.css']);
files.set('/social.css',['text/css','./social.css']);
files.set('/changes.mjs',['text/javascript','./changes.mjs']);
let transferBundle,media,accountBundle;
const server=http.createServer(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  try {
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://'+host)) {res.writeHead(403).end();return;}
    if(actions && req.url.startsWith('/post-media/')){
      const {mediaStore}=await import('./post-media.store.mjs');
      media??=mediaStore(config,relayPort);
      try{await media.serve(req,res,host);}
      catch{res.writeHead(503).end();}
      return;
    }
    if(actions && req.method==='GET' && req.url==='/social'){
      await publicChain();
      const {pin,signed}=await selectCheckpoint(publicRead);
      // Registration can mine several blocks in quick succession. Never
      // combine reads across heads or silently move an operator checkpoint.
      let data;
      for(let attempt=0; ;attempt++){
        try{data=await readSocial(publicRead,pin,actions.funded);break;}
        catch(error){
          if(pin || error.code!=='SOCIAL_HEAD_CHANGED' || attempt>=4 || res.destroyed)throw error;
          await new Promise(resolve=>setTimeout(resolve,150*(attempt+1)));
        }
      }
      res.setHeader('Content-Type','application/json');
      await publicChain();
      res.end(JSON.stringify({...data,signed}));return;
    }
    if(actions && req.url.startsWith('/direct/')){
      const {serveDirect}=await import('./direct-relay.mjs');
      await serveDirect(req,res,config,{send:rpc},history,relayPort,checkChain);return;
    }
    if(actions?.funded && req.method==='GET' && req.url==='/account-proof.js'){
      if(!accountBundle){
        const {transactionBundle}=await import('../../../release/sepolia/browser/build.mjs');
        accountBundle=await transactionBundle(true);
      }
      res.setHeader('Content-Type','text/javascript');res.end(accountBundle);return;
    }
    if(req.method==='GET' && req.url==='/quantum-transfer.js'){
      transferBundle ??= (await build({entryPoints:[fileURLToPath(new URL('./quantum/transfer-ui.mjs',import.meta.url))],
        bundle:true,format:'esm',platform:'browser',write:false})).outputFiles[0].text;
      res.setHeader('Content-Type','text/javascript');res.end(transferBundle);return;
    }
    if(req.method==='GET' && /^\/name-quote\/[a-z0-9]+$/.test(req.url)){
      await checkChain();
      const name=req.url.slice('/name-quote/'.length);
      const block=await provider.getBlock('latest');
      const [price,owner]=await registry.lookup(name,{blockTag:block.number});
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({name,price:String(price),owner,blockNumber:block.number}));return;
    }
    if(req.method==='GET' && req.url==='/quantum-clock'){
      await checkChain();
      const block=await provider.getBlock('latest');
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({chainId:1337,blockTime:block.timestamp}));return;
    }
    if(req.method==='GET' && req.url.startsWith('/quantum-quote?')){
      await checkChain();
      const query=new URL(req.url,'http://'+host).searchParams;
      const custody=new Contract(getAddress(query.get('custody')),[
        'function CAW() view returns(address)','function deploymentDomain() view returns(bytes32)',
        'function keyHash() view returns(bytes32)','function nonce() view returns(uint256)',
        'function transferDigest(address,uint256,uint256,uint256) view returns(bytes32)'],provider);
      const block=await provider.getBlock('latest'), opts={blockTag:block.number};
      const [asset,domain,keyHash,nonce,digest]=await Promise.all([custody.CAW(opts),custody.deploymentDomain(opts),
        custody.keyHash(opts),custody.nonce(opts),custody.transferDigest(getAddress(query.get('recipient')),query.get('amount'),query.get('validAfter'),query.get('deadline'),opts)]);
      if(getAddress(asset)!==getAddress('0xf3b9569F82B18aEf890De263B84189bd33EBe452') || asset!==tokenAddress)throw Error('Wrong CAW contract');
      const balance=await token.balanceOf(custody.target,opts);
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({chainId:1337,token:asset,balance:String(balance),domain,keyHash,nonce:String(nonce),digest,blockTime:block.timestamp}));return;
    }
    if(actions && ((req.method==='GET' && req.url.startsWith('/checkpoint')) ||
       (req.method==='POST' && req.url==='/checkpoint/verify'))){
      await serveCheckpointPortal(req,res,req.method==='GET'?publicRead:rpc,host);return;
    }
    if(actions && req.method==='GET' && /^\/proof\/0x[0-9a-fA-F]{64}$/.test(req.url)){
      const hash=req.url.slice(7),rc=await provider.getTransactionReceipt(hash);
      if(rc?.status!==1 || rc.to!==getAddress(actions.posts))throw Error('Unknown post receipt');
      const proof=await singlePostProof(rpc,{hash,blockHash:rc.blockHash,block:rc.blockNumber},await rpc('eth_blockNumber',[]));
      res.setHeader('Content-Type','application/json');res.end(JSON.stringify(proof));return;
    }
    if (req.method === 'GET' && req.url === '/config') {res.setHeader('Content-Type','application/json');res.end(JSON.stringify(config));return;}
    if (req.method === 'POST' && /^\/fund\/0x[0-9a-fA-F]{40}$/.test(req.url) && req.headers.origin === 'http://'+host && req.headers['x-local-fixture'] === '1') {
      await fund(getAddress(req.url.slice(6)));res.end('Fixture funds ready.');return;
    }
    if (req.method !== 'GET' || !files.has(req.url)) {res.writeHead(404).end();return;}
    let [type,file] = files.get(req.url);
    if (type==='image/png' && file.startsWith('./') && !file.startsWith('../')) {
      // The public checkout ships compact plates at the same crop ratios.
      const plate = new URL('./web-art/'+file.slice(2,-4)+'.webp',import.meta.url);
      try {
        const packed = await readFile(plate);
        res.setHeader('Content-Type','image/webp');
        res.end(packed);
        return;
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    res.setHeader('Content-Type',type);
    res.end(await readFile(file.startsWith('/') ? file : new URL(file,import.meta.url)));
  } catch (e) {res.writeHead(400).end(e.shortMessage || e.message);}
});
server.on('close',()=>{history?.close();media?.close();});
if(config.persistent){
  const drain=()=>server.close(()=>{provider.destroy();process.exit(0);});
  process.once('SIGINT',drain);
  process.once('SIGTERM',drain);
}
server.listen(port,'127.0.0.1',()=>{host='127.0.0.1:'+server.address().port;console.log('Registration portal: http://'+host);});
