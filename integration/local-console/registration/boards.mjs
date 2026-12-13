import {activeTheme, collections, illustrate} from './illustrations.mjs';

// The short codes stay the same in either view. Only the final number selects
// an inset from a painted sheet. It has no relationship to a user's records.
const chapters = [
  ['The Hunt', 'threads', [
    ['jr', 'feed', 'Hunter’s Journal', 'feed'],
    ['fl', 'following', 'Following', 'following'],
    ['th', 'threads', 'Threads', 'threads'],
    ['by', 'conversation', 'By the Lamplight', 'thread'],
    ['wd', 'compose', 'Writing Desk', 'compose'],
    ['id', 'profile', 'Hunter’s Record', 'profile']
  ]],
  ['The Workshop', 'wallet', [
    ['wk', 'workshop', 'The Workshop', 'wallet'],
    ['pm', 'review', 'Payment', 'compose', 0],
    ['cr', 'crossing', 'The Crossing', 'transfer'],
    ['ar', 'archive', 'The Archives', 'checkpoint'],
    ['wt', 'watch', 'The Watchtower', 'watch']
  ]],
  ['Whispers', 'messages', [
    ['dm', 'messages', 'Whispers', 'messages'],
    ['bt', 'before-transfer', 'Before transfer', 'transfer', 6],
    ['fo', 'former-owner', 'Former owner', 'profile', 7],
    ['no', 'pending-recovery', 'New owner', 'wallet', 8],
    ['sh', 'shared-history', 'Share history', 'thread', 9],
    ['rc', 'inherited', 'Recovered', 'messages', 10],
    ['at', 'saved', 'After transfer', 'transfer', 11]
  ]],
  ['Succession', 'transfer', [
    ['tr', 'handoff-review', 'Transfer review', 'wallet', 1],
    ['dr', 'handoff-receipt', 'Delivery retry', 'following', 2],
    ['in', 'handoff-history', 'Inherited inbox', 'messages', 3],
    ['sr', 'confirmed', 'Signed by recipient', 'profile', 4],
    ['cs', 'attested', 'Checked by sender', 'watch', 5],
    ['ef', 'archive-recovery', 'Encrypted file', 'checkpoint', 12],
    ['iii', 'third-owner', 'Third owner', 'forum', 13]
  ]],
  ['Visions', 'forum', [
    ['ck', 'flock', 'The flock', 'feed', 16],
    ['sk', 'flight', 'In flight', 'feed', 17],
    ['co', 'palette', 'Colors', 'forum', 14],
    ['ct', 'custom', 'Custom theme', 'profile', 15]
  ]]
];

export const topics = chapters.flatMap(([chapter, , rows]) =>
  rows.map(([code, id, title, scene, inset]) => ({id, title, chapter, code, scene, inset}))
);

// Always append the inset after illustrate() so it overlays the painted
// left side, leaving the chosen collection's face intact on the right.
function addInset(host, n) {
  if (n === undefined) return;
  const previous = host.querySelector(':scope > .relic');
  // Each host belongs to one topic for its lifetime. Changing collection
  // should not force a second decode of an unchanged high-resolution sheet.
  if (previous) {
    host.append(previous);
    return;
  }
  const relic = document.createElement('span');
  relic.className = 'relic';
  relic.setAttribute('aria-hidden', 'true');
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  img.src = '/relic' + Math.floor(n / 6) + '.png';
  img.style.transform = 'translate(-50%,-' + (100 * (n % 6 + .5) / 6) + '%)';
  relic.append(img);
  host.append(relic);
}

// The destination owns the interactive parts of its banner. This decorative
// layer can be replaced without interrupting a chat, review or wallet form.
export function paintTopic(host, id) {
  const topic = topics.find(t => t.id === id);
  function refresh() {
    background(host, topic.scene, topic.inset);
  }
  if (topic) {
    host.classList.add('board-paint');
    host.setAttribute('aria-hidden', 'true');
    refresh();
    window.addEventListener('caw-theme', refresh);
  }
  return () => {
    window.removeEventListener('caw-theme', refresh);
    host.remove();
  };
}

