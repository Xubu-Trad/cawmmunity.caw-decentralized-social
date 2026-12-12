// Folded wing tips, beaks and split feather barbs keep the small controls
// related to the circuit crow. All SVG data comes from this module.
const quill = 'M2 22 15 9 M5 19l.6-6.2L12 6.4l.2 3.1 2-5L22 2l-1.6 7.6-5 2.2 3 .2-6.2 6.1z';
const crow = 'M2 19l5.8-9.5Q11 2 17 7q4 .6 5 3l-5 .6q-2.8 1.3-1.1 4.8l-2-1 1 6.6-5.5-5.5L7 21l.2-4.3z M14.2 8.3h.4';
const glyphs = {
  feed: 'M2 10.5 12 2l10 8.5-6-1.8 M4.5 11v9.5H10v-6l4-2v8h5.5V10 M2 6.5 8 5.4',
  threads: 'M3 4h15l3 3v9h-8l-7 5 1-5H3z M7 8h10l-2 2 M7 12h5',
  messages: 'M2 5h20v14H5l-3-3z M2 5l10 8 10-8 M2 10l5 4 M17 14l5-4',
  profile: crow,
  crow,
  wallet: 'M19 7V3L4 6a2 2 0 0 0-1 2v10l2 2h15v-4 M4 7h16v4 M22 11h-6l-3 2.5 3 2.5h6z M17 13.5h.4 M6 16l3-3',
  reply: 'M10 5 2 12l8 7v-4c5-.4 9 1 12 4-1.5-7-6-10-12-10z M12 18l4 1',
  like: 'M12 21 4 13C-2 6 6 0 12 7c6-7 14-1 8 6z M3 8l5 4 M21 8l-5 4',
  recaw: 'M3 11V8l3-3h13l-4-3 M19 5l-4 4 1-2 M21 13v3l-3 3H5l4 3 M5 19l4-4-1 2',
  send: 'M2 5 22 2l-7 19-4.5-7-5 3 2-6z M7.5 11 22 2 10.5 14',
  search: 'M17.5 10A7.5 7.5 0 1 1 2.5 10a7.5 7.5 0 1 1 15 0 M15.5 15.5 22 22 M6.5 10q1-3 4-4',
  close: 'M4 4l16 16 M20 4 4 20',
  refresh: 'M20 9a8.5 8.5 0 1 0 0 7 M21 3v7l-7-2 4-.8',
  plus: quill,
  feather: quill,
  back: 'M21 8l-4 4H3l8-8 M3 12l8 8 M17 16l-4-4',
  receipt: 'M5 3h14v18l-4-2-3 2-3-2-4 2z M9 8h6l-2 2 M9 13h5',
  check: 'M2 12l7 7L22 4l-8 5',
  theme: 'M21 14a9.5 9.5 0 1 1-11-11c-2 7 4 13 11 11Z M17 2l1.5 3.5L22 7l-3.5 1.5L17 12l-1.5-3.5L12 7l3.5-1.5z',
  settings: 'M9 3h6l.7 3 2.9 1.6 2.6 2.6-1.5 3.2 1 3.2-4.4 2-1.3 3H9l-1.3-3-4.4-2 1-3.2-1.5-3.2 2.6-2.6L8.3 6Z M8 11l4-2 4 2-4 5z',
  lock: 'M4 10h16v8l-3 3H7l-3-3z M7 10V7a5 5 0 1 1 10 0v3 M10 14l2 3 2-3',
  unlock: 'M4 10h16v8l-3 3H7l-3-3z M7 10V7a5 5 0 0 1 10 0 M10 14l2 3 2-3',
  follow: 'M2 20 7 9q2-5 7-2l3 3-5 1-2 5-3-1-1 6 M18 13v8 M14 17h8',
  copy: 'M7 7h11l3 3v11H7z M3 16V3h12 M11 12h6l-2 2 M11 16h3',
  transfer: 'M3 8h18l-6-5 1 3 M21 16H3l6 5-1-3',
};

