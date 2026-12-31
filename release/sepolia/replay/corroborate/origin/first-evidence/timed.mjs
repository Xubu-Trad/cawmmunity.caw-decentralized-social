// The one-shot public check did not finish. Do not collect a replacement.
// Its original code and exact plan are preserved at 00c3c8c2 and 1a164754.
console.error('INCOMPLETE. No public retry. Use the offline historical inputs command.');
process.exitCode=2;
