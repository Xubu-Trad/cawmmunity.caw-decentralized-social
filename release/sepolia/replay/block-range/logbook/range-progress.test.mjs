// Synthetic comparison only. No account material, witness contact or archive.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,readFileSync,writeFileSync,lstatSync,readdirSync,
  mkdirSync,renameSync,symlinkSync,linkSync,chmodSync} from 'node:fs';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest} from './custody-visit.mjs';
import {encode,put,bytes} from './range-reader.mjs';
import {bootDigest} from './range-session.mjs';
import {attend,reopen,disclosed,recordPin,stage,context,openingStatus} from './range-pair.mjs';

const cmd=fileURLToPath(new URL('range-session.mjs',import.meta.url));
const str=n=>n.toString(16).padStart(64,'0');
const rev='c'.repeat(40);
const plan=context('practice',rev,12,str(1),str(2));
function pair(change='',reuse=false,planForRound=plan){
  const rows=[],add=data=>rows.push(stage(rows,planForRound,1700000000000+1000*rows.length,1,data));
  const cards=['a','b'].map((side,i)=>[planForRound,side,str(11+i),str(13+i),str(15+i)]);
  const checks=cards.map((card,i)=>reopen(...card,str(17+i),'practice'));
  add(cards.map(v=>attend(...v)));
  add(checks);
  add(str(21));
  add(str(22));
  const raw={book:str(41),account:str(42),activity:str(43)};
  const responses=checks.map((check,i)=>disclosed(check,recordPin(rows[3]),
    i===1&&change?{...raw,[change]:str(45)}:raw,str(reuse?61:61+i)));
  add(responses.map(o=>o.held));
  return {rows,answers:responses.map(o=>o.opening)};
}
function withRound(change,run,mixed=false){
  assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const tmp=mkdtempDisposableSync(join(tmpdir(),'caw-compare-'));
  try{
    const dest=name=>join(tmp.path,name);
    const mode=mixed?'mixed-practice':'practice';
    const itinerary=mixed?[dest('itinerary')]:[];
    if(mixed)put(itinerary[0],Buffer.from(str(3)+'\n'));
    const {rows,answers}=pair(change,false,context(mode,rev,12,str(1),str(2),mixed?str(3):undefined));
    const mark=recordPin(rows[4]);
    for(const [k,v] of Object.entries({round:str(1),ref:str(2),outside:mark,'freeze.pin':mark}))
      put(dest(k),Buffer.from(v+'\n'));
    put(dest('freeze.json'),encode(rows));
    put(dest('one'),encode(answers[0]));
    const name=i=>'comparison-'+String(i).padStart(4,'0')+'.json';
    const note=i=>JSON.parse(readFileSync(dest(name(i))));
    function trial(expected,ok=false,opening='two',pin='outside',review=false,bound='1'){
      const old=readdirSync(tmp.path).filter(f=>f.startsWith('comparison-')).map(f=>[f,readFileSync(dest(f))]);
      const result=spawnSync(process.execPath,[cmd,'witness','compare',mode,rev,tmp.path,'12',
        dest('round'),dest('ref'),bound,...itinerary,dest('freeze.json'),dest(pin),dest('one'),dest(opening)],
        {encoding:'utf8',env:{},timeout:20000,stdio:['ignore','pipe','pipe']});
      assert.equal(result.status,ok?0:2);
      assert(!result.signal);
      const warning='PRIVATE REVIEW. Preserve the earlier notes. Check their consistency and remaining capacity locally.\n';
      assert.equal(result.stderr.includes(warning),review);
      if(ok){
        const summary=JSON.parse(result.stdout);
        assert.equal(summary.privateCommitmentsMatched,2);
        assert(!summary.independentCustody&&!summary.eligibleForWitness&&!summary.builderOutageProved);
        assert.equal(result.stderr,review?warning:'');
      }else{
        assert.equal(result.stdout,'');
        assert.match(result.stderr,/^INCOMPLETE\./);
        assert.doesNotMatch(result.stderr,/different independent answers|book|account|activity/);
      }
      assert.doesNotMatch(result.stdout+result.stderr,/unavailable|different-results|invalid-opening|matching-openings|[a-f0-9]{40}/);
      assert(!(result.stdout+result.stderr).includes(tmp.path));
      for(const [n,b] of old)assert.deepEqual(readFileSync(dest(n)),b);
      const n=old.length+1;
      const count=readdirSync(tmp.path).filter(f=>f.startsWith('comparison-')).length;
      assert.equal(count,expected?old.length+1:old.length);
      if(expected){
        const file=dest(name(n));
        const previous=n===1?digest('private comparison freeze/1',mark):digest('private comparison attempt/1',note(n-1));
        assert.equal(lstatSync(file).mode&0o777,0o600);
        assert.deepEqual(note(n),{attempt:n,previous,outcome:expected});
        for(const v of [mark,plan,...answers.flatMap(o=>[o.mask,...Object.values(o.result)])])
          assert(!readFileSync(file,'utf8').includes(v));
      }
    }
    run({dest,answers,rows,trial,note,name});
  }finally{tmp.remove()}
}

