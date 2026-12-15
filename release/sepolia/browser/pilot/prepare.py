"""Build on the bilingual quantified-transfer adapter in a fresh sibling directory.
Only the local rehearsal contains the dispatcher, sponsor, or a test signer.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256
import argparse
import json
import runpy
import subprocess

HERE = Path(__file__).resolve().parent
BROWSER = HERE.parent
ACCESS = BROWSER.parents[2] / 'sites/access'
replace = runpy.run_path(str(BROWSER / 'transfer/run.py'))['replace']


def edit(target, name, edits, prefix=''):
    path = target / name
    text = path.read_text()
    for match, replacement in edits:
        text = replace(text, match, replacement)
    path.write_text(prefix + text)


def build(target):
    for name, digest in {
        'wallet/run.py': 'ec7dbbb4ddf4278dedbbb01c3d65b9196afb2d27c071b21b446fae88896380ef',
        'wallet/labels.mjs': 'f741f056b9a252f2459b233739ef6380bcb41870544de06db2f802b0b09d262c',
        'wallet/ui.mjs': 'c763cc77181e21532e98576bb44c3d9e70daf952f9e7250e7dd021858b517cb6',
        'locale.mjs': 'e7bef86981904fe5ea21e9d4f16087c7d0b14e61709b20d5c44db6f08e5012c2',
        'messages/en.json': '8f445009550df5ae576edc4fd2af8e7be46ca9f806bd120e50c3b53a5d8fdfac',
        'messages/ja.json': 'a1b717a002bd43bc82d6aebb2d6b313817c2ee32ec1b9d80c464f90863ce4438',
    }.items():
        if sha256((ACCESS/name).read_bytes()).hexdigest() != digest:
            raise ValueError('Check original language source ' + name)
    runpy.run_path(str(ACCESS/'wallet/run.py'))['build'](target)
    catalog = target / 'wallet-labels.mjs'
    labels = json.loads(catalog.read_text().split('export default ')[1].strip().rstrip(';'))
    for key, values in json.loads((HERE/'labels.json').read_text()).items():
        assert len(values) == 2 and all(isinstance(v,str) and v.strip() for v in values)
        for lang, value in zip(['en','ja'], values):
            labels[lang]['balance.'+key] = value
            if key == 'title':
                labels[lang]['nav.title'] = value + ' · CAW'
    catalog.write_text('export default ' + json.dumps(labels) + ';\n')
    edit(target, 'ui.mjs', [('const bind=(node,key,args)', 'export const bind=(node,key,args)')])
    edit(target,'ui.mjs',[("const i18n=startLanguage(catalogs);", """const i18n=startLanguage(catalogs);
