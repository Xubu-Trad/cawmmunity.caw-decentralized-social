'use strict';

// A small, public allowlist, checked against the originals by test-journal.mjs.
// Keep the three samples separate. No live accounts, local storage or RPC reads.
function journalData() {
  const posts = [
    {id: 'seed-post', author: 'pioneer', text: 'Build in the open. Keep the receipts. This local room is a sketch of the journey, with synthetic balances only.'},
    {id: 'seed-signal', author: 'signal', text: 'A post can be inspected without pretending that its claim is true. Read the words. Check the record.'},
    {id: 'seed-keeper', author: 'keeper', text: 'If one interface disappears, the records should still be useful. Local replay is a first check; permanent public storage is still unresolved.'},
    {id: 'seed-language', author: 'signal', text: 'A quiet interface should make room for every voice. مرحبًا · こんにちは · welcome.'}
  ];
  const thread = [
    {id: 'opening', author: 'evergreen', text: 'Who else is testing the feed today? I just registered this name and sent my first CAW.'},
    {id: 'reply', author: 'nightowl', text: 'I am. Your post made it to my phone, and the receipt shows the whole payout.'},
    {id: 'nested', author: 'evergreen', text: 'Great. I can see your reply and the original post together here.'}
  ];
  const receiver = [
    {id: 'receiver-post', author: 'hunter01', text: 'post before branch replacement',
      hash: '0xa7145ef7bbc6e88cf0db0824b8e3b635dba8d5834b2865570d5c625c130066d7', payouts: [2000, 3000]},
    {id: 'receiver-limit', author: 'hunter01', text: 'A'.repeat(420),
      hash: '0x8d23485ddce0e5ac863c274bd098595e9bd961565ec129858bf068577995a39d', payouts: [5000]}
  ];
  // Same directory and short codes as the local application. Public links only
  // open a reading view, a local setup guide, a calculator or the theme picker.
  const chapters = {
    'The Hunt': [
      ['jr', 'feed', 'Hunter’s Journal', 'Read the latest posts from every board.', '#journal', 'Open the Journal'],
      ['fl', 'following', 'Following', 'Choose Follow beside a name in the Journal to collect their posts and reCAWs in one place.', '#journal/following', 'See who you follow'],
      ['th', 'threads', 'Threads', 'Look through the conversations that have already drawn a reply. Pick a post to join its thread.', '#journal/threads', 'Browse conversations'],
      ['by', 'conversation', 'By the Lamplight', 'A conversation can branch when someone replies to a reply. Follow @evergreen and @nightowl through a three-post exchange.', '#journal/thread', 'Read the sample conversation'],
      ['wd', 'compose', 'Writing Desk', 'A post can be up to 420 characters. The counter above includes spaces and line breaks.', '#journal/receiver-limit', 'Read a 420-character sample'],
      ['id', 'profile', 'Hunter’s Record', 'Choose a public name, add a portrait and write a few lines about yourself.', '#journal/profile', 'Open my profile']
    ],
    'The Workshop': [
      ['wk', 'workshop', 'The Workshop', 'The local portal lets you register a name, manage its balance and review transactions on a disposable chain.', 'architecture', 'Read the review version guide'],
      ['pm', 'review', 'Payment', 'Review the proposed test fees for posts, likes, reCAWs and follows. The calculator shows how the split changes with each action.', '#explore', 'Try the fee calculator'],
      ['cr', 'crossing', 'The Crossing', 'A name can change hands. Before a transfer the sender reviews the recipient, the credit tied to the name and the messages included in the handoff.', '#boards/handoff-review', 'Read the transfer checklist'],
      ['ar', 'archive', 'The Archives', 'Explore two saved posts from a local receiver. Open either record to see its transaction hash and the payout split it displayed.', '#journal/receiver', 'Open the saved posts'],
      ['wt', 'watch', 'The Watchtower', 'When two versions of a chain disagree, the same signed post can have different payouts. Compare what the two receipts say.', '#receipts', 'Compare the receipts']
    ],
    'Whispers': [
      ['dm', 'messages', 'Whispers', 'This board is public. Discuss how Whispers works here. Encrypted messages are available in the local app.', '#boards/before-transfer', 'See how handoff starts'],
      ['bt', 'before-transfer', 'Before transfer', 'The sender checks for locked messages before sealing a snapshot. A relay can withhold messages, so the sender needs to review what the snapshot includes.', '#boards/handoff-review', 'Open transfer review'],
      ['fo', 'former-owner', 'Former owner', 'The local client locks the transferred inbox for the former owner. A transfer cannot erase copies someone saved earlier.', '#boards/pending-recovery', 'See the new owner’s view'],
      ['no', 'pending-recovery', 'New owner', 'The recipient unlocks the delivery on the receiving device. Moving to a fresh device also requires recovery material.', '#boards/inherited', 'See recovery requirements'],
      ['sh', 'shared-history', 'Share history', 'In a new chat, a participant with access to older messages can share their keys with the other participant’s new device.', '#boards/inherited', 'Compare with snapshot recovery'],
      ['rc', 'inherited', 'Recovered', 'The current owner uses the wallet and recovery code to open a saved snapshot. Holding the username NFT alone supplies no decryption key.', '#boards/saved', 'See what happens next'],
      ['at', 'saved', 'After transfer', 'The new owner checks that the inbox opens and prepares fresh recovery material. A later transfer starts a new handoff.', '#boards/third-owner', 'Follow the next handoff']
    ],
    'Succession': [
      ['tr', 'handoff-review', 'Transfer review', 'Check the recipient address through a second channel. Confirm the username, ownership epoch, balance, message count and destination device before signing.', '#boards/handoff-history', 'See the receiving side'],
      ['dr', 'handoff-receipt', 'Delivery retry', 'If delivery stops after the transfer, the sender can retry the encrypted delivery from the original device without transferring the NFT twice.', '#boards/attested', 'Check the delivery'],
      ['in', 'handoff-history', 'Inherited inbox', 'The receiving device checks the handoff signatures and original message packets before displaying the delivered history.', '#boards/confirmed', 'See the recipient check'],
      ['sr', 'confirmed', 'Signed by recipient', 'After opening the inherited snapshot, the recipient can sign a receipt to confirm the delivery.', '#boards/attested', 'See the sender check'],
      ['cs', 'attested', 'Checked by sender', 'The sender can return to the original device and check the last delivery against the recipient’s signed receipt.', '#boards/confirmed', 'See the recipient’s role'],
      ['ef', 'archive-recovery', 'Encrypted file', 'A browser-bound backup belongs to its original browser. The portable recovery path uses a separate recovery code on a new device.', '#boards/inherited', 'See recovery requirements'],
      ['iii', 'third-owner', 'Third owner', 'Each new owner needs a fresh handoff. After receiving the name, the next owner should check the inbox and make a new backup.', '#boards/before-transfer', 'Review the next transfer']
    ],
    'Visions': [
      ['ck', 'flock', 'The flock', 'In the local Journal, tapping the banner replays the flight of three digital crows. The public Journal uses the artwork of your selected theme.', '#journal', 'Visit the Journal'],
      ['sk', 'flight', 'In flight', 'The local Journal’s three crows trace the CAW emblem. The newer local app lets you replay their flight across the banner.', '#journal', 'Visit the Journal'],
      ['co', 'palette', 'Colors', 'Choose a preset to change the artwork and accent color across the Journal and Boards.', 'theme', 'Choose a theme'],
      ['ct', 'custom', 'Custom theme', 'Open Create your own theme to pair an illustration with your choice of paper and accent. Give it a name to save it in this browser.', 'theme', 'Design a theme']
    ]
  };
  return {posts, thread, receiver, chapters};
}

