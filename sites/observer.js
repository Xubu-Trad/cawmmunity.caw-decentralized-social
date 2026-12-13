// Bundled only on the developer site. No network request until an explicit click.
const check = document.getElementById('check-sepolia');
const status = document.getElementById('observation-status');
const details = document.getElementById('observation-details');
const save = document.getElementById('download-observation');
const height = document.getElementById('observation-height');
const time = document.getElementById('observation-time');
const hash = document.getElementById('observation-hash');
let report = null;
if (location.protocol==='https:') {
  check.hidden = false;
  status.textContent = 'No check run yet.';
}
check.addEventListener('click',async () => {
  if (check.disabled) return;
  check.disabled = true;
  save.hidden = details.hidden = true;
  height.textContent = time.textContent = hash.textContent = '';
  report = null;
  status.textContent = 'Checking Sepolia with both providers…';
  try {
    const observed = await observeCheckpoint();
    const date = new Date(observed.observedAt*1000).toISOString();
    height.textContent = 'Block ' + observed.number.toLocaleString('en-US');
    time.dateTime = date;
    time.textContent = 'Checked ' + date.slice(0,19).replace('T',' ') + ' UTC';
    hash.textContent = observed.hash;
    report = observed;
    save.hidden = details.hidden = false;
    status.textContent = 'Both providers agree. Block and parent hashes checked.';
  } catch (error) {
    const hint = error.code?.startsWith('SEPOLIA_HEADER_')
      ? 'A header failed the time, format or hash check. Check your clock and try again.'
      : 'The sources differed or a response could not be verified. Try again later.';
    status.textContent = 'No match recorded. ' + hint;
  } finally {
    check.disabled = false;
    check.textContent = 'Check again';
  }
});
save.addEventListener('click',()=>{
  if (!report) return;
  const file = new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'sepolia-' + report.number + '.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
});