export function icon(key) {
  const path = Object.hasOwn(glyphs, key) ? glyphs[key] : crow;
  return `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="${path}"/></svg>`;
}

// Portraits use cutouts instead of tiny strokes so the eyes, masks and
// feathers stay legible in the 30px member list.
const portraits = [
  // Diving crow
  'M3 10 18 14 12 3l12 8 6-7-2 11 9 8-12-3-4 4 1 11-6-9-8 3 5-7L3 17l9 1z M21 15l3 3 2-2z',
  // Hood and scarf
  'M3 31 9 17 7 19 12 8 21 3 29 9 34 24l-5-5 8 12-13-7-4 12-5-12z M12 20l7-8 9 8-8-3z M11 25l4-5 4 3z M29 25l-4-5-4 3z',
  // Wing and crescent
  'M23 5A15 15 0 1 0 33 28C15 34 5 12 23 5Z M16 19 35 9l-4 8-10 3 8 1-5 4-5-1z',
  // Crow in profile
  'M3 27 12 14 7 17Q19-1 29 12q6 1 9 6l-11 .6Q23 22 29 30l-8-6 3 12-10-8-5 5 3-11z M18 12l5 4 3-3z M15 19l-2 6 3-2 3 4z M28 14l7 3-7-1z',
  // Night watcher
  'M4 6 16 12l4-5 4 5L36 6l-5 12 4-2-5 12-5 3 1-6-6 11-6-11 1 6-5-3-5-12 4 2z M10 15q0 10 8 6z M30 15q0 10-8 6z M17 24l3 5 3-5-3-3z',
  // Fanned wings
  'M1 11 15 15l5-8 5 8 14-4-6 7-8 1 9 2-5 4-7-4 3 8-5 6-5-6 3-8-7 4-5-4 9-2-8-1z M17 17l3 5 3-5z',
  // Beaked mask
  'M6 14 16 8l4-6 4 6 10 6-3 14-6-3-5 12-5-12-6 3z M9 15l4 8 6-4z M31 15l-4 8-6-4z M20 21v10l3-9z',
  // Feather in flight
  'M5 35 9 26 8 17l8-7-1 7 5-10 15-3-2 10-9 6 6-1-6 7-11 2z M13 24l8-5 8-10-13 11z',
];

export function avatar(name) {
  const seed = Array.from(name).reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const portrait = portraits[(seed >>> 2) % portraits.length];
  const mirror = seed & 32 ? 'translate(40 0) scale(-1 1)' : 'translate(0 0)';
  const marks = [];
  for (let bit = 0; bit < 12; bit++) {
    if ((seed >>> (bit + 6)) & 1) marks.push(`<path d="M19 1h2l-1 3z" transform="rotate(${30 * bit} 20 20)"/>`);
  }
  return `<span class="ident hue${seed % 4}" aria-hidden="true"><svg viewBox="0 0 40 40" fill="currentColor">
    <g opacity=".65">${marks.join('')}</g>
    <path fill-rule="evenodd" transform="${mirror}" d="${portrait}"/>
  </svg></span>`;
}

