'use strict';

// Local artwork directory. Never accept an image URL from a hash or query.
(() => {
  const base = new URL('.', document.currentScript.src);
  const sets = ['vale', 'dream', 'xubu', 'eileen', 'cipher', 'gilgamesh', 'enkidu', 'shiba', 'hunter', 'punk'];
  const rows = ['feed', 'following', 'threads', 'thread', 'compose', 'profile',
    'messages', 'wallet', 'transfer', 'checkpoint', 'watch', 'forum'];
  // Reuse the local application's chapter paintings and numbered topic details.
  const topics = new Map([
    ['journal', ['feed']], ['boards', ['forum']], ['conversation', ['thread']],
    ['workshop', ['wallet']], ['review', ['compose', 0]], ['crossing', ['transfer']],
    ['archive', ['checkpoint']], ['before-transfer', ['transfer', 6]],
    ['former-owner', ['profile', 7]], ['pending-recovery', ['wallet', 8]],
    ['shared-history', ['thread', 9]], ['inherited', ['messages', 10]],
    ['saved', ['transfer', 11]], ['handoff-review', ['wallet', 1]],
    ['handoff-receipt', ['following', 2]], ['handoff-history', ['messages', 3]],
    ['confirmed', ['profile', 4]], ['attested', ['watch', 5]],
    ['archive-recovery', ['checkpoint', 12]], ['third-owner', ['forum', 13]],
    ['flock', ['feed', 16]], ['flight', ['feed', 17]], ['palette', ['forum', 14]],
    ['custom', ['profile', 15]]
  ]);
  // Measured edges from the portal's plates.mjs. One native sheet per request.
  const cuts = {
    xubu: [[0, 227, 428, 629, 857, 1090, 1374], [0, 228, 456, 686, 915, 1143, 1374]],
    eileen: [[0, 227, 456, 685, 914, 1143, 1374], [0, 228, 456, 685, 914, 1143, 1374]]
  };
  const focus = {
    vale: [.32, .45, .40, .51, .44, .48, .46, .49, .46, .47, .40, .42],
    dream: [.28, .4, .4, .58, .4, .32, .35, .57, .24, .4, .32, .32],
    xubu: [.24, .27, .18, .39, .29, .32, .51, .30, .34, .32, .20, .52],
    eileen: [.38, .29, .25, .39, .36, .34, .42, .32, .34, .28, .29, .31]
  };

  // Compute cover on the *single row*, never the whole atlas. Percentage offsets
  // and container units also work while a mobile filter temporarily hides a card.
  function crop(node, file, ratio, cells, upper, lower, x, y, zoom = 1) {
    const url = new URL(file + '.webp', base).href;
    if (node.tagName === 'IMG') {
      if (node.src !== url) node.src = url;
    } else {
      node.style.backgroundImage = 'url("' + url + '")';
    }
    const origin = (upper + y * (lower - upper)) / cells;
    const width = ratio * cells / (lower - upper);
    node.style.width = 'max(' + (101 * zoom) + 'cqw, ' + (width * 100 * zoom).toFixed(4) + 'cqh)';
    node.style.aspectRatio = String(ratio);
    node.style.top = (y * 100) + '%';
    node.style.left = (x * 100) + '%';
    node.style.transform = 'translate(' + (-100 * x) + '%, ' + (-origin * 100).toFixed(6) + '%)';
  }

  function scene(node, theme, i, face = false) {
    const y = focus[theme]?.[i] ?? (i === 2 ? .32 : .45);
    if (face && (theme === 'gilgamesh' || theme === 'shiba')) {
      // The close portraits are on the top panel, the market scenes on the
      // bottom. Only the Boards and Visions headings use the closer framing.
      const king = theme === 'gilgamesh';
      crop(node, 'scene-' + theme + '1', 1145/1374, 1374, 5, 222,
        king ? .908 : .808, king ? .30 : .34, king ? 1.18 : 1.29);
    } else if (theme === 'vale') {
      const file = i === 0 ? 'tech-vale' : i === 11 ? 'codes-vale' : 'scene-vale' + i;
      crop(node, file, 1254 / 402, 1, 0, 1, .66, y);
    } else if (theme === 'hunter' || theme === 'punk') {
      const site = i === 0 || i === 1 || i === 3 || i === 5 || i === 8 || i === 10 ? 'tech' : 'codes';
      crop(node, site + '-' + theme, 3, 1, 0, 1, .79, .34);
    } else if (theme === 'dream') {
      if (i === 0 || i === 11) {
        crop(node, i === 0 ? 'tech-dream' : 'codes-dream', 3, 1, 0, 1, .75, y);
      } else {
        crop(node, 'scene-dream' + (i === 1 ? '' : i - 1), 3, 1, 0, 1, .72, y);
      }
    } else {
      const page = Math.floor(i / 6);
      const slot = i % 6;
      const edges = cuts[theme]?.[page] ?? [0, 228, 457, 686, 915, 1144, 1374];
      const top = edges[slot] + 5;
      const bottom = edges[slot + 1] - 5;
      crop(node, 'scene-' + theme + (page || ''), 1145 / 1374, 1374, top, bottom, .76, y);
    }
  }

  function span(className) {
    const node = document.createElement('span');
    node.className = className;
    return node;
  }

  function paintScene(img, id) {
    if (!img?.parentElement) return;
    const picked = document.documentElement.dataset.theme;
    const theme = sets.includes(picked) ? picked : 'vale';
    const [name, inset] = topics.get(id) ?? [rows.includes(id) ? id : 'feed'];
    const i = rows.indexOf(name);
    let frame = img.parentElement;
    if (!frame.classList.contains('reader-art')) {
      frame = span('reader-art');
      frame.setAttribute('aria-hidden', 'true');
      img.replaceWith(frame);
      frame.append(img);
      img.alt = '';
      img.decoding = 'async';
      img.className = 'reader-cell';
    }
    if (img.dataset.sceneTopic === id && img.dataset.scenePreset === theme) return;
    img.dataset.sceneTopic = id;
    img.dataset.scenePreset = theme;
    img.dataset.scene = name;
    frame.querySelector('.reader-detail')?.remove();
    frame.querySelector('.reader-blackout')?.remove();
    const face = (id === 'forum' || id === 'boards') && ['xubu','gilgamesh','shiba'].includes(theme);
    if (face) frame.dataset.face = theme;
    else delete frame.dataset.face;
    scene(img, theme, i, face);
    const portrait = theme === 'hunter' || theme === 'punk';
    if (theme !== 'vale' && (inset !== undefined || (portrait && i > 0 && i < 11))) {
      const detail = span('reader-detail');
      const strip = span('reader-cell');
      if (inset === undefined) {
        // Pair new portraits with the topic's landscape from the Dream series.
        scene(strip, 'dream', i);
      } else {
        const slot = inset % 6;
        crop(strip, 'scene-relic' + (Math.floor(inset/6) || ''), 1145/1374, 6, slot + .024, slot + .976, .5, .5);
      }
      detail.append(strip);
      frame.append(detail);
    }
    if (face) {
      // Keep both layers registered through viewport changes and touch zoom.
      const blackout = span('reader-blackout');
      const eyes = span('reader-cell');
      scene(eyes, theme, i, face);
      blackout.append(eyes);
      frame.append(blackout);
    }
    if (frame.parentElement.matches('.reader-banner')) {
      document.dispatchEvent(new CustomEvent('caw:banner', {detail:frame}));
    }
  }

  const chapters = new Map([
    ['feed', 'threads'], ['workshop', 'wallet'], ['messages', 'messages'],
    ['handoff-review', 'transfer'], ['flock', 'forum']
  ]);
  function enlarge(id, label) {
    const dialog = document.createElement('dialog');
    dialog.className = 'reader-plate';
    dialog.setAttribute('aria-label', label + ' artwork');
    const picture = new Image();
    const caption = document.createElement('div');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close ×';
    close.autofocus = true;
    close.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    caption.append(label, close);
    dialog.append(picture, caption);
    document.body.append(dialog);
    paintScene(picture, id);
    dialog.showModal();
  }

  function paintDirectory(root) {
    for (const heading of root.querySelectorAll('.reader-chapter h2')) {
      const first = heading.parentElement.querySelector('[data-topic]');
      const id = chapters.get(first?.dataset.topic);
      if (!id || heading.querySelector('.reader-art')) continue;
      const label = heading.textContent;
      const img = new Image();
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.setAttribute('aria-label', 'Enlarge ' + label + ' illustration');
      zoom.setAttribute('aria-haspopup', 'dialog');
      zoom.className = 'reader-zoom';
      zoom.onclick = () => enlarge(id, label);
      heading.prepend(img);
      heading.append(zoom);
      paintScene(img, id);
    }
    for (const link of root.querySelectorAll('a[data-topic]')) {
      if (link.querySelector('.reader-art')) continue;
      const img = new Image();
      link.prepend(img);
      paintScene(img, link.dataset.topic);
    }
  }

  const changes = new MutationObserver(() => {
    for (const img of document.querySelectorAll('.reader-art > img[data-scene-topic]')) {
      paintScene(img, img.dataset.sceneTopic);
    }
  });
  changes.observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
  window.paintScene = paintScene;
  window.paintDirectory = paintDirectory;
})();
