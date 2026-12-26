// The per-post translation panel showed "Translate" on posts already in the
// reader's language, and offered "Translate" and "Download language pack"
// side by side even when only one of them could do anything.
// - With automatic reading off, guess the script locally first (no model);
//   a post that is already in the display language gets no panel.
// - When the pack is missing, show only Download. When it is ready, only
//   Translate. If the chosen original language equals the display language,
//   hide both buttons.
// - "Download language pack" becomes "Download" (en and ja), since the panel
//   heading already says what is being downloaded.
// Unsupported browsers already get only the limits note; that is unchanged.
export default {
  id: 'translate-panel',
  title: 'Translation panel shows one useful button, none for same-language posts',
  edits: [
    {
      file: 'room.js',
      find: "if(!automatic&&!once){choice(t('translateNow'));return}",
      replace: "if(!automatic&&!once){const hint=localHint(original);if(hint&&same(hint,target))return ignore();choice(t('translateNow'),hint);return}",
    },
    {
      file: 'room.js',
      find: 'more.append(l,go);',
      replace: 'more.append(l);if(!canDownload)more.append(go);',
    },
    {
      file: 'room.js',
      find: "more.append(field('small','localOnly'));box.replaceChildren(more);",
      replace: "more.append(field('small','localOnly'));{const flip=()=>{const s=same(pick.value,target);for(const b of more.querySelectorAll('button'))b.hidden=s;};pick.addEventListener('change',flip);flip();}box.replaceChildren(more);",
    },
    {file: 'i18n.js', find: '"download":"言語パックをダウンロード"', replace: '"download":"ダウンロード"'},
    {file: 'i18n.js', find: '"download":"Download language pack"', replace: '"download":"Download"'},
  ],
};
