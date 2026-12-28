// The packaged sheet is a local aid for a separate device. It never reads a
// terminal, a file, a person, a browser identity or a URL parameter.
export function openSheet(create) {
  const byId = id => document.getElementById(id);
  const desk = byId('desk');
  const active = () => window.top === window && window.opener === null &&
    location.protocol === 'file:' && !location.search && !location.hash;
  if (!active()) return;
  const page = create();
  const all = key => document.querySelectorAll('button[' + key + ']');
  const paint = () => {
    const row = page.view();
    for (const el of all('data-scope')) el.setAttribute('aria-pressed', String(el.dataset.scope === row.mode));
    for (const el of all('data-mark')) {
      const key = Number(el.closest('[data-phase]').dataset.phase);
      el.setAttribute('aria-pressed', String(row.marks[key] === el.dataset.mark));
      el.disabled = row.marks[key] === 'd' && el.dataset.mark !== 'd';
    }
    byId('phases').hidden = !row.mode;
    byId('review').hidden = !row.draft;
    byId('summary').textContent = row.draft;
    byId('permission').setAttribute('aria-pressed', String(row.permission));
    byId('risk').setAttribute('aria-pressed', String(row.risk));
    byId('limited').hidden = !!row.words;
    byId('ready').hidden = !row.words;
    byId('private').hidden = !!row.draft;
  };
  const reset = () => {
    page.clear();
    if (document.getSelection) document.getSelection()?.removeAllRanges();
    desk.hidden = !active();
    byId('locked').hidden = !desk.hidden;
    paint();
  };
  for (const el of all('data-scope')) el.addEventListener('click', () => {
    if (!page.view().mode) page.choose(el.dataset.scope);
    else if (page.view().mode !== el.dataset.scope) return;
    for (const other of all('data-scope')) other.disabled = other !== el;
    paint();
  });
  for (const el of all('data-mark')) el.addEventListener('click', () => {
    page.mark(Number(el.closest('[data-phase]').dataset.phase), el.dataset.mark);
    paint();
  });
  const clear = () => {
    reset();
    for (const el of all('data-scope')) el.disabled = false;
  };
  byId('clear').addEventListener('click', () => { clear(); byId('title').focus(); });
  byId('read').addEventListener('click', () => {
    page.read(); paint(); byId('result-title').focus();
  });
  for (const key of ['permission', 'risk']) {
    byId(key).addEventListener('click', () => {
      page.confirm(key, !page.view()[key]);
      paint();
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { clear(); byId('title').focus(); }
  });
  for (const event of ['pagehide','pageshow','hashchange','popstate']) window.addEventListener(event, clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { page.revoke(); paint(); }
  });
  clear();
}