function background(host, scene, inset) {
  const plate = illustrate(host, scene);
  if (activeTheme() === 'vale') host.querySelector(':scope > .relic')?.remove();
  else addInset(host, inset);
  const file = scene === 'feed' ? 'dream' : 'scene-' + (scene === 'forum' ? 'watch' : scene);
  // Do not fetch an entire second set of paintings behind opaque artwork.
  host.style.backgroundImage = plate || inset !== undefined ? 'none' : 'url("/' + file + '.png")';
}

const flourish = `<svg viewBox="0 0 150 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".85">
  <path d="M0 12h143M145 7l4 5-4 5-4-5zM40 11l58-2q18-1 25-8l-3 5q-3 4-15 4m-65 3 58 2q18 1 25 8l-3-5q-3-4-15-4M115 12l13-6-2 3 7 3-7 3 2 3z"/>
  <path fill="currentColor" d="M12 12l4-2 17 2-17 2zm117 0 7-2 4 2-4 2z"/>
</svg>`;
const expand = `<svg class="enlarge" aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4">
  <path d="M2 7V2h5M9 2h5v5M14 9v5H9M7 14H2V9"/>
</svg>`;

// Keep the choice while a reader visits topics in this tab. Nothing about
// which topic, wallet or conversation they opened needs to be stored.
let catalog = false;