const preferred=/^#~(ja|en)\\/$/.exec(location.hash);
if(preferred)i18n.switchTo(preferred[1]);
document.addEventListener('caw:language',()=>{
  if(/^#~(ja|en)\\/$/.test(location.hash))
    history.replaceState(null,'','#~'+i18n.language+'/');
});""")])
    css = target / 'wallet.css'
    css.write_bytes(css.read_bytes() + b'\n' + (HERE/'panel.css').read_bytes())

    # Force the trial and preview apart at build time, not by a URL flag.
    edit(target,'rehearsal-server.mjs',[
        ("'value','data','gas','gasPrice'", "'value','data','gas','gasPrice','nonce'")
    ])
    edit(target,'dispatch.mjs',[
        ("sign,relays})", "sign,relays,board})"),
        ("const terms=async draft=>", """
  async function priced(call){
    const original=await quoteGas(wallet,ticket,call);
    const [nonce,count]=await Promise.all(['latest','pending'].map(v=>rpc('eth_getTransactionCount',[ticket.account,v])));
    requireOk(typeof nonce==='string' && /^0x(?:0|[1-9a-f][a-f0-9]{0,15})$/.test(nonce) && nonce===count,
      'Outstanding wallet transaction.');
    return {...original,tx:{...original.tx,nonce},when:performance.now()};
  }
  const terms=async draft=>"""),
        ("const quote=await quoteGas(wallet,ticket,call);","const quote=await priced(call);"),
        ("const quote=await quoteGas(wallet,ticket,p.call);","const quote=await priced(p.call);"),
        ("pending=result;", "pending=result; board.quote(result.quote?.tx);"),
        ("p.quote=quote;", "p.quote=quote; board.quote(quote.tx);"),
        ("return {hash,sender,to,callHash:keccak256(data),names};", """return {hash,sender,to,callHash:keccak256(data),names,
      envelope:p.sent?.from===ticket.account&&!p.sent?.origin?directId(p.quote.tx):null,
      kind:p.digest?'intent':'direct',digest:p.digest||directId(p.quote.tx)};"""),
        ("p.sent=relay;", ""),
        ("const result=await deliver(relay.origin,p.digest,p.packet);", """
      const result=await board.deliver('intent',p.digest,async()=>{
        p.sent=relay;
        return deliver(relay.origin,p.digest,p.packet);
      }, async()=>{ await fresh(p); if(p.request.op==='move')await confirmAssets(p.snapshot,record,rpc,p.request); await check(); });"""),
        ("p.sent={from:ticket.account};", ""),
        ("try{hash=await rpc('eth_sendTransaction',[{...tx}]);}", """
    try{hash=await board.deliver(p.digest?'intent':'direct',p.digest||directId(tx),()=>{
      p.sent={from:ticket.account};
      return rpc('eth_sendTransaction',[{...tx}]);
    },async()=>{
      if(p.request)await fresh(p);
      else await checkDeployment(record,rpc);
      if(p.request?.op==='move')await confirmAssets(p.snapshot,record,rpc,p.request);
      const pricedNow=await priced(tx);
      await rpc('eth_call',[{...tx},'latest']);
      await check();
      requireOk(performance.now()-p.quote.when<=120000 &&
        directId(pricedNow.tx)===directId(tx),'Stale gas. Review again.');
    });}""")
    ],"import {directId} from '../pilot/flight.mjs';\n")

    entry = target / 'rehearsal.mjs'
    code = entry.read_text()
    # Remove the original, per-tab saved object (it contained account names).
    old_last = code[code.index('    const last=sessionStorage'):code.index("  });\n  bind('disconnect'")]
    original_reports = code[code.index('    for(const r of result.reports)'):code.index("    note('Signed transaction and receipt")]
    edit(target,'rehearsal.mjs',[
        ("      try{await callback();}", """      try{await callback();if(id==='find'||id==='discover'||id==='readName')note('');}"""),
        ('const key='+repr('rehearsal:')+'+record.deploymentDomain;', 'let board;'),
        ('guard();', 'guard();board?.gate();'),
        ('  async function verify(receipt){',"""  const render=result=>{
    visible('result',true);
    visible('recheck',false);
    el('reports').replaceChildren();
    set('hash',result.tx);
    if(result.reverted)label(el('outcome'),'balance.reverted');
    else set('outcome','Verified locally · block '+result.block);
""" + original_reports + """  };
  board=dashboard({bind:label,record,rpc:wallet.rpc,check:()=>wallet.check(ticket),
    bindAction:bind,render,recovered:()=>{saved=null;client.clear();gasReady=false;
      board.quote();set('balance','');note('');}});
  async function verify(receipt){
    visible('recheck',true);"""),
        ("result=await localReceipt(", "result=await checkedLocal("),
        ("    set('outcome','Verified locally · block '+result.block);\n    const latest", """    if(result.reverted){
      label(el('outcome'),'balance.reverted');
      label(el('notice'),'balance.reverted');
      await board.included(receipt,result);
      return;
    }
    set('outcome','Verified locally · block '+result.block);
    const latest"""),
        ("    note('Signed transaction and receipt", """    await board.included(receipt,result);
    note('Signed transaction and receipt"""),
        ('    try{sessionStorage.setItem(key,JSON.stringify(saved));}catch{}',''),
        ("    client=dispatch({record,wallet,ticket,sign,relays});", """    client=dispatch({record,wallet,ticket,sign,relays,board});
    await board.connect(ticket);"""),
        (old_last,''),
        ("el('route').onchange=()=>{gasReady=false;", "el('route').onchange=()=>{board.quote();gasReady=false;"),
        ("    const {summary,digest}=await client.review(draft());", """    const {summary,digest}=await client.review(draft());"""),
        ("      catch(error){", """      catch(error){
        if(error.message==='Stale gas. Review again.'){
          gasReady=false;client.clear();board.quote();
          label(el('notice'),'balance.again');return;
        }""")
    ],"import {checkedLocal} from '../pilot/checked.mjs';\nimport {dashboard} from '../pilot/dashboard.mjs';\nimport {bind as label} from './ui.mjs';\n")

    # Always check the public chain before exposing the account and again
    # at proof collection. Hash and age do not establish consensus.
    edit(target,'public.mjs',[
        ("const providers=[];", """const view=panel(label,false);
const seal=sealUI(view,()=>{version++;view.clear();display('proof','');});
const genesis=async client=>requireOk(
  (await client.rpc('eth_getBlockByNumber',['0x0',false]))?.hash===
  '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9','Genesis mismatch.');
const providers=[];"""),
        ("version++;selected=undefined;", "version++;selected=undefined;view.clear();seal.clear();"),
        ("  const ticket=await active().connect();","""  const w=active();
  await genesis(w);
  const ticket=await w.connect();
  await w.check(ticket);
  requireOk(wallet===w,'Provider changed');"""),
        ("el('trusted').oninput=()=>{version++;","el('trusted').oninput=()=>{version++;view.clear();"),
        ("const input=el('trusted').value.trim().toLowerCase(),v=++version;", "const v=++version;"),
        ("const proof=el('proof');","const proof=el('proof');view.clear('waiting');"),
        ("    requireOk(isHash(input)", """    const sealed=await seal.read(Math.floor(Date.now()/1000));
    requireOk(v===version,'Selection changed');
    const input=sealed?.hash??el('trusted').value.trim().toLowerCase();
    requireOk(isHash(input)"""),
        ("const {number,stateRoot}=verifySepoliaHeader", "const {number,stateRoot,timestamp}=verifySepoliaHeader"),
        ("    const address=ticket.account.toLowerCase();", """    await genesis(client);
    const address=ticket.account.toLowerCase();"""),
        ("    if(version===v)display('proof',formatEther", """    requireOk((await client.rpc('eth_getBlockByNumber',[block.number,false]))?.hash===input,'Block changed.');
    await client.check(ticket);
    requireOk(Math.floor(Date.now()/1000)-timestamp<=7200,'Expired proof');
    requireOk(!sealed||(sealed.stateRoot===stateRoot && sealed.number===number &&
      Math.floor(Date.now()/1000)<=sealed.expires),'Signed head changed');
    if(version===v)view.publish({tip:{executionBlock:number,executionHash:input,executionTime:timestamp},
      eth:BigInt(account.balance),sealed});
    if(version===v && sealed)label(proof,'balance.sealed',{count:sealed.count,slot:sealed.slot});
    if(version===v && !sealed)display('proof',formatEther"""),
        ("    if(version===v)display('proof','Unverified.", """    if(version===v)view.clear('unverified');
    if(version===v && el('signedHead').checked)label(proof,'balance.rejected');
    else if(version===v)display('proof','Unverified.""")
    ],"import {sealUI} from '../pilot/seal.mjs';\nimport {panel} from '../pilot/panel.mjs';\nimport {bind as label} from './ui.mjs';\n")


def run(target,*args):
    return subprocess.run(['node',*args],cwd=target,check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    group=parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--rehearse',type=Path)
    group.add_argument('--public',action='store_true')
    group.add_argument('--export',type=Path)
    args=parser.parse_args()
    with TemporaryDirectory(prefix='ledger-',dir=BROWSER) as temp:
        folder=Path(temp)
        build(folder)
        if args.rehearse:
            run(folder,'rehearsal-server.mjs',str(args.rehearse.resolve()))
        elif args.export:
            run(folder,'serve.mjs','--export',str(args.export.resolve()))
        else:
            run(folder,'serve.mjs')
