// Pressing "Simple" moved the three header controls: the label switched to
// "Illustrated" (a different width), a light/dark button appeared in front
// of it, and in simple mode the site menu also took margin-inline-start:auto,
// so the controls jumped toward the middle.
// - The light/dark slot is always kept; it is invisible and skipped by Tab
//   until simple mode is on.
// - The toggle always says "Simple" and shows its state with aria-pressed and
//   a ring around the button (visible on phones too, where only the icon shows), so the same spot turns it on and off.
// - The site menu no longer pushes the controls away in simple mode.
export default {
  id: 'steady-header',
  title: 'Header controls stay in place when Simple is toggled',
  edits: [
    {
      file: 'reading.js',
      find: "    ui.bind(plain,mode?'seal.art':'seal.plain');",
      replace: "    ui.bind(plain,'seal.plain');\n    plain.setAttribute('aria-pressed',String(!!mode));",
    },
    {
      file: 'reading.js',
      find: '    shade.hidden=!mode;',
      replace: "    shade.hidden=false;\n    shade.style.visibility=mode?'':'hidden';\n    shade.tabIndex=mode?0:-1;\n    shade.setAttribute('aria-hidden',String(!mode));",
    },
  ],
  append: [{
    file: 'reading.css',
    text: 'html header > details{margin-inline-start:0!important}\nhtml header #paper-mode{box-sizing:border-box;inline-size:2.75rem!important;min-inline-size:2.75rem!important;padding-inline:0!important}\nhtml header #plain-toggle[aria-pressed=true]{box-shadow:inset 0 0 0 1.5px currentColor!important;border-radius:.5rem!important;font-weight:700!important}',
  }],
};