export function mountBoards(container, onTopic) {
  const folio = document.createElement('section');
  folio.className = 'folio';
  folio.setAttribute('aria-labelledby', 'boards-title');
  folio.innerHTML = `
    <div class="heading">${flourish}<h1 id="boards-title">Hunter’s Boards</h1>${flourish}</div>
    <div class="ribbon">
      <span>${chapters.length} chapters · ${topics.length} topics</span>
      <div class="links" role="group" aria-label="Board layout">
        [ <button type="button" id="index-switch">Index</button> /
        <button type="button" id="catalog-switch">Catalog</button> ]
      </div>
    </div>
    <nav aria-label="Board index"></nav>
    <dialog id="painting" aria-labelledby="painting-title">
      <div class="picture" role="img"></div>
      <div class="ribbon">
        <h2 id="painting-title"></h2>
        <div class="links">
          <button type="button" id="play-vision" hidden>Replay</button>
          <button type="button" id="painting-close" autofocus>Close ×</button>
        </div>
      </div>
    </dialog>`;
  container.append(folio);
  const one = selector => folio.querySelector(selector);
  const directory = one('nav');
  const painting = one('#painting');
  const picture = one('.picture');
  const replay = one('#play-vision');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const {signal} = events;
  const headings = new Map();
  const thumbnails = new Map();

  for (const [label, scene] of chapters) {
    const section = document.createElement('section');
    section.setAttribute('aria-label', label);
    section.innerHTML = `<button type="button" class="chapter" aria-haspopup="dialog"
      data-scene-name="${scene}" title="View ${label} illustration">
      <span class="legend">${label}</span>${expand}
    </button>`;
    const button = section.firstElementChild;
    button.onclick = () => viewPainting(scene, label);
    headings.set(scene, button);
    for (const topic of topics.filter(t => t.chapter === label)) {
      const link = document.createElement('a');
      link.href = '#/board/' + topic.id;
      link.dataset.topic = topic.id;
      link.innerHTML = `<span aria-hidden="true" class="thumbnail"></span>
        <code>/${topic.code}/</code><span>${topic.title}</span>`;
      link.onclick = e => {
        if (!onTopic || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onTopic(topic.id);
      };
      thumbnails.set(topic, link.firstElementChild);
      section.append(link);
    }
    directory.append(section);
  }

  const visions = headings.get('forum');
  let played = false;
  let visible = false;
  function clearVision(host) {
    host.querySelector(':scope > .blackout')?.remove();
    delete host.dataset.vision;
  }
  function stopVisions() {
    clearVision(visions);
    clearVision(picture);
  }
  function playEyes(host) {
    if (activeTheme() !== 'xubu' || host.dataset.sceneName !== 'forum') return;
    const img = host.querySelector(':scope > .scene-plate > img');
    if (!img?.naturalWidth) return;
    clearVision(host);
    const veil = document.createElement('span');
    const eyes = img.cloneNode(false);
    veil.className = 'blackout';
    veil.setAttribute('aria-hidden', 'true');
    eyes.className = 'eyes';
    eyes.decoding = 'sync';
    veil.append(eyes);
    veil.addEventListener('animationend', e => {
      if (e.target === veil && veil.parentNode === host) clearVision(host);
    });
    host.dataset.vision = 'playing';
    host.append(veil);
  }
  function canPlay() {
    return !signal.aborted && visible && !catalog && !played && activeTheme() === 'xubu' &&
      !reduced.matches && !document.hidden && !document.querySelector('dialog[open]');
  }
  async function revealIfReady() {
    if (!canPlay()) return;
    const img = visions.querySelector('.scene-plate img');
    if (!img) return;
    try { await img.decode(); } catch { return; }
    if (!canPlay() || !img.isConnected) return;
    played = true;
    playEyes(visions);
  }
  async function viewPainting(scene, label) {
    stopVisions();
    picture.dataset.sceneName = scene;
    one('#painting-title').textContent = label;
    picture.setAttribute('aria-label', collections[activeTheme()][0] + ' · ' + label);
    background(picture, scene);
    replay.hidden = scene !== 'forum' || activeTheme() !== 'xubu';
    replay.disabled = true;
    painting.showModal();
    if (replay.hidden) return;
    played = true;
    const img = picture.querySelector('.scene-plate img');
    try { await img.decode(); } catch { return; }
    if (painting.open && img.isConnected && !replay.hidden) {
      replay.disabled = false;
      if (!reduced.matches) playEyes(picture);
    }
  }
  one('#painting-close').onclick = () => painting.close();
  painting.onclick = event => {
    if (event.target !== painting) return;
    const {left, right, top, bottom} = painting.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
      painting.close();
  };
  painting.onclose = () => {
    clearVision(picture);
    revealIfReady();
  };
  replay.onclick = () => playEyes(picture);

  function refresh() {
    for (const [scene, button] of headings) background(button, scene);
    if (catalog) for (const [topic, thumb] of thumbnails)
      background(thumb, topic.scene, topic.inset);
  }
  function changeLayout(showCatalog) {
    catalog = showCatalog;
    if (catalog) clearVision(visions);
    directory.classList.toggle('catalog', catalog);
    one('#index-switch').setAttribute('aria-pressed', String(!catalog));
    one('#catalog-switch').setAttribute('aria-pressed', String(catalog));
    refresh();
  }
  one('#index-switch').onclick = () => changeLayout(false);
  one('#catalog-switch').onclick = () => changeLayout(true);
  changeLayout(catalog);

  const onScreen = new IntersectionObserver(entries => {
    visible = entries.at(-1).intersectionRatio > .55;
    if (visible) revealIfReady();
  }, {threshold: [0, .56]});
  onScreen.observe(visions);
  reduced.addEventListener('change', stopVisions, {signal});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopVisions();
    else revealIfReady();
  }, {signal});
  document.getElementById('palette')?.addEventListener('close', revealIfReady, {signal});
  window.addEventListener('pagehide', stopVisions, {signal});
  window.addEventListener('caw-theme', () => {
    stopVisions();
    played = false;
    if (painting.open) painting.close();
    refresh();
    revealIfReady();
  }, {signal});
  return () => {
    events.abort();
    onScreen.disconnect();
    if (painting.open) painting.close();
    stopVisions();
    folio.remove();
  };
}