test('a mismatch is recorded only after both commitments validate',()=>{
  for(const field of ['book','account','activity']){
    const {rows,answers}=pair(field);
    assert.equal(openingStatus(rows,answers),'different-results');
    assert.throws(()=>stage(rows,plan,1800000000000,1,answers));
    assert.equal(openingStatus(rows,[answers[0],{...answers[1],mask:str(98)}]),'invalid-opening');
  }
  const r=pair('book',true);
  assert.equal(openingStatus(r.rows,r.answers),'invalid-opening');
  assert.equal(openingStatus(r.rows,[undefined,null]),'unavailable-and-invalid');
});

test('two valid but different openings leave a private note, never a completed comparison',()=>{
  withRound('book',({dest,trial,answers,note})=>{
    trial('opening-unavailable');
    put(dest('two'),encode(answers[1]));
    trial('different-results');
    trial('invalid-opening',false,'one');
    assert.equal(note(2).outcome,'different-results');
    for(const k of ['compare.json','compare.pin'])assert(!lstatSync(dest(k),{throwIfNoEntry:false}));
  });
});

test('a wait, malformed bytes and a valid retry remain distinct, then the round closes',()=>{
  withRound('',({trial,dest,answers,rows})=>{
    trial('opening-unavailable');
    put(dest('bad'),Buffer.from('{'));
    trial('invalid-opening',false,'bad');
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',true);
    const done=JSON.parse(readFileSync(dest('compare.json')));
    assert.deepEqual(done.slice(0,5),rows);
    assert.deepEqual(done[5].data,answers);
    trial(null);
  });
});

test('unsafe or corrupted material is invalid even when the other file is absent',()=>{
  withRound('',({trial,dest,answers})=>{
    symlinkSync(dest('missing'),dest('link'));
    trial('invalid-opening',false,'link');
    put(dest('huge'),Buffer.alloc(16385,65));
    trial('invalid-opening',false,'huge');
    put(dest('public'),encode(answers[1]));
    chmodSync(dest('public'),0o644);
    trial('invalid-opening',false,'public');
    linkSync(dest('one'),dest('link2'));
    trial('unavailable-and-invalid');
  });
});

test('a wrong outside pin or changed retained freeze cannot create a note',()=>{
  withRound('',({dest,trial})=>{
    put(dest('wrong'),Buffer.from(str(77)+'\n'));
    trial(null,false,'two','wrong');
    writeFileSync(dest('freeze.pin'),str(89)+'\n');
    trial(null);
  });
});

test('a missing middle record or a broken link stops further writes',()=>{
  withRound('',({dest,trial,note,name})=>{
    trial('opening-unavailable');
    trial('opening-unavailable');
    renameSync(dest(name(1)),dest('aside'));
    trial(null);
    renameSync(dest('aside'),dest(name(1)));
    writeFileSync(dest(name(1)),encode({...note(1),outcome:'different-results'}));
    trial(null);
  });
});

