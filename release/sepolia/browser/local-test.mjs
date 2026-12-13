// Test entry only. Never used by the hosted worker. A local header is assumed.
import {inspectFundsAt} from '../../../integration/local-console/registration/verified-funds.mjs';
import {describe} from './display.mjs';
self.onmessage=async({data:{file,name}})=>{
  try {
    const {tip,calls,anchors}=JSON.parse(await file.text());
    if(tip.localAnvil!==true) throw Error('Local only');
    const rpc=async(method,args)=>{
      const key=JSON.stringify(args);
      const entry=calls.find(c=>c.method===method && JSON.stringify(c.args)===key);
      if(!entry) throw Error('No recorded response for '+method);
      return entry.value;
    };
    const funds=await inspectFundsAt(tip,anchors,name,rpc);
    postMessage({lines:describe(tip,anchors,name,funds),expires:Date.now()/1000+90});
  } catch(error) { postMessage({error:'Local rejection · '+error.message}); }
};