function mountJournal({posts, thread, receiver, chapters}) {
  const main = document.querySelector('#main');
  const hero = document.querySelector('[data-scene-art]');
  const companion = document.querySelector('.passage img');
  const guide = document.querySelector('header .switch');
  const homeTitle = document.title;
  const app = 'integration/local-console/registration/';
  const source = 'https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8227fafe294509e6207565b59884ed52b2b85e87/';
  const groups = [
    ['journal/samples', 'Sample feed', posts, 'Sample posts from the browser simulation. All three names are fictional.', 'public/fixtures.json'],
    ['journal/thread', 'Conversation', thread, 'A scripted conversation from the desktop and mobile app test.'],
    ['journal/receiver', 'Saved posts', receiver, 'Two posts captured by a second reader on a local test chain. Payouts reflect that saved history.', app + 'samples/signed-receiver-feed/result.json']
  ];
  const views = new Map();
  for (const id of ['journal', 'boards']) {
    const panel = document.createElement('section');
    panel.id = id;
    panel.className = 'reader';
    panel.hidden = true;
    main.append(panel);
    views.set(id, panel);
  }

  function syncTheme() {
    const art = main.querySelector('.reader-banner img');
    if (art) window.paintScene(art, art.dataset.topic);
    for (const link of main.querySelectorAll('[data-guide]')) {
      const url = new URL(guide.href);
      url.hash = link.dataset.guide;
      link.href = url.href;
    }
  }
  const observer = new MutationObserver(syncTheme);
  for (const img of [hero, companion]) observer.observe(img, {attributes: true, attributeFilter: ['src']});
  observer.observe(guide, {attributes: true, attributeFilter: ['href']});

  // Only known, fixed entries are rendered. Neither the URL nor the filter
  // becomes markup. Source text is inserted as text even in a test fixture.
  function entry(post, detail = false) {
    const index = thread.indexOf(post);
    const reply = index > 0 ? `<span>↳ @${thread[index - 1].author}</span>` : '';
    const label = post.payouts ? 'Test chain' : index >= 0 ? 'Test script' : 'Simulation';
    const full = detail || post.text.length < 420;
    const record = detail && post.payouts ? `<dl class="reader-record">
      <dt>Transaction hash</dt><dd>${post.hash}</dd>
      ${post.payouts.map((amount, i) => `<dt>Staker ${i ? 'B' : 'A'}</dt><dd>${amount.toLocaleString('en-US')} test CAW</dd>`).join('')}
      </dl>${post === receiver[0] ? '<a href="#receipts">Compare both histories →</a>' : ''}` : '';
    const route = index >= 0 ? 'thread' : post.id;
    return `<article class="reader-entry" data-entry="${post.id}">
      <div class="reader-byline">
        <a href="#journal/author/${post.author}">@${post.author}</a>${reply}<small>${label}</small>
      </div>
      <p dir="auto" data-body="${post.id}"></p>
      ${record}
      ${!detail ? `<a class="reader-open" href="#journal/${route}">${full ? (post.payouts ? 'View receipt' : index >= 0 ? 'Read conversation' : 'View post') : 'Read all 420 characters'} →</a>` : ''}
    </article>`;
  }

  function journal(path) {
    const author = path.startsWith('journal/author/') && path.slice('journal/author/'.length);
    const group = groups.find(([key, , sample]) => key === path ||
      sample.some(p => p.author === author || path === 'journal/' + p.id)) || groups[0];
    const [key, , items, note, file] = group;
    const post = items.find(p => path === 'journal/' + p.id);
    const profile = items.filter(p => p.author === author);
    const visible = post ? [post] : profile.length ? profile : items;
    const conversation = items === thread && !profile.length;
    const title = profile.length ? '@' + profile[0].author : post ? 'Post by @' + post.author : 'Hunter’s Journal';
    const tabs = groups.map(([route, label]) =>
      `<a href="#${route}" ${route === key ? 'aria-current="page"' : ''}>${label}</a>`).join('');
    return [title, `<nav class="reader-tabs" aria-label="Journal samples">${tabs}</nav>
      <div class="reader-grid">
        <div class="reader-feed${conversation ? ' reader-thread' : ''}">
          <p class="reader-note">${note}</p>
          ${visible.map(p => entry(p, Boolean(post) || conversation)).join('')}
        </div>
        <aside class="reader-aside">
          <h2>${conversation ? 'Public replies' : 'About this sample'}</h2>
          <p>${conversation ? 'Every reply is a public post that refers to an earlier one. This example has two replies.' :
            items === receiver ? 'Open a receipt for the recorded payout in test CAW. The longer post tests the 420-character limit.' :
            'These examples are fictional. Return to the public Journal to post or follow someone.'}</p>
          ${file ? `<a href="${source + file}">View source on GitHub ↗</a>` : '<a href="#boards/threads">How replies work →</a>'}
          <a href="#boards">Browse all boards →</a>
        </aside>
      </div>`];
  }

  const directoryLink = ([code, id, title]) =>
    `<a data-topic="${id}" href="${id === 'feed' ? '#journal' : '#boards/' + id}"><span>/${code}/</span> ${title}</a>`;

  function boards(path) {
    for (const [chapter, rows] of Object.entries(chapters)) {
      const topic = rows.find(row => path === 'boards/' + row[1]);
      if (!topic) continue;
      const [code, , title, summary, target, label] = topic;
      const action = target === 'theme' ? `<button type="button" data-reader-theme>${label}</button>` :
        target.startsWith('#') ? `<a href="${target}">${label} →</a>` :
        `<a data-guide="${target}">${label} →</a>`;
      return [title, `<div class="reader-grid">
        <div class="reader-topic">
          <div class="eyebrow">${chapter} &nbsp; /${code}/</div>
          <p>${summary}</p>${action}
          <a href="#boards">← All boards</a>
        </div>
        <aside class="reader-aside"><h2>More in ${chapter}</h2>
          ${rows.filter(row => row !== topic).map(directoryLink).join('')}
        </aside></div>`];
    }
    const chaptersHtml = Object.entries(chapters).map(([name, rows]) =>
      `<section class="reader-chapter"><h2>${name}</h2>${rows.map(directoryLink).join('')}</section>`);
    return ['Hunter’s Boards', `<p class="reader-note"><a href="#journal/general">General discussion</a> · New here? Ask a question, offer an idea or tell us what was confusing.</p><div class="reader-search">
        <label for="board-search">Find a topic</label>
        <input type="search" id="board-search" placeholder="Name or short code" autocomplete="off">
        <span role="status"></span>
      </div>
      <nav class="reader-index" aria-label="Topic directory">${chaptersHtml.join('')}</nav>`];
  }

  function filterBoards(input) {
    const query = input.value.trim().toLowerCase().replaceAll("'", '’');
    const panel = views.get('boards');
    let count = 0;
    for (const chapter of panel.querySelectorAll('.reader-chapter')) {
      let visible = 0;
      for (const link of chapter.querySelectorAll('a')) {
        link.hidden = !link.textContent.toLowerCase().includes(query);
        if (!link.hidden) visible++;
      }
      chapter.hidden = !visible;
      count += visible;
    }
    panel.querySelector('[role=status]').textContent = count ? count + (count === 1 ? ' topic' : ' topics') : 'No topics found';
  }

  function localOption(id, path) {
    const feed = id === 'journal';
    const topic = Object.values(chapters).flat().find(row => 'boards/' + row[1] === path);
    const route = feed ? '#feed' : topic ? '#/board/' + topic[1] : '#/boards';
    return `<div class="reader-local">
      <div><strong>For developers running the app on this device</strong>
        <small>First <a data-guide="architecture">set up the local EVM</a>. This link opens your own computer at 127.0.0.1. NFT names, test balances and encrypted messages stay separate from this website.</small></div>
      <label>Port <input type="number" min="1024" max="65535" value="34736" id="evm-port"></label>
      <a data-evm="${route}" href="http://127.0.0.1:34736/${route}" target="_blank" rel="noopener noreferrer">Open EVM ${feed ? 'Journal' : 'Boards'}</a>
    </div>`;
  }

  function render() {
    const path = location.hash.slice(1);
    const id = path.split('/')[0];
    const panel = views.get(id);
    if (!panel && !main.classList.contains('reading')) return;
    for (const view of views.values()) {
      view.replaceChildren();
      view.hidden = true;
    }
    main.classList.toggle('reading', Boolean(panel));
    if (!panel) {
      document.title = homeTitle;
      (document.getElementById(path) || document.body).scrollIntoView();
      return;
    }
    const part = path.split('/')[1] || '';
    const board = Object.values(chapters).flat().find(row => row[1] === part);
    const live = id === 'journal' && ['', 'post', 'profile', 'u', 'following', 'threads', 'general'].includes(part);
    const scene = id === 'boards' ? board?.[1] || 'boards' :
      ({u:'profile',profile:'profile',post:'thread',author:'profile',thread:'thread',threads:'threads',following:'following',receiver:'archive'})[part] || 'feed';
    const [title, content] = live ? [part === 'general' ? 'General discussion' : part === 'profile' ? 'Your profile' : part === 'post' ? 'Conversation' : 'Hunter’s Journal', ''] :
      id === 'journal' ? journal(path) : boards(path);
    panel.hidden = false;
    panel.innerHTML = `<div class="reader-banner">
        <img alt="" data-topic="${scene}">
        <div class="kicker">${id==='journal' && !live ? 'Archive · Test samples' : 'Community · Public alpha'}</div>
        <h1 tabindex="-1">${title}</h1>
      </div>
      ${live || (id === 'boards' && board) ? '<div class="commons" aria-live="polite"></div>' : ''}
      ${content}
      <p class="reader-note"><a href="#welcome">Reading view &amp; first steps</a> · <a href="#privacy">Privacy &amp; leaving</a></p>
      ${part==='general' ? '' : localOption(id, path)}
      <nav class="reader-end" aria-label="Explore CAW">
        <a class="reader-home" href="#top">← Home</a>
        <a href="#${id === 'journal' ? 'boards' : 'journal'}">${id === 'journal' ? 'Hunter’s Boards' : 'Hunter’s Journal'}</a>
        <a data-guide="architecture">Run the local app ↗</a>
      </nav>`;
    for (const body of panel.querySelectorAll('[data-body]')) {
      const post = [...posts, ...thread, ...receiver].find(p => p.id === body.dataset.body);
      body.textContent = post.text.length === 420 && path !== 'journal/' + post.id
        ? 'A'.repeat(36) + '…' : post.text;
    }
    const input = panel.querySelector('#board-search');
    if (input) {
      input.addEventListener('input', () => filterBoards(input));
      filterBoards(input);
    }
    panel.querySelector('[data-reader-theme]')?.addEventListener('click', () => document.querySelector('#theme-toggle').click());
    const port = panel.querySelector('#evm-port');
    if (port) {
      const link = panel.querySelector('[data-evm]');
      const update = () => {
        if (!port.value || !port.validity.valid) return link.removeAttribute('href');
        link.href = 'http://127.0.0.1:' + port.valueAsNumber + '/' + link.dataset.evm;
        try { sessionStorage.setItem('caw.port', port.value); } catch {}
      };
      try { port.value = sessionStorage.getItem('caw.port') || '34736'; } catch {}
      port.addEventListener('input', update);
      update();
    }
    syncTheme();
    if (id === 'boards') window.paintDirectory(panel);
    const commons = panel.querySelector('.commons');
    if (commons) window.openJournal(commons, path, id==='boards' ? board[1] : '', Object.values(chapters).flat());
    document.title = title + ' · CAW';
    panel.querySelector('h1').focus({preventScroll: true});
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', render);
  render();
}

if (typeof document !== 'undefined') mountJournal(journalData());
