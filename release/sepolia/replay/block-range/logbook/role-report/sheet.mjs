// This is a worksheet for an agreed public sentence. It accepts no files,
// identities, timing, data rows or authority attestations. Keep the evidence
// separately. A declaration from this page cannot pass a recovery gate.
export function statement(scope, marks) {
  if (!['shared', 'ordinary'].includes(scope) || typeof marks !== 'string' ||
      marks.length !== 8 || /[^0sgd]/.test(marks)) return '';
  const phase = [
    'control of separate stations',
    'the starting reference',
    'custody before the interruption',
    'reopening after cold restarts',
    'loss of access to the source and fallback copies',
    'the fresh challenge and both answers',
    'the local account and history comparison',
    'media and linked records'
  ];
  const start = scope === 'shared'
    ? 'Unsigned exercise with one source. Both holders rely on the same producer.'
    : 'Review of ordinary archive recovery. Separate acquisition still needs independent review.';
  // No majority logic. Always preserve objections, even if the earlier
  // obstacle was an omission. No observation and no answer are both gaps.
  const issue = marks.search(/[^s]/);
  const finding = issue < 0
    ? 'The group reported agreement on the checklist.'
    : 'The first outstanding check concerns ' + phase[issue] + '.';
  return [
    'Manual group summary.', start, finding,
    /[0g]/.test(marks) ? 'Some evidence is missing.' : '',
    marks.includes('d') ? 'There is an unresolved disagreement.' : '',
    'This summary cannot prove separate custody or an outage and gives no release approval.'
  ].filter(Boolean).join(' ');
}

// No names, data, timing or per-person votes in this state. Any revision or
// exit voids the two optional manual declarations. These are not signatures.
export function sheet() {
  let mode = '', marks = '00000000', review = false, permission = false, risk = false;
  function revoke() { review = permission = risk = false; }
  function clear() { mode = ''; marks = '00000000'; revoke(); }
  function view() {
    const draft = review ? statement(mode, marks) : '';
    return {mode, marks, draft, permission, risk,
      words: permission === true && risk === true ? draft : ''};
  }
  function choose(choice) {
    if (choice !== mode) clear();
    revoke();
    if (choice === 'shared' || choice === 'ordinary') mode = choice;
    else clear();
    return view();
  }
  function mark(index, value) {
    revoke();
    if (mode && Number.isInteger(index) && index >= 0 && index < 8 &&
        ['s','g','d','0'].includes(value)) {
      // Keep an objection visible. A different round must start empty.
      if (marks[index] !== 'd') marks = marks.slice(0,index) + value + marks.slice(index+1);
    } else clear();
    return view();
  }
  function read() {
    revoke();
    review = !!mode;
    return view();
  }
  function confirm(which, checked) {
    if (!review || checked !== true || (which !== 'permission' && which !== 'risk')) {
      permission = risk = false;
    } else if (which === 'permission') permission = true;
    else risk = true;
    return view();
  }
  return {view, choose, mark, read, confirm, clear, revoke};
}