test('a damaged last write is kept and a closed comparison cannot be replaced',()=>{
  withRound('',({dest,trial,name})=>{
    put(dest(name(1)),Buffer.from('{"attempt":'));
    trial(null);
    assert.equal(readFileSync(dest(name(1)),'utf8'),'{"attempt":');
  });
  withRound('',({dest,trial})=>{
    put(dest('compare.pin'),Buffer.from('interrupted'));
    trial(null);
    assert.equal(readFileSync(dest('compare.pin'),'utf8'),'interrupted');
  });
});

test('a note from another freeze cannot fill a gap',()=>{
  let earlier;
  withRound('',({trial,note})=>{
    trial('opening-unavailable');
    earlier=note(1);
  });
  withRound('activity',({dest,trial,name})=>{
    put(dest(name(1)),encode(earlier));
    trial(null);
  });
});

test('a fabricated opposite observation warns privately in either direction without deciding which is true',()=>{
  for(const changed of ['','activity']){
    withRound(changed,({trial,dest,answers,note,name,rows})=>{
      const fabricated=changed?'matching-openings':'different-results';
      const current=changed?'different-results':'matching-openings';
      put(dest(name(1)),encode({attempt:1,previous:digest('private comparison freeze/1',recordPin(rows[4])),
        outcome:fabricated}));
      put(dest('two'),encode(answers[1]));
      trial(current,!changed,'two','outside',true);
      assert.equal(note(1).outcome,fabricated);
      assert.equal(note(2).outcome,current);
      for(const k of ['compare.json','compare.pin'])
        assert.equal(!!lstatSync(dest(k),{throwIfNoEntry:false}),!changed);
    });
  }
});

test('a wrong filename records local absence and an invalid bound can leave a match without completion',()=>{
  withRound('',({trial,dest,answers,note})=>{
    put(dest('two'),encode(answers[1]));
    trial('opening-unavailable',false,'typo');
    trial('matching-openings',false,'two','outside',false,'0');
    for(const k of ['compare.json','compare.pin'])assert(!lstatSync(dest(k),{throwIfNoEntry:false}));
    assert.equal(note(2).outcome,'matching-openings');
    trial('matching-openings',true);
    assert.equal(note(1).outcome,'opening-unavailable');
    assert.equal(note(3).outcome,'matching-openings');
  });
});

test('the last eight notes warn before exhaustion and an opening arriving after the limit cannot overwrite history',()=>{
  withRound('',({trial,dest,answers,name,rows,note})=>{
    let previous=digest('private comparison freeze/1',recordPin(rows[4]));
    for(let i=1;i<=247;i++){
      const row={attempt:i,previous,outcome:'opening-unavailable'};
      put(dest(name(i)),encode(row));
      previous=digest('private comparison attempt/1',row);
    }
    trial('opening-unavailable');
    for(let i=249;i<=256;i++)trial('opening-unavailable',false,'two','outside',true);
    put(dest('two'),encode(answers[1]));
    trial(null,false,'two','outside',true);
    assert.equal(note(256).attempt,256);
    for(const k of ['compare.json','compare.pin',name(257)])assert(!lstatSync(dest(k),{throwIfNoEntry:false}));
  });
});

