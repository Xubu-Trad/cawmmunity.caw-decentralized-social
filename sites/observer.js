// Bundled only on the developer site. No network request until an explicit click.
const check = document.getElementById('check-sepolia');
const status = document.getElementById('observation-status');
const details = document.getElementById('observation-details');
const save = document.getElementById('download-observation');
const height = document.getElementById('observation-height');
const time = document.getElementById('observation-time');
const hash = document.getElementById('observation-hash');
const comparison = document.getElementById('comparison-provider');
let report = null;
if (location.protocol==='https:') {
  check.hidden = false;
  status.textContent = 'No check run yet.';
}
function clearComparison(){
  save.hidden = details.hidden = true;
  height.textContent = time.textContent = hash.textContent = '';
  report = null;
  status.textContent='No check run yet.';
}
comparison.onchange=clearComparison;
check.addEventListener('click',async () => {
  if (check.disabled) return;
  check.disabled = comparison.disabled = true;
  clearComparison();
  status.textContent = 'Checking Sepolia with both providers…';
  try {
    const observed = await observeCheckpoint({choice:comparison.value});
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
      : /^(Finalized reports differ|Unexpected chain ID|Unexpected genesis|[a-z.-]+ could not supply a valid eth_)/.test(error.message)
        ? error.message : 'A response could not be verified. Check connectivity and try again.';
    status.textContent = 'No match recorded. ' + hint;
  } finally {
    check.disabled = comparison.disabled = false;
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

const field=id=>document.getElementById('proof-'+id);
const root=field('root'), record=field('record'), name=field('name');
const run=field('check'), message=field('status'), result=field('result');
const provider=field('provider');
let worker,timer;
function clearProof(note='No state checked yet.'){
  clearTimeout(timer);
  worker?.terminate();
  worker=null;
  run.disabled=false;
  result.replaceChildren();
  message.textContent=note;
}
for(const el of [root,record,name,provider]) el.oninput=()=>clearProof();
provider.onchange=()=>clearProof();
field('reset').onclick=()=>{
  root.value=name.value=record.value='';
  clearProof();
};
window.addEventListener('pagehide',()=>clearProof());
run.onclick=()=>{
  clearProof();
  const key=root.value.trim().toLowerCase(), user=name.value.trim(), file=record.files[0];
  if(!/^0x[0-9a-f]{64}$/.test(key)) return clearProof('Enter a trusted 32-byte beacon block root.');
  if(Boolean(user)!==Boolean(file) || file && (!/^[a-z0-9]{1,64}$/.test(user)||file.size>1048576))
    return clearProof('Provide both a lowercase username and a reviewed JSON record up to 1 MiB, or clear both.');
  if(location.protocol!=='https:' && location.hostname!=='127.0.0.1') return clearProof('Open this guide over HTTPS to verify.');
  message.textContent='Checking Sepolia signatures and contract proofs…';
  run.disabled=true;
  try {
    const task=worker=new Worker('proof-reader.js');
    timer=setTimeout(()=>clearProof('Verification timed out. No state displayed.'),120000);
    task.onerror=()=>{if(worker===task) clearProof('Could not run the proof reader. Reload the guide.');};
    task.onmessage=({data})=>{
      if(worker!==task) return;
      if(data.waiting){
        message.textContent='Provider busy. Retrying the same read in '+data.waiting+' seconds…';
        return;
      }
      clearProof(data.error || 'Verified relative to the starting root and selected contracts.');
      if(data.error) return;
      const remaining=data.expires*1000-Date.now();
      if(remaining<=0) return clearProof('Checkpoint expired. Verify again.');
      result.textContent=data.lines.join('\n');
      timer=setTimeout(()=>clearProof('Checkpoint expired. Verify again.'),remaining);
    };
    task.postMessage({root:key,name:user,file,provider:provider.value});
  } catch { clearProof('Could not start verification.'); }
};
