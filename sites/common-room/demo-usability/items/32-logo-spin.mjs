// A matter of taste, kept on its own so it is easy to leave out. The mark in
// the top-left "cawmmunity.tech" logo turns once (about 1 s, smooth, ending
// in its usual position) roughly every 10 seconds. The words do not move and
// the logo link is unchanged. It does not turn with the device's reduce-motion
// setting, while banner motion is paused (the banner's pause button), or while
// the tab is in the background.
export default {
  id: 'logo-spin',
  title: 'Optional: the logo mark turns once about every 10 seconds',
  edits: [
    {
      file: 'i-social.js',
      find: '  function openJournal(root, path, board, topics) {',
      replace: `  setInterval(() => {
    const brand = document.querySelector('header a.brand');
    if (!brand || document.visibilityState !== 'visible' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.hasAttribute('data-motion-paused')) return;
    brand.classList.remove('demo-spin');
    void brand.offsetWidth;
    brand.classList.add('demo-spin');
    setTimeout(() => brand.classList.remove('demo-spin'), 1200);
  }, 10000);
  function openJournal(root, path, board, topics) {`,
    },
  ],
  append: [{
    file: 'reading.css',
    text: [
      '@keyframes demo-logo-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}',
      'header a.brand.demo-spin::before{animation:demo-logo-spin 1s ease-in-out 1}',
      '@media (prefers-reduced-motion: reduce){header a.brand.demo-spin::before{animation:none}}',
    ].join('\n'),
  }],
};