// Exercise the actual holder commands using private, disposable practice
// stations. No source, archive, username, real holding or remote client.
function stations(run,mode='practice',height=12){
  const plan=context(mode,rev,height,str(1),str(2));
  assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const tmp=mkdtempDisposableSync(join(tmpdir(),'two-local-'));
  try{
    const path=(...n)=>join(tmp.path,...n);
    const line=s=>Buffer.from(s+'\n');
    put(path('round'),line(str(1)));
    put(path('ref'),line(str(2)));
    const boot=bootDigest(readFileSync('/proc/sys/kernel/random/boot_id','utf8'));
    const sides=['a','b'];
    const records=sides.map((side,i)=>{
      const receipt=line(str(11+i));
      const dir=path(side);
      mkdirSync(dir,{mode:0o700});
      put(path(side,'receipt'),receipt);
      const secret=str(13+i),args=[plan,side,bytes(receipt),secret,boot];
      const card=attend(...args);
      const ready=reopen(...args,boot,mode);
      put(path(side,'private.json'),encode({secret,boot,card}));
      put(path(side,'arrival.json'),encode(card));
      put(path(side,'check-in.json'),encode(ready));
      return {card,ready};
    });
    const log=[],add=data=>log.push(stage(log,plan,1700000000000+1000*log.length,1,data));
    add(records.map(p=>p.card));add(records.map(p=>p.ready));
    add(str(21));add(str(22));
    const answer={book:str(41),account:str(42),activity:str(43)};
    const pair=records.map(({ready},i)=>disclosed(ready,recordPin(log[3]),answer,str(61+i)));
    add(pair.map(v=>v.held));
    put(path('log'),encode(log));
    const mark=line(recordPin(log[4]));
    put(path('pin'),mark);put(path('copy'),mark);put(path('wrong'),line(str(73)));
    for(const [i,s] of sides.entries()){
      put(path(s,'answer.private.json'),encode(pair[i]));
      put(path(s,'sealed.json'),encode(pair[i].held));
    }
    const invoke=(s,op,expected,additional=[],pin='pin')=>{
      const files=()=>readdirSync(path(s)).map(k=>[k,readFileSync(path(s,k))]);
      const before=files();
      const child=spawnSync(process.execPath,[cmd,'holder',op,mode,rev,s,path(s),
        String(height),path('unused-1'),path('unused-2'),path('round'),path('ref'),path('unused-3'),
        path(s,'receipt'),...(mode.includes('linked')?[path('body'),path('index'),path('other')]:[]),
        path('log'),path(pin),...additional.map(k=>path(k))],
        {env:{},timeout:20000,encoding:'utf8',stdio:['ignore','pipe','pipe']});
      assert.equal(child.signal,null);
      assert.equal(child.status,expected?0:2);
      assert(!(child.stdout+child.stderr).includes(tmp.path));
      assert.doesNotMatch(child.stdout+child.stderr,/[a-f0-9]{40}|private-opening|sealed\.json/);
      if(expected){
        assert.equal(child.stderr,'');
        const report=JSON.parse(child.stdout);
        assert.equal(report.event,op);
        assert.equal(report.privateCommitmentsMatched,0);
        assert(!report.independentCustody&&!report.eligibleForWitness&&!report.initialTrustEstablished);
      }else{
        assert.equal(child.stdout,'');
        assert.match(child.stderr,/^INCOMPLETE\./);
      }
      if(!expected||op==='check-freeze')assert.deepEqual(files(),before);
      else{
        assert.deepEqual(files().filter(([k])=>k!=='opening.json'),before);
        assert.deepEqual(readFileSync(path(s,'opening.json')),encode(pair[sides.indexOf(s)].opening));
        assert.equal(lstatSync(path(s,'opening.json')).mode&0o777,0o600);
      }
    };
    run({invoke,path,mark});
  }finally{tmp.remove()}
}

test('check-freeze checks both local inputs without writing or disclosing either opening',()=>{
  stations(({invoke,path})=>{
    symlinkSync(path('copy'),path('alias'));
    for(const side of ['a','b']){
      for(const other of [[],['pin'],['absent'],['alias'],['wrong'],['copy','wrong']])
        invoke(side,'check-freeze',false,other);
      invoke(side,'check-freeze',false,['copy'],'wrong');
      invoke(side,'check-freeze',true,['copy']);
    }
    linkSync(path('copy'),path('alias2'));
    invoke('a','check-freeze',false,['alias2']);
  });
});

test('open-checked rereads the separate pin at release, even after a successful check',()=>{
  stations(({invoke,path,mark})=>{
    for(const s of ['a','b'])invoke(s,'check-freeze',true,['copy']);
    writeFileSync(path('copy'),str(74)+'\n');
    for(const s of ['a','b']){
      for(const other of [[],['pin'],['wrong'],['copy']])invoke(s,'open-checked',false,other);
    }
    writeFileSync(path('copy'),mark);
    for(const s of ['a','b']){
      invoke(s,'open-checked',false,['copy'],'wrong');
      invoke(s,'open-checked',true,['copy']);
      invoke(s,'open-checked',false,['copy']);
    }
  });
});

test('old fictional open remains possible and the resulting packet cannot prove how it was opened',()=>{
  stations(({invoke})=>{
    invoke('a','open-checked',false,['wrong']);
    invoke('a','open',true);
    // No retained check receipt is required. The two files alone cannot
    // demonstrate separate custody, common delivery or a prior mutual check.
    invoke('b','open-checked',true,['copy']);
  });
});

