// "Preview text" was filled the same green as the Reply button, so the form
// had two equally loud buttons. Make preview an outlined secondary button.
export default {
  id: 'quiet-preview',
  title: 'Preview button is secondary, only Reply/Post stays filled',
  append: [{
    file: 'reading.css',
    text: 'html #main button.lf-review,html[data-reading] #main button.lf-review:hover{background:transparent!important;color:inherit!important;border:1px solid currentColor!important;font-weight:500;opacity:.85}',
  }],
};