// Board traces run continuously from the crown into the flight feathers.
// No shared fragment IDs, so a second instance works in a dialog or mobile nav.
export function circuitCrow() {
  return `<svg class="circuit-crow" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="100%" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <g stroke-width="1.2" opacity=".46">
      <path d="M7 86h91l18-18h24 M19 44h50l23 23h15 M45 53h18l8 8 M110 37h58l12-12h19 M345 95h-25l-17 17v50l-16 16 M393 122h-61l-16 16v40l-45 45v58 M392 131h-54l-12 12v39l-43 43v28 M381 189h-32l-43 43v59 M238 296v-64l24-24"/>
      <path d="M12 269h48l16-16h29l17-17h25 M31 280h56l11-11h39l24-24 26 26v21 M129 286h13l17-17 10 10v17"/>
    </g>
    <path fill="var(--crow-ink,#03100d)" stroke="none" opacity=".76" d="M17 209l33-45 53-36 45-28 55-49q66-56 98-10 49 3 77 26-62-2-90 22-20 19-10 64 9 46-50 115l-38-54-115 16z"/>
    <g stroke-width="1.45" opacity=".85">
      <path d="M19 139l69-26h34l53-53 M14 181l54-34h34l39-39h-25l37-29 M29 232l47-47h28L256 33h20 M14 208l54-54h31l28-28 M14 254h46l59-59h35l74-74v-15l32-32 M57 203h58l34-34h32l47-47"/>
      <path d="M83 229h50l32-32h22l41-41v-35 M104 243h33l31-31h26l44-44V98l28-28h22 M190 294v-47l-22-22h28l53-53v-68l30-30h14 M202 294v-48l-8-8 66-66v-61l20-20 M213 294v-53l56-56v-42 M225 294v-49l51-51 M85 174h17l47-47V98 M130 171v-24l95-95h20"/>
    </g>
    <path stroke-width="2.1" d="M17 206l30-39 39-27 39-19 35-35 45-41 M82 121l32-12h13l74-74 M162 58l23-9q61-49 116-8c37 3 63 14 77 26-33-4-63 4-90 18q-26 22-12 65 9 28-8 53l2-16-15 35-23 24"/>
    <path stroke-width="2.6" d="M172 39q69-42 124 0l13 10-16 2 M290 61q45-5 88 6 M297 76q-29 22-24 52 M185 73l-32 32 M23 233l30-30 M151 223l-9 9 M230 215l-35 35v44"/>
    <path stroke-width="1.4" d="M122 96l36-20 M30 186l72-72 M49 145l33-23 M204 36l35-10h24 M215 42h31 M274 31l16 9 M209 90l25-25 M301 46l13 3 6 4h-11 M300 69l15-1 M303 72l-19 10 M269 86l-7 12 M279 145l5 17-4-2-2 14 M251 209l-27 39"/>
    <g fill="currentColor" stroke="none">
      <path d="M18 209l34-42 39-27-43 33z M139 103l64-61-37 39z M190 38q67-40 114 6l-18-10-11-4-15-5-33 1z M304 41q47 3 74 26l-23-12-26-8z M376 67l-30-1-40 8 15-6 30-4z M290 84q-25 23-15 66l-5-24 1-17 9-18z"/>
      <circle cx="162" cy="58" r="2.2"/><circle cx="19" cy="139" r="2.5"/><circle cx="14" cy="181" r="2"/><circle cx="14" cy="254" r="2.8"/>
      <circle cx="104" cy="185" r="2.7"/><circle cx="149" cy="127" r="2.6"/><circle cx="187" cy="197" r="2.5"/><circle cx="57" cy="203" r="2.4"/>
      <circle cx="169" cy="225" r="2.5"/><circle cx="83" cy="229" r="2.4"/><circle cx="260" cy="172" r="2.6"/><circle cx="195" cy="287" r="2.6"/>
      <circle cx="287" cy="178" r="2.7"/><circle cx="345" cy="95" r="2.4"/><circle cx="381" cy="189" r="2.6"/><circle cx="31" cy="280" r="2"/><circle cx="19" cy="44" r="2.3"/><circle cx="110" cy="37" r="2.1"/>
      <circle cx="271" cy="48" r="18" opacity=".07"/><circle cx="271" cy="48" r="11" opacity=".18"/><circle cx="271" cy="48" r="6"/>
      <circle cx="272" cy="47" r="3.3" fill="var(--crow-flare,#eefff6)"/>
    </g>
    <path stroke="var(--crow-flare,#eefff6)" stroke-width="1.25" d="M233 21q33-6 62 17 M307 42l24 5 M323 61l52 5 M305 74l-17 10-8 10 M188 47l31-16"/>
  </svg>`;
}
