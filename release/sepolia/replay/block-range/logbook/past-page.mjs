// Explicit historical view. Never entered from a failed normal recovery.
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {privateResult,selection} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {openParts,one,settings,put,pin} from './range-reader.mjs';
import {past} from './archive-window.mjs';
import {render} from './reading.mjs';

export function page(args){
  need(args.length===16&&args[0]==='past-page'&&
    Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated local past only');
  const [,n,parent,roles,round,outside,dir,receipt,out,m,tip,second,reference,seal,headers,programs]=args;
  const pastArchive={settings:settings(n,parent,roles),held:openParts(dir),round:pin(round),reference:pin(outside)};
  const newer={settings:settings(m,parent,roles),tip:pin(tip),round:pin(second),reference:pin(reference),
    seal:pin(seal),headers:one(headers,8<<20),programs:one(programs,8<<20)};
  const view=past(pastArchive,one(receipt,1024),newer);
  const file=render(view.read(selection()));
  put(out,file);
  return view.report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(page(process.argv.slice(2)));process.exitCode=3}
  catch{console.error('INCOMPLETE. No historical page accepted.');process.exitCode=2}
}
