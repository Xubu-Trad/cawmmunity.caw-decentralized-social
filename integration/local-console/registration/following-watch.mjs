import {displayUnits, labelPortal, message, preferredLanguage} from './portal-messages.mjs';
const select = selector => document.querySelector(selector);
const input = select('#name'), items = select('#items'), status = select('#status');
const state = select('#state'), empty = select('#empty'), filter = select('.filter');
const stop = select('#stop'), title = select('#stream-title');
let generation = 0, timer;
let language = preferredLanguage();
const phrases = new WeakMap();
const say = (key, values) => message('watch', language, key, values);
const picker = select('#watch-language');

// Redraw the labels for the current result without restarting the watch,
// losing unresolved references or sending the username again on a switch.
function phrase(el, key, values, tail = '') {
  phrases.set(el, {key, values, tail});
  el.dataset.phrase = key;
  el.textContent = say(key, values) + tail;
  return el;
}
function paint() {
  document.documentElement.lang = language;
  picker.value = language;
  labelPortal(document, 'watch', language);
  input.title = say('validName');
  for (const el of document.querySelectorAll('[data-phrase]')) {
    const item = phrases.get(el);
    if (item) el.textContent = say(item.key, item.values) + item.tail;
  }
}
picker.onchange = () => {
  language = picker.value === 'ja' ? 'ja' : 'en';
  try { localStorage.setItem('local-action-language', language); } catch {}
  paint();
};

function line(parent, tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.append(el);
  return el;
}

function showEmpty(heading, message) {
  phrase(empty.querySelector('h3'), heading);
  phrase(empty.querySelector('p'), message);
  empty.hidden = false;
}

function clearFeed(label, message, fields) {
  items.replaceChildren();
  filter.hidden = empty.hidden = true;
  phrase(state, label);
  status.replaceChildren();
  if (message) phrase(line(status, 'span', ''), message, fields);
}

function reset() {
  clearTimeout(timer);
  generation++;
  clearFeed('ready');
  phrase(title,'latest');
  stop.hidden = true;
  for (const button of filter.children) button.setAttribute('aria-pressed', String(button.dataset.type === 'all'));
  showEmpty('pick', 'pickHelp');
}

function applyFilter(type) {
  for (const button of filter.children) button.setAttribute('aria-pressed', String(button.dataset.type === type));
  for (const card of items.children) card.hidden = type !== 'all' && card.dataset.type !== type;
  if (items.querySelector('article:not([hidden])')) empty.hidden = true;
  else showEmpty(type === 'recaw' ? 'noShares' : 'noPosts', 'showAll');
}

for (const button of filter.children) button.onclick = () => applyFilter(button.dataset.type);

async function read(path) {
  const response = await fetch('/checkpoint/' + path, {cache:'no-store'});
  if (!response.ok) throw Error(await response.text());
  return response.json();
}

// Credits arrive as decimal CAW strings. Keep every unit, including sub-CAW splits.
function totalPaid(post) {
  const amounts = post.credits.map(credit => credit.amount);
  if (post.kind === 'recaw') amounts.push(post.authorCredit);
  const units = 10n ** 18n;
  const total = amounts.reduce((sum, amount) => {
    try { return sum + displayUnits(amount); }
    catch { throw Error(say('badAmount')); }
  }, 0n);
  const fraction = String(total % units).padStart(18, '0').replace(/0+$/, '');
  return (total / units).toLocaleString('en-US') + (fraction ? '.' + fraction : '') + ' CAW';
}

function newCard(cards, post) {
  const card = line(cards, 'article', '', 'card');
  card.dataset.type = post.kind === 'recaw' ? 'recaw' : 'post';
  return card;
}