function localReview(run,mixed=false){
  const away=mkdtempDisposableSync(join(tmpdir(),'caw-retained-'));
  try{
    withRound('',({trial,dest,answers,name,note})=>{
      const dir=dest('.');
      const frozen=join(away.path,'one.pin'),done=join(away.path,'two.pin');
      put(frozen,readFileSync(dest('freeze.pin')));
      const snapshot=()=>[dir,away.path].map(d=>readdirSync(d).sort().map(k=>{
        const path=join(d,k);
        const {dev,ino,mode,nlink,size,mtimeNs,ctimeNs}=lstatSync(path,{bigint:true});
        // Leave atime out. Reading the files can change it.
        return [k,dev,ino,mode,nlink,size,mtimeNs,ctimeNs,readFileSync(path)];
      }));
      const review=(items,event='',warn=false,route='itinerary')=>{
        const before=snapshot();
        const p=spawnSync(process.execPath,[cmd,'witness','review',mixed?'mixed-practice':'practice',rev,dir,'12',
          dest('round'),dest('ref'),'1',...(mixed?[dest(route)]:[]),...items],{encoding:'utf8',env:{},
            stdio:['ignore','pipe','pipe'],timeout:20000});
        assert.deepEqual(snapshot(),before);
        assert.equal(p.signal,null);
        assert.equal(p.status,event?0:2);
        const log=p.stdout+p.stderr;
        assert(!log.includes(dir)&&!log.includes(away.path));
        assert.doesNotMatch(log,/[a-f0-9]{40}|different-results|opening-unavailable|matching-openings|invalid-opening/);
        assert.equal(p.stderr.includes('PRIVATE REVIEW.'),warn);
        if(!event){
          assert.equal(p.stdout,'');assert.match(p.stderr,/^INCOMPLETE\./);return;
        }
        const report=JSON.parse(p.stdout);
        assert.equal(report.event,event);
        assert.equal(report.privateCommitmentsMatched,event==='review-log'?2:0);
        assert(!report.eligibleForWitness&&!report.independentCustody&&!report.builderOutageProved);
        return log;
      };
      run({trial,dest,answers,review,frozen,done,name,note,away:away.path});
    },mixed);
  }finally{away.remove()}
}

test('returning to the same freeze requires the separate pin and never turns a note into completion',()=>{
  localReview(({trial,dest,answers,review,frozen,done})=>{
    review([]);review([dest('freeze.pin')]);
    trial('opening-unavailable');
    review([frozen],'review-notes');
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',false,'two','outside',false,'0');
    review([frozen],'review-notes');
    review([frozen,done]);
    trial('matching-openings',true);
    review([frozen]);review([frozen,dest('compare.pin')]);
    put(done,readFileSync(dest('compare.pin')));
    review([frozen,done],'review-log');
    review([done,frozen]);
    writeFileSync(done,str(97)+'\n');
    review([frozen,done]);
    writeFileSync(done,readFileSync(dest('compare.pin')));
    const changed=JSON.parse(readFileSync(dest('compare.json')));
    changed[5].data[0].mask=str(31);
    writeFileSync(dest('compare.json'),encode(changed));
    review([frozen,done]);
  });
});

test('a fabricated tail on return warns about inconsistent local evidence without replacing the completed log',()=>{
  localReview(({trial,dest,answers,review,frozen,done,name,note})=>{
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',true);
    put(done,readFileSync(dest('compare.pin')));
    const packet=dest(name(1));
    writeFileSync(packet,encode({...note(1),outcome:'different-results'}));
    review([frozen,done],'review-log',true);
    writeFileSync(packet,encode({...note(1),outcome:'matching-openings',previous:str(9)}));
    review([frozen,done]);
  });
});

test('a partial final record is never silently downgraded to a notes-only review',()=>{
  for(const k of ['compare.json','compare.pin']){
    localReview(({trial,dest,review,frozen,done})=>{
      trial('opening-unavailable');
      put(dest(k),Buffer.from('interrupted'));
      put(done,Buffer.from(str(95)+'\n'));
      review([frozen]);review([frozen,done]);
    });
  }
});

