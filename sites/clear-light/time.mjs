// Reading 16.2. The invitation belongs to a single page. Retain the original
// browser marker, host identity, trusted gesture and account checks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export function patchTiming(client) {
  assert.equal(createHash('sha256').update(client).digest('hex'),
    '8fd49eccebeeb1f3924240c1a43c8df10c5a49cc0f3155ee0ccb6db0d5d308d0');
  function once(a,b) {
    assert.equal(client.split(a).length,2,'Expected exactly one entry guard');
    client=client.replace(a,b);
  }
  once(`      if (!cache(intentKey,JSON.stringify({at:Date.now(),marker,end:lastEnd()}))) {`,
       `      const tick=Math.floor(performance.timeOrigin+performance.now());
      if (!Number.isSafeInteger(tick) || tick<0 ||
          !cache(intentKey,JSON.stringify({at:Date.now(),tick,marker,end:lastEnd()}))) {`);
  once(`    if (!choice || !/^[a-f0-9-]{36}$/.test(ids[0]) || choice.marker!==ids[0] ||
        !Number.isSafeInteger(choice.at) || Date.now()<choice.at ||
        Date.now()-choice.at>=maxReturnAge || choice.end!==lastEnd() ||
        performance.getEntriesByType('navigation')[0]?.type==='back_forward') return null;
    return choice;
  }
  localEnd=lastEnd();
  const next=arrival();`,
  `    const accepted=performance.now(), now=Date.now();
    if (!choice || !/^[a-f0-9-]{36}$/.test(ids[0]) || choice.marker!==ids[0] ||
        !Number.isSafeInteger(choice.at) || choice.at<0 || !Number.isSafeInteger(now) ||
        !Number.isFinite(accepted) || accepted<0 || choice.end!==lastEnd() ||
        performance.getEntriesByType('navigation')[0]?.type==='back_forward') return null;
    // The absolute browser time spans documents. Legacy returns had only
    // a wall time, so they still reject any reversal before arrival.
    const wall=now-choice.at;
    let age=wall;
    if (choice.tick!==undefined) {
      const elapsed=Math.floor(performance.timeOrigin+accepted)-choice.tick;
      if (!Number.isSafeInteger(choice.tick) || choice.tick<0 ||
          !Number.isSafeInteger(elapsed) || elapsed<0) return null;
      age=Math.max(wall,elapsed);
    }
    if (age<0 || age>=maxReturnAge || wall<=-maxReturnAge) return null;
    return {at:choice.at,end:choice.end,age,accepted};
  }
  localEnd=lastEnd();
  const next=arrival();
  // After an accepted return, measure elapsed time in this document. A
  // wall-clock correction must never restart the five-minute window. Keep
  // counting time spent away and expire on either clock, including sleep.
  function timeLeft() {
    if (!next || next.end!==lastEnd()) return 0;
    const elapsed=performance.now()-next.accepted, now=Date.now();
    if (!Number.isFinite(elapsed) || elapsed<0 || !Number.isSafeInteger(now)) return 0;
    if (now-next.at<=-maxReturnAge) return 0;
    return Math.max(0,maxReturnAge-Math.max(now-next.at,next.age+elapsed));
  }`);
  once(`    if (!next || next.end!==lastEnd() || Date.now()-next.at>=maxReturnAge ||`,
       `    if (timeLeft()<=0 ||`);
  once(`          Date.now()<next.at || Date.now()-next.at>=maxReturnAge || next.end!==lastEnd()) {`,
       `          timeLeft()<=0) {`);
  once(`        Math.max(1,next.at+maxReturnAge-Date.now()));`,
       `        Math.max(1,Math.ceil(timeLeft())));`);
  return client;
}
