'use strict';

// Keep each download self-contained. Only the two canonical sites navigate across domains.
if (['cawmmunity.tech', 'cawmmunity.codes'].includes(location.hostname)) {
  for (const link of document.links) {
    const match = /^\/(codes|tech)\.html$/.exec(link.pathname);
    if (link.origin === location.origin && match) {
      link.href = 'https://cawmmunity.' + match[1] + '/' + link.hash;
    }
  }
}

// A theme changes the illustrations and ink, never the release or calculator inputs.
function gallery() {
  const presets = new Map([
    ['dream', 'A Hunter’s Dream'], ['xubu', 'Xubu Trad'], ['eileen', 'Eileen the Crow'],
    ['cipher', 'White Hat'], ['gilgamesh', 'Gilgamesh'], ['enkidu', 'Enkidu'], ['shiba', 'Shiba Inu']
  ]);
  const art = document.querySelector('[data-scene-art]');
  const base = art.src.slice(0, -'dream.webp'.length);
  const companionArt = document.querySelector('.passage img');
  const companionBase = companionArt.src.slice(0, -'dream.webp'.length);
  const originalAlt = art.alt;
  const toggle = document.querySelector('#theme-toggle');
  const modal = document.createElement('dialog');
  modal.setAttribute('aria-labelledby', 'gallery-title');
  modal.innerHTML = '<div class="between"><h2 id="gallery-title">Choose a theme</h2>' +
    '<button class="close" aria-label="Close themes">×</button></div><div class="visions"></div>';
  const choices = modal.querySelector('.visions');
  for (const [id, name] of presets) {
    const button = document.createElement('button');
    button.dataset.preset = id;
    button.textContent = name;
    button.addEventListener('click', () => {
      select(id, true);
      if (/^https?:$/.test(location.protocol)) {
        const url = new URL(location.href);
        url.searchParams.set('theme', id);
        history.replaceState(null, '', url);
      }
      modal.close();
    });
    choices.append(button);
  }
  document.body.append(modal);
  modal.querySelector('.close').onclick = () => modal.close();
  modal.onclick = e => {
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
      if (e.target === modal) modal.close();
    }
  };
  toggle.onclick = () => {
    if (!choices.querySelector('img')) {
      for (const button of choices.children) {
        const preview = new Image();
        preview.alt = '';
        preview.src = base + button.dataset.preset + '.webp';
        button.prepend(preview);
      }
    }
    modal.showModal();
    choices.querySelector('[aria-pressed="true"]').focus();
  };
  toggle.hidden = false;
  const storageKey = 'caw.illustrations.v1';
  const companions = Array.from(document.links).filter(a =>
    (a.protocol === 'https:' && ['cawmmunity.tech','cawmmunity.codes'].includes(a.host) && a.host !== location.host) ||
    (a.origin === location.origin && a.pathname !== location.pathname && /\/(tech|codes|index)\.html$/.test(a.pathname)));
  function select(id, remember) {
    document.documentElement.dataset.theme = id;
    const src = base + id + '.webp';
    if (src !== art.src) art.src = src;
    const other = companionBase + id + '.webp';
    if (other !== companionArt.src) companionArt.src = other;
    art.alt = id === 'dream' ? originalAlt : presets.get(id) +
      (document.body.classList.contains('docs') ? ' studying a manuscript by candlelight.' : ' overlooking a moonlit city of spires.');
    art.nextElementSibling.textContent = presets.get(id);
    toggle.setAttribute('aria-label', 'Choose a theme. Current theme is ' + presets.get(id));
    for (const b of choices.children) b.setAttribute('aria-pressed', String(b.dataset.preset === id));
    if (!remember) return;
    for (const link of companions) {
      const url = new URL(link.href);
      url.searchParams.set('theme', id);
      link.href = url.href;
    }
    try {
      const found = new Set(['dream', id, ...known]);
      localStorage.setItem(storageKey, JSON.stringify({active:id, found:[...found]}));
      known = [...found];
    } catch { /* The URL and links carry the choice when storage is unavailable. */ }
  }
  let saved, known = [];
  try {
    const state = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(state?.found)) known = state.found.filter(id => presets.has(id));
    if (known.includes(state?.active)) saved = state.active;
  } catch { /* Private browsing can disable persistence. */ }
  const requested = new URL(location.href).searchParams.get('theme');
  const id = presets.has(requested) ? requested : saved;
  select(id || 'dream', Boolean(id));
}
gallery();

const fees = document.querySelector('.fees');
if (fees) {
  // Appendix proposal. Each pair holds the direct payment and other stakers' share.
  const rates = {post: [0, 5000], like: [1600, 400], recaw: [2000, 2000], follow: [24000, 6000]};
  const number = new Intl.NumberFormat('en-US');
  function update() {
    let direct = 0, pool = 0;
    for (const input of fees.querySelectorAll('input:checked')) {
      direct += rates[input.name][0];
      pool += rates[input.name][1];
    }
    fees.querySelector('#direct').textContent = number.format(direct);
    fees.querySelector('#pool').textContent = number.format(pool);
    fees.querySelector('#total').textContent = number.format(pool + direct);
  }
  update();
  fees.addEventListener('change', update);
  window.addEventListener('pageshow', update);
}

const checker = document.querySelector('#checker');
if (checker && window.crypto?.subtle) {
  const input = checker.querySelector('input');
  const result = checker.querySelector('output');
  const expected = document.querySelector('#digest').textContent;
  checker.hidden = false;
  document.querySelector('#fallback').hidden = true;
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) {
      result.textContent = 'Waiting for a file';
    } else if (file.size > 1024 * 1024) {
      result.textContent = 'File too large. Select the saved sample under 1 MiB.';
    } else {
      result.textContent = 'Comparing…';
      try {
        const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        const actual = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
        if (file !== input.files[0]) return;
        result.textContent = actual === expected
          ? 'Match. The SHA-256 agrees with the sample.'
          : 'Different file. Its SHA-256 is ' + actual;
      } catch {
        if (file === input.files[0]) result.textContent = 'Could not read the file. Try the command below.';
      }
    }
  });
}

for (const code of document.querySelectorAll('pre > code')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-live', 'polite');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      button.textContent = 'Selected for copying';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 2500);
  });
  code.parentElement.prepend(button);
}
