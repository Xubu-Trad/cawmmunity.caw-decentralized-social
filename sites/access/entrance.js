// A change of language is local. Carry the choice to the other guide in the
// URL fragment only. No location, post, profile or identifier is sent to a translator.
(() => {
  'use strict';
  const here = location.hash.match(/^#~(en|ja)\/(.*)$/);
  if (here) history.replaceState(history.state, '', location.pathname + location.search +
    (here[2] ? '#' + here[2] : ''));
  window.cawLanguage = startLanguage(messages);
  if (here) window.cawLanguage.switchTo(here[1], true);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || !link.matches('[data-guide],.switch,.passage,[href*="codes.html"],[href*="tech.html"],[data-cross],[href*="decisions.html"]')) return;
    const url = new URL(link.href);
    if (!['https://cawmmunity.tech','https://cawmmunity.codes',location.origin].includes(url.origin)) return;
    if (url.pathname === location.pathname && url.origin === location.origin) return;
    // Do not touch external links, sign-in destinations or test app ports.
    const original = link.href;
    url.hash = '~' + window.cawLanguage.language + '/' + url.hash.slice(1);
    link.href = url.href;
    setTimeout(() => { if (link.href === url.href) link.href=original; },0);
  });
  function openTarget() {
    const target = document.getElementById(location.hash.slice(1));
    const details = target?.closest('details.access-detail');
    if (details) {
      details.open = true;
      requestAnimationFrame(()=>target.scrollIntoView());
    }
  }
  window.addEventListener('hashchange', openTarget);
  openTarget();
})();