// R-03. Removing files from a disposable working copy cannot erase the
// obligation to check a pin already held elsewhere. Move rather than destroy
// the fictional pair so we can check the original again.
test('missing both final files stays unresolved when a separate comparison pin was retained',()=>{
  localReview(({trial,dest,answers,review,frozen,done,away})=>{
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',true);
    put(done,readFileSync(dest('compare.pin')));
    const before=review([frozen,done],'review-log');
    for(const k of ['compare.json','compare.pin'])renameSync(dest(k),join(away,k));
    review([frozen,done]);
    const notes=review([frozen],'review-notes');
    assert.notEqual(notes,before);
    for(const k of ['compare.json','compare.pin'])renameSync(join(away,k),dest(k));
    assert.equal(review([frozen,done],'review-log'),before);
  });
});

test('quiet early refusal cannot clear a conflicting private history',()=>{
  localReview(({trial,dest,answers,review,frozen,done,name,note})=>{
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',true);
    put(done,readFileSync(dest('compare.pin')));
    const first=note(1);
    put(dest(name(2)),encode({attempt:2,previous:digest('private comparison attempt/1',first),
      outcome:'different-results'}));
    review([frozen]); // Required comparison pin absent. Stops before warning.
    trial(null);     // Already compared. No new record or warning.
    review([frozen,done],'review-log',true);
    assert.equal(note(2).outcome,'different-results');
  });
});

test('notes-only output does not tell a bystander whether a matching or different result was observed',()=>{
  localReview(({trial,dest,answers,review,frozen,name,note})=>{
    trial('opening-unavailable');
    const waiting=review([frozen],'review-notes');
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',false,'two','outside',false,'0');
    assert.equal(review([frozen],'review-notes'),waiting);
    // Artificial replacement of the last note. It has no separately held
    // successor. A quiet review cannot prove earlier notes were preserved.
    const tail=note(2);
    writeFileSync(dest(name(2)),encode({...tail,outcome:'different-results'}));
    assert.equal(review([frozen],'review-notes'),waiting);
    assert.equal(note(2).outcome,'different-results');
  });
});

test('a completed comparison may use note 256 and still needs the pins on return',()=>{
  localReview(({trial,dest,answers,review,frozen,done,name,note})=>{
    trial('opening-unavailable');
    let previous=digest('private comparison attempt/1',note(1));
    for(let i=2;i<=255;i++){
      const row={attempt:i,previous,outcome:'opening-unavailable'};
      put(dest(name(i)),encode(row));
      previous=digest('private comparison attempt/1',row);
      if(i===248||i===249)review([frozen],'review-notes',i===249);
    }
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',true,'two','outside',true);
    put(done,readFileSync(dest('compare.pin')));
    assert.equal(note(256).outcome,'matching-openings');
    review([frozen,done],'review-log',true);
  });
});

test('every linked reader checks the extra pin after its own archive inputs',()=>{
  for(const [mode,n] of [['linked-practice',12],['two-linked-practice',12],['legacy-linked-practice',170]]){
    stations(({invoke,path})=>{
      invoke('a','check-freeze',false,[]);
      invoke('a','check-freeze',false,['pin']);
      invoke('a','check-freeze',false,['wrong']);
      invoke('a','check-freeze',true,['copy']);
      writeFileSync(path('copy'),str(74)+'\n');
      invoke('a','open-checked',false,['copy']);
      writeFileSync(path('copy'),readFileSync(path('pin')));
      invoke('a','open-checked',true,['copy']);
    },mode,n);
  }
});

test('mixed witness reopens the same route without treating notes as a completed return',()=>{
  // Test only the witness interface on artificial packets. No holder replay.
  localReview(({trial,dest,answers,review,frozen,done})=>{
    trial('opening-unavailable');
    review([frozen],'review-notes');
    review([frozen],'',false,'outside');
    put(dest('two'),encode(answers[1]));
    trial('matching-openings',true);
    put(done,readFileSync(dest('compare.pin')));
    review([frozen,done],'',false,'outside');
    review([frozen,done],'review-log');
  },true);
});
