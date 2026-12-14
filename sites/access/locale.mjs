// The catalog is data. Translations never become markup, URLs, values or events.
export function selectLanguage(value, languages) {
  return Object.hasOwn(languages, value) ? value : 'en';
}

export function format(template, values = {}) {
  if (typeof template !== 'string') throw Error('Unknown message');
  const used = new Set();
  const result = template.replace(/\{([a-zA-Z]\w*)\}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw Error('Missing value ' + name);
    const value = values[name];
    if (typeof value !== 'string' && !Number.isSafeInteger(value)) throw Error('Non-display value');
    used.add(name);
    return String(value);
  });
  if (Object.keys(values).length !== used.size) throw Error('Unexpected value');
  return result;
}

export function startLanguage(catalogs) {
  const preference = 'caw.language.v1';
  let choice;
  try { choice = localStorage.getItem(preference); } catch {}
  // Do not fingerprint the visitor or initiate sign-in for a preference.
  let language = selectLanguage(choice, catalogs);
  const message = (id, args) => {
    if (!Object.hasOwn(catalogs[language], id)) throw Error('Unregistered message ' + id);
    return format(catalogs[language][id], args);
  };
  const count = n => {
    if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid count');
    return new Intl.NumberFormat(language).format(n);
  };
  const date = stamp => new Intl.DateTimeFormat(language, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
  }).format(new Date(stamp));
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  // Only templates supplied by the application call this helper. Display names,
  // counts and other arguments are escaped separately from the translated text.
  function label(id, args = {}) {
    return '<span data-msg="' + escape(id) + '" data-values="' + escape(JSON.stringify(args)) +
      '">' + escape(message(id, args)) + '</span>';
  }
  const attributes = {hint:'placeholder', access:'aria-label', description:'alt', tip:'title', meta:'content'};
  const selector = '[data-msg],[data-when],[data-number],' + Object.keys(attributes).map(k => '[data-' + k + ']').join(',');
  function render(el) {
    const {msg, when, number, values} = el.dataset;
    const vars = values ? JSON.parse(values) : {};
    if (msg || when || number) {
      // Leaf nodes only. Never replace a field, a child control or original text.
      if (el.firstElementChild || el.matches('input,textarea,select,script,style')) throw Error('Unsafe translation target');
      const text = msg ? message(msg, vars) : when ? date(Number(when)) : count(Number(number));
      if (el.textContent !== text) el.textContent = text;
    }
    for (const [key, attribute] of Object.entries(attributes)) {
      if (el.dataset[key]) el.setAttribute(attribute, message(el.dataset[key], vars));
    }
  }
  function bind(el, key, args = {}) {
    el.dataset.msg = key;
    el.dataset.values = JSON.stringify(args);
    render(el);
    return el;
  }
  function refresh(scope) {
    if (scope.matches?.(selector)) render(scope);
    scope.querySelectorAll(selector).forEach(render);
  }
  function title() {
    const active = document.querySelector('.reader:not([hidden]) .reader-banner h1');
    document.title = active ? active.textContent + ' · CAW' :
      message(document.body.dataset.entrance === 'codes' ? 'nav.guideTitle' : 'nav.title');
  }
  function switchTo(next, remember = false) {
    if (!Object.hasOwn(catalogs, next)) throw Error('Unsupported language');
    language = next;
    document.documentElement.lang = next;
    if (remember) try { localStorage.setItem(preference, next); } catch {}
    document.querySelectorAll('[data-language]').forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset.language === next)));
    refresh(document);
    title();
    document.dispatchEvent(new Event('caw:language'));
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-language]');
    if (button) switchTo(button.dataset.language, true);
  });
  switchTo(language);
  window.addEventListener('hashchange', () => queueMicrotask(title));
  // Late Journal responses, native dialogs and paging add marked labels.
  // Never scan text content for English phrases or transform a post.
  new MutationObserver(changes => {
    for (const change of changes) {
      for (const child of change.addedNodes) {
        if (child.nodeType === 1 && child.isConnected) refresh(child);
      }
    }
  }).observe(document.body, {childList:true, subtree:true});
  // Keep a typed search useful even after the displayed board names change.
  function search(id, code, query) {
    return [code,...Object.values(catalogs).map(c => c[id])].some(text =>
      text.normalize('NFKC').toLowerCase().includes(query.normalize('NFKC')));
  }
  return Object.freeze({switchTo, search, message, label, count, date, bind, refresh, title, escape, get language(){return language;}});
}
