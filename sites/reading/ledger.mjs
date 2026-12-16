import * as fs from 'node:fs';
import {basename,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogs} from './catalog.mjs';
import {availability} from './availability.mjs';
import {wallet,once} from './runtime.mjs';

const folder = fs.realpathSync(process.argv[2]);
const browser = fileURLToPath(new URL('../../release/sepolia/browser/',import.meta.url));
if (dirname(folder)!==resolve(browser)||!/^reading-[a-z0-9_]+$/.test(basename(folder)))throw Error('Expected isolated reader');
const {base}=catalogs();
wallet(folder,base,fs);
if(process.argv[3]==='--offline'){
  // The offline and hosted exports must also be inert with scripts disabled.
  // Apply only to the generated reader. The loopback rehearsal is separate.
  // The legacy reviewer recognizes exact English evidence headings. This
  // translated heading already uses data-msg and carries no evidence value.
  // Exclude only that heading, and only in this offline export.
  const ui=resolve(folder,'ui.mjs');
  fs.writeFileSync(ui,once(fs.readFileSync(ui,'utf8'),'h1,h2,header #badge',
    'h1,h2:not([data-msg=globe\\\\.accountView]),header #badge'));
  const file=resolve(folder,'index.html');
  let html=fs.readFileSync(file,'utf8');
  const change=(re,next)=>{
    if(html.match(re)?.length!==1)throw Error('Reconcile reader markup '+re);
    html=html.replace(re,()=>next);
  };
  change(/<head>/g,`<head>
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'">`);
  change(/<p id="scope">.*?<\/p>/g,'<p id="scope"></p><noscript>'+base.en['globe.offlineScope']+'</noscript>');
  change(/<div class="grid">/g,availability(base.en,'ledger')+'\n<div class="grid" hidden>');
  fs.appendFileSync(resolve(folder,'wallet.css'),'\n'+fs.readFileSync(new URL('./availability.css',import.meta.url),'utf8'));
  change(/<h2>Your wallet<\/h2>[\s\S]*?<div id="accountState" role="status"><\/div>/g,
    '<h2></h2><span hidden id="disconnect"></span><p id="accountHint"></p>');
  if(/id="(?:provider|connect|switch)"|Connect wallet/.test(html))throw Error('Unexpected provider UI');
  fs.writeFileSync(file,html);
}
