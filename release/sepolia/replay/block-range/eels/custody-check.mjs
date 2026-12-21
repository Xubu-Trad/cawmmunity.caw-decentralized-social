// Both histories run separately. A witness process can see the private
// cards only. The common coordinator means it is still one operator.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {readerFiles} from '../logbook/custody-reader-files.mjs';
import {operate,launch} from './custody-readers.mjs';

const nonce=()=>randomBytes(32).toString('hex');
const cli=fileURLToPath(new URL('../logbook/custody-witness.mjs',import.meta.url));
function observer(work){
  const dir=join(work,'witness');
  mkdirSync(dir,{mode:0o700});
  let calls=0;
  const save=(name,value)=>{
    const dest=join(dir,name+'.json');
    writeFileSync(dest,JSON.stringify(value),{mode:0o600,flag:'wx'});
    return dest;
  };
  function check(stage,earlier,args,code=0){
    const paths=['notes','held-body','held-receipts','body','receipts'].map(f=>join(work,f));
    const guard=`
      import {existsSync} from 'node:fs';
      import {networkInterfaces} from 'node:os';
      if(Object.keys(networkInterfaces()).some(k=>k!=='lo')||
        JSON.parse(process.env.BLOCKED).some(p=>existsSync(p)))process.exit(86);
    `;
    const child=spawnSync('bwrap',['--unshare-user','--unshare-net','--unshare-pid','--die-with-parent',
      '--new-session','--ro-bind','/usr/lib','/usr/lib','--ro-bind','/lib','/lib','--ro-bind','/lib64','/lib64',
      '--ro-bind',process.execPath,'/node','--dev','/dev','--proc','/proc',
      ...[...readerFiles,cli].flatMap(p=>['--ro-bind',p,p]),'--bind',dir,dir,
      '--chdir',dir,'--remount-ro','/','--','/node','--import','data:text/javascript,'+encodeURIComponent(guard),
      cli,stage,dir,earlier,...(stage==='audit'?[]:['1']),...args],
      {env:{PATH:'/usr/bin:/bin',BLOCKED:JSON.stringify(paths)},encoding:'utf8',input:'',
        timeout:30000,maxBuffer:16384});
    calls++;
    if(child.status!==code)throw Error('unexpected witness '+stage+' exit '+child.status);
    if(code===2){assert.equal(child.stdout,'');assert.match(child.stderr,/^INCOMPLETE/);return}
    assert.equal(child.stderr,'');
    return JSON.parse(child.stdout);
  }
  return {check,save,count:()=>calls};
}

const byId=(x,y)=>x.changes[0].account.tokenId<y.changes[0].account.tokenId?-1:1;
function stripped(row){
  return {accounts:row.accounts.map(({name,...a})=>a).sort(byId),finalTotals:row.finalTotals};
}
function missing(path,fn){
  renameSync(path,path+'.held');
  try{fn()}finally{renameSync(path+'.held',path)}
}


export async function exercise(root,probe,off,revision){
  const {round,reference}=JSON.parse(readFileSync(join(root,'notes','pins.json')));
  const {check,save,count}=observer(root);
  const policy='retained-zero';
  const run=(side,mode,more=[],{fp=reference,profile=policy,input}={})=>{
    const dir=join(root,'held-'+side);
    if(mode==='name')return launch(dir,side,mode,profile,round,fp,more,input);
    return operate([side,mode,dir,profile,round,fp,...more]);
  };
  const a=(...args)=>run('receipts',...args),b=(...args)=>run('body',...args);
  for(const r of [a,b])assert.throws(()=>r('seal',[],{fp:nonce()}));
  const sa=a('seal').seal,sb=b('seal').seal;
  assert(sa&&sb&&sa!==sb);
  const plan=[revision,sa,sb];
  const first=a('reopen',plan),second=b('reopen',plan);
  assert.equal(first.context,second.context);
  const cards=[save('a',first),save('b',second)];
  const args=['practice',revision,'split-'+policy,round,reference,sa,sb,first.context];
  check('lock','-',[...args,...cards.slice().reverse()],2);
  const locked=check('lock','-',[...args,...cards]);
  check('issue',locked.nextPin,[],2);
  const armed=check('arm',locked.nextPin,['practice']);
  await probe();
  await off();
  const stopped=check('stopped',armed.nextPin,['practice']);
  const issued=check('issue',stopped.nextPin,[]);
  check('issue',stopped.nextPin,[],2);
  const ticket=issued.challenge;
  const ka=[sa,sb,ticket],kb=[sb,sa,ticket];
  const all=b('book',[sb]);
  assert.deepEqual(stripped(all),stripped(a('book',[sa])));
  assert.deepEqual(all.accounts.map(a=>a.changes.length),[12,12]);
  for(const acct of all.accounts){
    const local=a('name',[sa],{input:acct.name+'\n'});
    assert.deepEqual(stripped(local),stripped({accounts:[acct],finalTotals:all.finalTotals}));
  }
  const selected=all.accounts.find(x=>x.transfers.some(t=>t.Block===20));
  assert.deepEqual(b('name',[sb],{input:selected.name+'\n'}).accounts,[selected]);
  const left=a('answer',ka).answer,right=b('answer',kb).answer;
  assert(left&&right&&left!==right);
  const reports=[save('after-a',a('report',[...plan,ticket,right])),
    save('after-b',b('report',[...plan,ticket,left]))];
  check('review',issued.nextPin,[reports[0],reports[0]],2);
  const reviewed=check('review',issued.nextPin,reports);
  const audit=check('audit',reviewed.finalPin,[]);
  assert.deepEqual(audit,reviewed.comparison);
  assert(audit.receiptViewsComparedToExecution===166&&!audit.receiptStorageCompared&&
    audit.executedAccountProofHeights.join()==='170'&&audit.practice&&
    !audit.witnessesClaimed&&!audit.independentCustody);
  assert.throws(()=>a('check',[...ka,left]));
  assert.throws(()=>a('check',[sa,sb,nonce(),right]));
  assert.throws(()=>a('check',[sb,sa,ticket,right]));
  assert.throws(()=>a('check',[...ka,right],{profile:'canonical'}));
  assert.throws(()=>b('seal',[],{profile:'canonical'}));
  missing(join(root,'held-receipts','receipts.ndjson'),()=>assert.throws(()=>a('book',[sa])));
  missing(join(root,'held-body','proofs.ndjson'),()=>assert.throws(()=>b('book',[sb])));
  return {views:166,names:2,posts:3,changes:[12,12],bothSealsBeforeStop:true,
    freshChallengeAfterStop:true,booksMatch:true,selectedAfterStop:true,wrongPinRefusals:2,
    reflectedAnswerRefused:true,replayedAnswerRefused:true,reversedSealsRefused:true,
    wrongProfileRefusals:2,withheldFileRefusals:2,witnessProcesses:count(),authenticatedOrigin:false,
    independentCustody:false,witnessedOutage:false,publicFinality:false};
}
