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
