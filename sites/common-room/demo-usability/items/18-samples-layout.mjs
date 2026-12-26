// The sample pages (Samples / Conversation example / Saved) used their own
// layout: tabs across the full width and "About this example" on the right,
// while every other Journal tab has the about box on the left and the tabs
// inside the posts column. The sample pages now use the same grid, so the
// frame does not move when switching tabs. Needs 14-journal-tabs.
// Also: a hovered tab got the same underline as the selected one, so with
// the mouse resting on another tab two tabs looked selected. Hover now only
// brightens the text.
export default {
  id: 'samples-layout',
  title: 'Sample pages use the same frame as the other Journal tabs',
  edits: [
    {
      file: 'i-journal.js',
      find: 'return [title, `<nav class="reader-tabs demo-journal-tabs"',
      replace: 'return [title, `<div class="live-grid demo-sample-grid"><details class="reader-aside about-journal demo-sample-about"${matchMedia(\'(min-width: 960px)\').matches?\' open\':\'\'}><summary data-msg="sample.title"></summary><div class="about-body"><p data-msg="${conversation?\'sample.reply\':items===receiver?\'sample.long\':\'sample.live\'}"></p>${file ? `<a href="${source + file}" data-msg="sample.source"></a>` : \'<a href="#boards/threads" data-msg="sample.how"></a>\'}<a href="#boards" data-msg="directory.back"></a></div></details><div class="reading-column"><nav class="reader-tabs demo-journal-tabs"',
    },
    {
      file: 'i-journal.js',
      find: "          ${visible.map(p => entry(p, Boolean(post) || conversation)).join('')}\n        </div>\n        <div class=\"reader-aside\" role=\"note\">",
      replace: "          ${visible.map(p => entry(p, Boolean(post) || conversation)).join('')}\n        </div></div></div></div>\n        <div hidden class=\"reader-aside\" role=\"note\">",
    },
  ],
  append: [{
    file: 'reading.css',
    // Banner, scope line and page width: the same rules the other Journal
    // tabs get through :has(.commons), copied for the sample grid.
    text: [
      '#main .demo-sample-grid .reader-grid{display:block;padding-block:0}',
      '#main .reader:has(.demo-sample-grid) .reading-column>.reader-tabs.demo-journal-tabs{margin-block:-.38rem .62rem}',
      '@media (max-width:650px){#main .reader:has(.demo-sample-grid) .reading-column>.reader-tabs.demo-journal-tabs{margin-block:0 .64rem}}',
      '#main .reader .reader-tabs a:not([aria-current]):hover{border-color:transparent!important}',
      '#main.reading .reader:has(.demo-sample-grid) .reader-banner>h1[tabindex="-1"]{outline:none;line-height:1.04;letter-spacing:-.026em;text-shadow:0 2px 18px #0008;font-size:clamp(2rem,4.2vw,4.35rem);text-wrap:balance;max-inline-size:68%}',
      'html:not([data-reading]) #main .reader:has(.demo-sample-grid) .reader-banner{min-height:clamp(9rem,16vw,15rem);padding-block:clamp(1.75rem,3vw,3.6rem)}',
      '#main.reading .reader:has(.demo-sample-grid) .scope-line{padding-block:.75rem;margin-block:0;border-bottom:1px solid var(--seam);font-size:.76rem;letter-spacing:.072em;max-width:none;width:100%;line-height:1.5}',
      'html #main.reading .reader:has(.demo-sample-grid) .reader-banner>h1[tabindex="-1"]>span[data-msg]{font-size:inherit;line-height:inherit;padding:0;color:inherit}',
      '#main.reading:has(.demo-sample-grid){display:flex;flex-direction:column;align-items:stretch}',
      '#main.reading:has(.demo-sample-grid)>#shortcuts{order:2}',
      '#main.reading:has(.demo-sample-grid)>.reader{min-width:0;max-width:100%}',
      '@media (max-width:650px){#main.reading .reader:has(.demo-sample-grid) .reader-banner>h1[tabindex="-1"]{font-size:clamp(1.6rem,7.2vw,2.64rem);max-width:76%}html:not([data-reading]) #main .reader:has(.demo-sample-grid) .reader-banner{min-height:8.45rem;padding-block:1.55rem}#main.reading .reader:has(.demo-sample-grid) .scope-line{font-size:.71rem;padding:.62rem 0;line-height:1.48;letter-spacing:.04em}}',
    ].join('\n'),
  }],
};
