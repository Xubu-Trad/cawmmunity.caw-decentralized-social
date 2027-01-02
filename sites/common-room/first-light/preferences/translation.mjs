import {choices} from './policy.mjs';
import {bundle,patch,source} from './tools.mjs';
import assert from 'node:assert/strict';

// Everything here is applied to the paired public reader. Neither the text of
// a post nor the model response is saved in the preference record.
export function translation(js){
  const start=js.indexOf('      if(!from&&supported(lang)){');
  const end=js.indexOf('      if(!active()||timed)return;\n      if(same(from,target))',start);
  assert(start>0&&end>start);
  const detect=js.slice(start,end);
  assert(detect.includes('detector.detect(original,options)'));
  return patch(js,[
    ["let automatic=read('translate.v1')!=='off';",
     `const requested=read('translate.v1');
let automatic=requested==='on'||(requested===null&&names.some(([id])=>id===read('language.v1')));`],
    ["const reply=window.cawPhrases[target][entry.index];",
     "const reply=window.cawPhrases[target]?.[entry.index];if(!reply)return null;"],
    ["const englishPhrase=phrasebook();",[
      'const englishPhrase=phrasebook();',bundle({rules:3,tab:4,likely:5,original:6}),
      choices.toString(),source('picker.js')
    ].join('\n')],
    ['function translate(source,manualFrom,download=false,once=false,output,installed=false){',
     'function translate(source,manualFrom,download=false,once=false,output,installed=false,detected){'],
    ["  function publish(values){",`  const mixed=!manualFrom&&conflictingHints(phrases);
  const evidence=manualFrom||(mixed?'':localHint(original)||exactHint(phrases)||detected||'');
  function publish(values,from=evidence){`],
    ["    box.replaceChildren(field('small','globe.translated'),btn,revise);",
     `    const notice=field('small','globe.translated');
    box.replaceChildren(notice);
    labelPair(box,from,target,!manualFrom);
    box.append(btn,revise);`],
    ["plan.restore();choice('manual',manualFrom)", "plan.restore();choice('manual',from)"],
    ["const from=detected||manualFrom||localHint(original)||selectedDefault(target);",
     "const from=detected||evidence||(mixed?'':selectedDefault(target));"],
    ["  const lang=name=>names.find(a=>a[0]===name)?.[1]||name;",
     "  const lang=nativeName;"],
    ["  if(!automatic&&!once){",
     `  // Try an already available detector once, in the existing bounded queue.
  // Explicit manual attempts retain browser activation for pack requests.
  if(mixed&&once)return choice('manual');
  if(!mixed&&!evidence&&detected===undefined&&!manualFrom&&!download&&!installed&&supported(window.LanguageDetector)&&
      (once||automatic||prefs.has(page,'auto'))){
    const button=field('button','translateNow','passage-action');button.type='button';
    button.onclick=()=>translate(source,undefined,false,true,target,false,'');
    box.replaceChildren(button);
    pending.push(async()=>{
      if(!active())return;
      const likely=await preflight(phrases,signal);
      if(active())translate(source,undefined,false,once,target,false,likely);
    });
    drain();return;
  }
  if(!once&&(mixed||!prefs.auto(evidence,target,automatic))){`],
    ["btn.onclick=()=>translate(source,localHint(original)||undefined,false,true);",
     "btn.onclick=()=>translate(source,undefined,false,true,undefined,false,evidence||undefined);"],
    ['  const key=JSON.stringify([target,manualFrom||"",phrases]);',
     "  const key=JSON.stringify([target,evidence||selectedDefault(target),phrases]);"],
    ["const quick=phrases.map(chunk=>offline(chunk,target,manualFrom)??(",
     "const quick=phrases.map(chunk=>offline(chunk,target,evidence)??("],
    ["target==='en'&&(!manualFrom||base(manualFrom)==='ja')?",
     "target==='en'&&(!evidence||base(evidence)==='ja')?"],
    ["const local=window.Translator,lang=window.LanguageDetector;","const local=window.Translator;"],
    ["const hint=manualFrom||localHint(original)||selectedDefault(target);","const hint=evidence||selectedDefault(target);"],
    ["let detector,translator,from=manualFrom||(localHint(original)==='ja'?'ja':'');",
     "let translator,from=hint;"],
    [detect,''],
    ["      if(!from)from=localHint(original)||selectedDefault(target);",''],
    ["try{detector?.destroy()}catch{}try{translator?.destroy()}catch{}",
     "try{translator?.destroy()}catch{}"],
    ["      publish(lines);","      publish(lines,spec.from);"],
    ["      if(allow&&automatic&&target===ui.language)","      if(allow&&target===ui.language&&prefs.auto(spec.from,target,automatic))"],
    ["if(spec.from===localHint(original)||!localHint(original)&&spec.from===selectedDefault(target))remember(key,lines);",
     "if(same(spec.from,evidence||selectedDefault(target)))remember(key,lines);"],
    ["    nativePick.hidden=!!spec;",
     "    nativePick.hidden=!!spec||!native;"],
    ["    dialog.close();dialog.remove();",
     "    if(canSeePublic&&read('translate.v1')===null)write('translate.v1',automatic?'on':'off');\n    dialog.close();dialog.remove();"],
    ["  more.append(summary,side,destination,nativePick);",
     `  more.append(summary);
  if(!manualFrom&&evidence&&same(from,evidence))labelPair(more,evidence,choose.value,true);
  more.append(side,destination,nativePick);`],
    ["  controls.append(more);box.replaceChildren(controls);",
     "  if(promptOnly||once)more.open=true;\n  controls.append(more);box.replaceChildren(controls);"],
    ["  pick.onchange=choose.onchange=changed;",
     "  pick.onchange=choose.onchange=()=>{more.querySelector('.lang-route')?.remove();changed()};"],
    ["  known.set(source,{text});",
     `  const previous=known.get(source);
  if(previous){
    previous.ctrl?.abort();previous.box?.remove();
    if(previous.text===text)previous.prose?.restore();
  }
  known.set(source,{text});`],
  ]);
}
