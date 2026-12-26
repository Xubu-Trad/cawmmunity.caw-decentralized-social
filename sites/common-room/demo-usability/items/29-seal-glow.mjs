// Right after signing in, the CAW seal (top right) pulses twice (1.4 s in all)
// as it turns into your picture. Saving a new or removed profile picture
// pulses the same way once the seal shows the new picture; only choosing a
// file, or a failed save, does not. It does not glow on a reload, on
// moving between pages, or on later Journal redraws: the tab remembers (in
// sessionStorage) whether it last saw you signed out, and only that change
// glows. Nothing moves: the glow is a shadow and a fade on the picture. With
// the device's "reduce motion" setting, or with the site's banner motion
// paused, the picture appears without the glow. Needs 24 and 26.
export default {
  id: 'seal-glow',
  title: 'The seal glows once when you have just signed in',
  edits: [
    {
      file: 'i-social.js',
      find: '    if (!crystal || !nav) return;\n',
      replace: `    if (!crystal || !nav) return;
    const sealKey = 'caw.demo.seal.v1';
    let was = null;
    try {
      was = sessionStorage.getItem(sealKey);
      // The first check on page load must not mark a signed-in tab as signed out.
      if (me) sessionStorage.setItem(sealKey, 'in');
      else if (!demoSeal.starting || was === null) sessionStorage.setItem(sealKey, 'out');
    } catch {}
    // A saved new or removed picture glows too, but only once the seal really
    // shows a different picture (a failed save changes nothing, so no glow).
    const faceHtml = me ? avatar(me) : '';
    const changedPicture = !!me && demoSeal.pendingGlow && demoSeal.lastFace !== undefined && demoSeal.lastFace !== faceHtml;
    demoSeal.pendingGlow = false;
    demoSeal.lastFace = faceHtml;
    if (me && was === 'out') try { sessionStorage.removeItem('caw.demo.card.v1'); } catch {}
    const glow = !!me && (was === 'out' || changedPicture) &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      !document.documentElement.hasAttribute('data-motion-paused');
`,
    },
    {
      file: 'i-social.js',
      find: '    crystal.parentElement.append(face);\n',
      replace: `    crystal.parentElement.append(face);
    // The Journal redraws right after sign-in and rebuilds the picture; the
    // rebuilt one carries on the same glow instead of cutting it short.
    if (glow) demoSeal.glowStart = performance.now();
    const elapsed = performance.now() - (demoSeal.glowStart || -1e9);
    if (elapsed < 1400) {
      face.style.animationDelay = -Math.round(elapsed) + 'ms';
      face.classList.add('demo-glow');
      face.addEventListener('animationend', () => face.classList.remove('demo-glow'), {once: true});
      setTimeout(() => face.classList.remove('demo-glow'), 1700 - elapsed);
    }
`,
    },
    {
      file: 'i-social.js',
      find: "    try { if (!document.querySelector('#seal .demo-account')) demoSeal(null); } catch {}",
      replace: "    try { if (!document.querySelector('#seal .demo-account')) { demoSeal.starting = true; demoSeal(null); } } catch {} finally { demoSeal.starting = false; }",
    },
    {
      file: 'i-social.js',
      find: "    const link = event.target.closest?.('#seal .demo-account-in');",
      replace: "    if (event.target.closest?.('a[href^=\"/signout-with-chatgpt\"]')) { try { sessionStorage.setItem('caw.demo.seal.v1', 'out'); } catch {} }\n    const link = event.target.closest?.('#seal .demo-account-in');",
    },
    {
      file: 'i-social.js',
      find: "about:root.querySelector('#bio').value,portrait};",
      replace: "about:root.querySelector('#bio').value,portrait};\n        if (portrait !== null) demoSeal.pendingGlow = true;",
    },
  ],
  append: [{
    file: 'reading.css',
    text: [
      // Two soft pulses in 1.4 s (well under three flashes a second).
      '@keyframes demo-seal-glow{0%{opacity:0;filter:brightness(2.6);box-shadow:0 0 0 2px #3ee07a,0 0 4px 6px rgba(255,255,255,.95)}18%{opacity:1;filter:brightness(1.8);box-shadow:0 0 0 2px #3ee07a,0 0 14px 10px rgba(160,255,200,.75)}45%{opacity:1;filter:none;box-shadow:0 0 0 2px #3ee07a,0 0 0 0 rgba(62,224,122,0)}68%{opacity:1;filter:brightness(1.8);box-shadow:0 0 0 2px #3ee07a,0 0 14px 10px rgba(160,255,200,.75)}100%{opacity:1;filter:none;box-shadow:0 0 0 2px #3ee07a,0 0 0 0 rgba(62,224,122,0)}}',
      'html #seal > summary > .demo-me.demo-glow{animation:demo-seal-glow 1.4s ease-in-out 1 both}',
      '@media (prefers-reduced-motion: reduce){html #seal > summary > .demo-me.demo-glow{animation:none}}',
    ].join('\n'),
  }],
};
