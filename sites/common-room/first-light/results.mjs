// Validate all saved rows before summarizing them. No network or profile access.
// A compact report is a convenience for reviewers. Keep your independent logs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {hash} from './notice.mjs';

const [pair,...runs]=process.argv.slice(2);
assert(pair&&runs.length,'node results.mjs PAIR OUTPUT_DIRECTORY [OUTPUT_DIRECTORY ...]');
const load=p=>JSON.parse(readFileSync(p,'utf8'));
const b=load(join(pair,'build.json'));
assert(/^[0-9a-f]{40}$/.test(b.revision)&&b.after.includes(b.revision.slice(0,10)));
const matrix=[[390,844,'en'],[1440,900,'en'],[820,1180,'ja'],[360,780,'fa']];
const sites=['codes','tech'];
const seen=new Set(),results=[];
for(const output of runs){
  const f=join(output,'browser.json');
  const {mode,engine,device,stamp,revision,rows}=load(f);
  assert(['chromium','webkit','firefox'].includes(engine));
  assert(['local',...sites].includes(mode)&&/^\d+(\.\d+){1,4}$/.test(device));
  assert.equal(stamp,b.after); assert.equal(revision,b.revision);
  const key=engine+' '+device+' '+mode;
  assert(!seen.has(key),'duplicate '+key);
  seen.add(key);
  const local=mode==='local',wk=engine==='webkit';
  const lines=[...rows];
  let positions=0,authPrompts=0,policyReports=0;
  const take=()=>{assert(lines.length,'incomplete result for '+key);return lines.shift()};
  const check=(r,w,h)=>{
    assert.deepEqual(r.viewport,[w,h]);
    assert(r.position==='fixed'&&r.placement==='art'&&r.inside&&r.overflow<=1);
    assert(r.edges.length===4&&r.edges.every(n=>Number.isInteger(n)&&Math.abs(n)<=12));
    assert(r.size.length===2&&r.size.every(n=>n>=42));
    assert(r.gap.length===2&&r.gap.every(n=>n>=0&&n<=85));
    positions++;
  };
  const read=(r,site,w,h,l)=>{
    assert.deepEqual([r.site,r.w,r.h,r.lang,r.writes],[site,w,h,l,0]);
    assert(Number.isSafeInteger(r.providerInline)&&r.providerInline>=0);
    if(local)assert.equal(r.providerInline,0);
    policyReports+=r.providerInline;
  };
  for(const site of local?sites:[mode]){
    for(const [w,h,l] of matrix){
      const r=take();
      read(r,site,w,h,l);
      assert(r.picker&&r.reloaded);
      assert(r.plain?.pressed&&r.plain.themeControls&&r.plain.lastPaper);
      assert(Number.isInteger(r.plain.drift)&&r.plain.drift>=0&&r.plain.drift<=2);
      assert.equal(r.languageFilesAtEntry,l==='en'?0:1);
      if(local&&w===390)assert.equal(r.allLanguages,29);
      if(local&&l==='fa')assert.equal(r.additionalRtlReloads,4);
      if(site==='tech'){
        assert(r.guest&&r.guestProfile&&r.boards===29);
        assert.deepEqual(r.tabs,{visits:7,returnLink:true,samplesSeparate:true,accountHint:true});
        if(r.invite)authPrompts++;
        if(local)assert(r.invite);
      }
      if(!wk&&(w===390||w===820)){
        check(r.frame.upright,w,h);
        check(r.frame.sideways,h,w);
        check(r.frame.returned,w,h);
        assert.deepEqual(r.frame.upright.edges,r.frame.returned.edges);
      }else check(r.frame,w,h);
    }
    if(wk)for(const [w,h,l] of [[844,390,'en'],[1180,820,'ja']]){
      const r=take();
      read(r,site,w,h,l);
      assert(r.standaloneLandscape);
      check(r.frame,w,h);
    }
    if(local){
      const r=take();
      assert.equal(r.site,site);
      assert(r.refusedChangedTranslation&&r.failedChoiceKeptLanguage&&r.firstEscape&&r.retry);
      const held=take();
      const [w,h,id,cancelled]=site==='codes'?[820,1180,'ja','es']:[360,780,'fa','ja'];
      assert.deepEqual(held,{site,w,h,lang:id,stablePress:true,dragPreservedPreview:cancelled,
        confirmed:id,reads:2,writes:0});
    }
  }
  if(local)for(const [w,h,l] of [[390,844,'en'],[1440,900,'ja']]){
    const r=take();
    assert.deepEqual([r.w,r.h,r.lang,r.profiles,r.extraTab,r.refresh],[w,h,l,2,'guest','guest']);
    assert.deepEqual([r.copied,r.expired,r.duplicate],['guest','guest','guest']);
    assert(r.loginReplay===0&&r.ownReactions===0&&r.writes>0);
    assert(r.draftKept&&r.topicIsolation&&r.photo&&r.reply&&r.otherBrowserUnchanged);
  }
  assert.equal(lines.length,0);
  results.push({mode,engine,device,records:rows.length,frameChecks:positions,signInPrompts:authPrompts,
    inlinePolicyReports:policyReports,network:local?'loopback fixtures':'signed-out GET only',sha256:hash(readFileSync(f))});
}
console.log(JSON.stringify({revision:b.revision,reading:b.after,results},null,2));
