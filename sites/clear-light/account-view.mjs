// These edits apply to the pinned Reading 15 client and worker. Identity still
// comes solely from the platform. Retire older personal views on version change.
function change(s,a,b){
  if(s.split(a).length!==2)throw Error("Unexpected source at "+a.slice(0,54));
  return s.replace(a,()=>b);
}
export function patchWorker(s) {
  s=change(s,"Cookie, X-CAW-View, X-CAW-Request, X-CAW-Page'", "Cookie, X-CAW-View, X-CAW-Request, X-CAW-Page, X-CAW-Context'");
  s=change(s,"request.headers.get('X-CAW-Page') !== '15'","request.headers.get('X-CAW-Page') !== '16'");
  const q='    const me = principal && await first(';
  return change(s,q,`    // Before a person has a profile, viewer=0 is shared by *all* newcomers.
    // Detect a provider change even then, before reading a form or querying DB.
    // This randomized comparison is ephemeral. It is NOT a login or permission.
    // No stable fingerprint, user id or email goes to the page.
    if (principal) {
      const prior=request.headers.get('X-CAW-Context');
      const opening=intent==='enter';
      const salt=opening ? crypto.randomUUID() : prior?.slice(0,36);
      const reject=()=>{
        headers['X-CAW-Reset']='1';
        return fail('Refresh your profile first.',409);
      };
      if (opening ? prior!==null :
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\\.[a-f0-9]{64}$/.test(prior)) return reject();
      const bytes=new TextEncoder().encode('CAW.Journal.view.1/'+url.origin+'/'+salt+'/'+principal);
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
        v=>v.toString(16).padStart(2,'0')).join('');
      const context=salt+'.'+digest;
      if(opening)headers['X-CAW-Context']=context;
      else if (prior!==context) return reject();
    }
`+q);
}
export function patchClient(s){
  s=change(s,"  let scope='public',","  // Discarded on leaving this document or changing account. No persistent cookie.\n  let accountContext=null;\n  let scope='public',");
  s=change(s,"    if (view==='public') cache(intentKey,null);","    if (view==='public') { accountContext=null; cache(intentKey,null); }");
  s=change(s,"    if (view!=='public') headers['X-CAW-Page']='15';",`    if (view!=='public') {
      headers['X-CAW-Page']='16';
      if (view!=='enter') {
        if(!accountContext) {leave();throw Error('Sign in first.');}
        headers['X-CAW-Context']=accountContext;
      }
    }`);
  s=change(s,"        if (view==='enter' && scope==='enter') {\n          writeChoice(String(actor));",`        if (view==='enter') {
          // One entry can have only one winner, including during rapid navigation.
          if(scope!=='enter')throw Error('Refresh your profile first.');
          const received=res.headers.get('X-CAW-Context');
          if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\\.[a-f0-9]{64}$/.test(received)) {
            leave();
            throw Error('Sign in first.');
          }
          accountContext=received;
          writeChoice(String(actor));`);
  return s;
}
