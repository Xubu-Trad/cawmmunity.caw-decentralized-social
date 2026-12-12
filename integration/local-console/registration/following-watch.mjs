const select = selector => document.querySelector(selector);
const input = select('#name'), items = select('#items'), status = select('#status');
const state = select('#state'), empty = select('#empty'), filter = select('.filter');
const stop = select('#stop'), title = select('#stream-title');
let generation = 0, timer;

function line(parent, tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.append(el);
  return el;
}

function showEmpty(heading, message) {
  empty.querySelector('h3').textContent = heading;
  empty.querySelector('p').textContent = message;
  empty.hidden = false;
}

function clearFeed(label, message = '') {
  items.replaceChildren();
  filter.hidden = empty.hidden = true;
  state.textContent = label;
  status.textContent = message;
}

function reset() {
  clearTimeout(timer);
  generation++;
  clearFeed('Ready');
  title.textContent = 'Latest activity';
  stop.hidden = true;
  for (const button of filter.children) button.setAttribute('aria-pressed', String(button.dataset.type === 'all'));
  showEmpty('Choose a username', 'Start watching to see the newest verified activity and inspect each payment receipt.');
}

function applyFilter(type) {
  for (const button of filter.children) button.setAttribute('aria-pressed', String(button.dataset.type === type));
  for (const card of items.children) card.hidden = type !== 'all' && card.dataset.type !== type;
  if (items.querySelector('article:not([hidden])')) empty.hidden = true;
  else showEmpty(type === 'recaw' ? 'No reCAWs' : 'No posts', 'Choose All to see the rest of this feed.');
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
    if (!/^\d+(?:\.\d{1,18})?$/.test(amount)) throw Error('Unexpected credit amount.');
    const [whole, fraction = ''] = amount.split('.');
    return sum + BigInt(whole) * units + BigInt(fraction.padEnd(18, '0'));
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
  line(author, 'h2', recaw ? post.name + ' reCAWed ' + post.originalName : post.name);
  line(author, 'small', 'Block ' + height);
  if (old && old.blockHash !== post.blockHash) line(card, 'div', 'Re-mined in a different block', 'changed');
  line(card, 'blockquote', post.body).dir = 'auto';

  const payout = line(card, 'div', '', 'payout');
  line(payout, 'span', 'Current payouts');
  line(payout, 'strong', totalPaid(post));
  // A link carries an unsigned draft only. The wallet checks the post again on its own node.
  const original=recaw?post.originalHash:post.hash;
  if(!select('#wallet').hidden && /^0x[0-9a-fA-F]{64}$/.test(original)){
    const links=line(card,'div','','actions');
    for(const [draft,label] of [['like','Like'],['recaw','reCAW']]){
      const link=line(links,'a',label+(recaw?' original':''));
      link.href='/#'+new URLSearchParams({draft,post:original,name:input.value});
    }
  }
  const receipt = line(card, 'details', '');
  line(receipt, 'summary', 'Payment receipt');
  line(receipt, 'h3', 'Transaction');
  line(receipt, 'p', post.hash);
  line(receipt, 'h3', 'Block hash');
  line(receipt, 'code', post.blockHash);
  if (recaw) {
    line(receipt, 'h3', 'Original publication');
    line(receipt, 'code', post.originalHash);
    line(receipt, 'p', 'Original author · ' + post.authorCredit + ' CAW · ' + post.author, 'credit');
  }
  line(receipt, 'h3', 'Staker credits');
  for (const c of post.credits) line(receipt, 'p', c.amount + ' CAW · ' + c.staker, 'credit');
}

function watch(name) {
  reset();
  stop.hidden = false;
  title.textContent = 'Following · @' + name;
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
      clearFeed('Checking', 'Checking follows and payout receipts…');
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
        line(card, 'h2', 'Unresolved · ' + old.name + (old.kind === 'recaw' ? ' reCAW' : ''));
        line(card, 'p', 'No current payout verified.');
        line(card, 'code', hash);
        next.set(hash, old);
        missing++;
      }
      items.replaceChildren(cards);
      remembered = next;
      head = feed.head;
      height = feed.height;
      signed = feed.signed;
      state.textContent = signed || query ? 'Pinned' : 'Watching';
      status.textContent = feed.items.length + ' verified · ' + missing + ' unresolved · ' + feed.targets.length + ' followed';
      const source = signed ? 'signed receiver checkpoint ' : query ? 'supplied checkpoint ' : 'local tip ';
      line(status, 'span', source + height + ' · ' + head, 'checkpoint');
      if (next.size) {
        filter.hidden = false;
        applyFilter(filter.querySelector('[aria-pressed="true"]').dataset.type);
      } else if (feed.targets.length) showEmpty('No activity yet', 'This feed has no posts or reCAWs at the selected block.');
      else showEmpty('No follows yet', 'This username follows no one at the selected block.');
    } catch (error) {
      if (active !== generation) return;
      head = null;
      clearFeed('Retrying', error.message + ' Checking again in 5 seconds.');
    } finally {
      if (active === generation) timer = setTimeout(refresh, 5000);
    }
  }
  refresh();
}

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
