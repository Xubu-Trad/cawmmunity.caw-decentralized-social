// Synthetic comparison only. No account material, witness contact or archive.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempDisposableSync,readFileSync,writeFileSync,lstatSync,readdirSync,
  renameSync,symlinkSync,linkSync,chmodSync} from 'node:fs';
import {networkInterfaces,tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest} from './custody-visit.mjs';
import {encode,put} from './range-reader.mjs';
import {attend,reopen,disclosed,recordPin,stage,context,openingStatus} from './range-pair.mjs';

const cmd=fileURLToPath(new URL('range-session.mjs',import.meta.url));
const str=n=>n.toString(16).padStart(64,'0');
const rev='c'.repeat(40);
const plan=context('practice',rev,12,str(1),str(2));
function pair(change='',reuse=false){
  const rows=[],add=data=>rows.push(stage(rows,plan,1700000000000+1000*rows.length,1,data));
  const cards=['a','b'].map((side,i)=>[plan,side,str(11+i),str(13+i),str(15+i)]);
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
function withRound(change,run){
  assert(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal));
  const tmp=mkdtempDisposableSync(join(tmpdir(),'caw-compare-'));
  try{
    const dest=name=>join(tmp.path,name);
    const {rows,answers}=pair(change);
    const mark=recordPin(rows[4]);
    for(const [k,v] of Object.entries({round:str(1),ref:str(2),outside:mark,'freeze.pin':mark}))
      put(dest(k),Buffer.from(v+'\n'));
    put(dest('freeze.json'),encode(rows));
    put(dest('one'),encode(answers[0]));
    const name=i=>'comparison-'+String(i).padStart(4,'0')+'.json';
    const note=i=>JSON.parse(readFileSync(dest(name(i))));
    function trial(expected,ok=false,opening='two',pin='outside'){
      const old=readdirSync(tmp.path).filter(f=>f.startsWith('comparison-')).map(f=>[f,readFileSync(dest(f))]);
      const result=spawnSync(process.execPath,[cmd,'witness','compare','practice',rev,tmp.path,'12',
        dest('round'),dest('ref'),'1',dest('freeze.json'),dest(pin),dest('one'),dest(opening)],
        {encoding:'utf8',env:{},timeout:20000,stdio:['ignore','pipe','pipe']});
      assert.equal(result.status,ok?0:2);
      assert(!result.signal);
      if(ok){
        const summary=JSON.parse(result.stdout);
        assert.equal(summary.privateCommitmentsMatched,2);
        assert(!summary.independentCustody&&!summary.eligibleForWitness&&!summary.builderOutageProved);
        assert.equal(result.stderr,'');
      }else{
        assert.equal(result.stdout,'');
        assert.match(result.stderr,/^INCOMPLETE\./);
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