function renderPost(cards, {post, height}, old) {
  const card = newCard(cards, post);
  const recaw = post.kind === 'recaw';
  const byline = line(card, 'div', '', 'byline');
  line(byline, 'span', post.name.slice(0, 2).toUpperCase(), 'avatar').setAttribute('aria-hidden', 'true');
  const author = line(byline, 'div', '');
  if (recaw) phrase(line(author, 'h2', ''), 'share', {name:post.name, original:post.originalName});
  else line(author, 'h2', post.name);
  phrase(line(author, 'small', ''), 'block', {}, ' ' + height);
  if (old && old.blockHash !== post.blockHash) phrase(line(card, 'div', '', 'changed'), 'moved');
  const body=line(card, 'blockquote', post.body);
  body.dir = 'auto';
  body.lang = '';

  const payout = line(card, 'div', '', 'payout');
  phrase(line(payout, 'span', ''), 'payout');
  line(payout, 'strong', totalPaid(post));
  // A link carries an unsigned draft only. The wallet checks the post again on its own node.
  const original=recaw?post.originalHash:post.hash;
  if(!select('#wallet').hidden && /^0x[0-9a-fA-F]{64}$/.test(original)){
    const links=line(card,'div','','actions');
    for(const [draft,label] of [['like','likeOriginal'],['recaw','shareOriginal']]){
      const link=phrase(line(links,'a',''), recaw?label:draft);
      link.href='/#'+new URLSearchParams({draft,post:original,name:input.value});
    }
    phrase(line(card,'p','','helper'), 'draft');
  }
  const receipt = line(card, 'details', '');
  phrase(line(receipt, 'summary', ''), 'receipt');
  phrase(line(receipt, 'h3', ''), 'transaction');
  line(receipt, 'p', post.hash);
  phrase(line(receipt, 'h3', ''), 'blockHash');
  line(receipt, 'code', post.blockHash);
  if (recaw) {
    phrase(line(receipt, 'h3', ''), 'original');
    line(receipt, 'code', post.originalHash);
    phrase(line(receipt, 'p', '', 'credit'), 'amountCaption', {amount:post.authorCredit, author:post.author});
  }
  phrase(line(receipt, 'h3', ''), 'stake');
  for (const c of post.credits) line(receipt, 'p', c.amount + ' CAW · ' + c.staker, 'credit');
}

function watch(name) {
  reset();
  stop.hidden = false;
  phrase(title, 'watching', {name});
  const active = generation;
  const hash = select('#hash').value.trim(), at = select('#height').value.trim();
  const query = hash || at ? '?' + new URLSearchParams({height:at, hash}) : '';
  let head = null, height = null, signed = null, remembered = new Map();
  async function refresh() {
    try {
      if (head) {
        const current = await read('head' + query);
        if (current.head === head && current.height === height && current.signed === signed) return;
      }
      if (active !== generation) return;
      clearFeed('checking', 'checkingFeed');
      const feed = await read('following/' + encodeURIComponent(name) + query);
      if (active !== generation) return;
      const next = new Map(), cards = document.createDocumentFragment();
      for (const item of feed.items) {
        renderPost(cards, item, remembered.get(item.post.hash));
        next.set(item.post.hash, item.post);
      }
      let missing = 0;
      for (const [hash, old] of remembered) {
        if (next.has(hash) || !feed.targets.includes(old.name)) continue;
        const card = newCard(cards, old);
        card.classList.add('unresolved');
        phrase(line(card, 'h2', ''), 'orphan', {name:old.name,kind:old.kind === 'recaw' ? ' reCAW' : ''});
        phrase(line(card, 'p', ''), 'noPayout');
        line(card, 'code', hash);
        next.set(hash, old);
        missing++;
      }
      items.replaceChildren(cards);
      remembered = next;
      head = feed.head;
      height = feed.height;
      signed = feed.signed;
      phrase(state, signed || query ? 'pinned' : 'monitoring');
      status.replaceChildren();
      phrase(line(status, 'span', ''), 'counts', {verified:feed.items.length, missing, people:feed.targets.length});
      const source = signed ? 'signed' : query ? 'supplied' : 'tip';
      phrase(line(status, 'span', '', 'checkpoint'), source, {}, ' ' + height + ' · ' + head);
      if (next.size) {
        filter.hidden = false;
        applyFilter(filter.querySelector('[aria-pressed="true"]').dataset.type);
      } else if (feed.targets.length) showEmpty('noActivity', 'noActivityHelp');
      else showEmpty('noFollows', 'noFollowsHelp');
    } catch (error) {
      if (active !== generation) return;
      head = null;
      clearFeed('retrying', 'failure', {reason:error.message});
    } finally {
      if (active === generation) timer = setTimeout(refresh, 5000);
    }
  }
  refresh();
}

paint();
reset();
stop.onclick = reset;
select('form').oninput = reset;
select('form').onsubmit = event => { event.preventDefault(); watch(input.value); };

// The standalone receiver serves only checkpoint tools.
if (new URLSearchParams(location.search).get('from') === 'wallet') {
  fetch('/config', {cache:'no-store'}).then(async response => {
    if (response.ok && (await response.json()).registry) {
      select('#wallet').hidden = false;
      select('#back-boards').hidden = false;
      const name=new URLSearchParams(location.hash.slice(1)).get('name');
      if(!input.value && name && /^[a-z0-9]+$/.test(name)) input.value=name;
    }
  }).catch(() => {});
}
