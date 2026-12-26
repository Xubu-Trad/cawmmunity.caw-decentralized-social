// "Sign in to post" looked like a heading with a "+", and the "Sign in with
// ChatGPT" link inside was pale green on a light card. Both become filled,
// pill-shaped buttons with dark text. "Sign in to post" still only opens the
// explanation (what ChatGPT may share, no guaranteed anonymity); the sign-in
// itself stays behind "Sign in with ChatGPT", after that text.
export default {
  id: 'sign-in-buttons',
  title: 'Sign-in prompt and Sign in with ChatGPT look like buttons',
  append: [{
    file: 'reading.css',
    text: [
      'html details.lf-sign > summary{display:inline-flex!important;align-items:center;gap:.5rem;inline-size:auto!important;padding:.6rem 1.3rem!important;border-radius:999px!important;background:#3ee07a!important;color:#04130a!important;font-weight:700!important;cursor:pointer;list-style:none;border:0!important;text-decoration:none!important}',
      'html details.lf-sign > summary{font-family:system-ui,-apple-system,"Segoe UI",sans-serif!important;font-size:.91rem!important;letter-spacing:.025em!important;line-height:1.3!important}',
      'html details.lf-sign > summary::-webkit-details-marker{display:none}',
      'html details.lf-sign > summary *{color:#04130a!important}',
      'html details.lf-sign[open] > summary{margin-block-end:.6rem}',
      'html details.lf-sign a[href^="/signin-with-chatgpt"]{display:inline-flex!important;align-items:center;justify-content:center;padding:.6rem 1.4rem!important;border-radius:999px!important;background:#3ee07a!important;color:#04130a!important;font-weight:700!important;text-decoration:none!important;border:0!important;box-shadow:none!important}',
      'html details.lf-sign :is(summary,a[href^="/signin-with-chatgpt"]):focus-visible{outline:3px solid currentColor!important;outline-offset:3px}',
    ].join('\n'),
  }],
};
