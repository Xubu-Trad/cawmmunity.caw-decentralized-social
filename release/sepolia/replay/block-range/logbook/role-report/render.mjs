import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const read = name => readFileSync(new URL(name, import.meta.url),'utf8').replaceAll('\r\n','\n');
const hash = value => "'sha256-" + createHash('sha256').update(value).digest('base64') + "'";
const rows = [
  ['Separate control','Different people controlled the stations. Shared services and dependencies were accounted for.'],
  ['Reference before collection','The observer checked the origin and both stops separately from the copies.'],
  ['Copies held before loss','Both holders fixed their records and acknowledged the same pair before either restart.'],
  ['Two cold returns','Each restart and reopen was observed continuously, without getting the files again.'],
  ['Source and fallback routes','The agreed isolation was seen. Both returns came before the cutoff. The builder could not supply a repair.'],
  ['Challenge after the cutoff','Clock bounds and order were checked. The fresh challenge and both independent answers agreed.'],
  ['Account and history','Both holders checked the selected account privately. Ownership, writing, payments, earnings and post history agreed.'],
  ['Media and links','Expected pictures and references were available and checked. Count missing media as a gap even if the balances match.']
];
const buttons = [['s','Seen'],['g','Gap'],['d','Disputed'],['0','Unknown']];
export function render(){
  const script = "'use strict';\n" +
    ['sheet.mjs','controls.mjs'].map(s=>read(s).replaceAll('export function ','function ')).join('\n') +
    '\nopenSheet(sheet);\n';
  const css = read('desk.css');
  const rules = "default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; script-src "+hash(script)+"; style-src "+hash(css);
  const lines = rows.map(([title,hint],i)=>`<div class="row" data-phase="${i}">
<div><h3 id="h${i}">${i+1}. ${title}</h3><p id="d${i}">${hint}</p></div>
<div class="marks" role="group" aria-labelledby="h${i}" aria-describedby="d${i}">${buttons.map(([v,t])=>`<button type="button" data-mark="${v}" aria-pressed="false">${t}</button>`).join('')}</div></div>`).join('\n');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${rules}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>CAW · Private review</title>
<style>${css}</style>
</head><body><main>
<header><span class="crest">CAW · Field notes</span><small>OFFLINE ONLY</small></header>
<h1 id="title" tabindex="-1">What can we share?</h1>
<p>Keep each person's observations separate and private. Use this optional sheet on a separate device after the exercise. Leave names, times, logs and files out.</p>
<section class="interact" id="locked"><h2>Use a local copy</h2>
<p>The worksheet needs the reviewed file opened directly, in its own window with scripts enabled. Nothing here needs a web service.</p>
<p>If you prefer paper, compare the eight checks in the guide. Keep objections and unknowns. Share nothing about the group without everyone's agreement on the exact words.</p></section>
<div id="desk" hidden>
<section class="interact"><div class="line"><h2>Choose the exercise</h2>
<button type="button" id="clear">Clear all</button></div>
<p>Choose the agreed exercise. Report a solo practice or an automated test as a software check separately. Use Clear all or Escape to start over.</p>
<div class="switches" role="group" aria-label="Exercise">
<button type="button" data-scope="shared">Unsigned · one source</button>
<button type="button" data-scope="ordinary">Ordinary archive</button></div></section>
<section id="phases" hidden>
<h2>Compare the private notes</h2>
<p><strong>Seen</strong> means everyone responsible independently saw and confirmed that step. A missed observation is a <strong>gap</strong>. Use <strong>disputed</strong> for any objection. It stays marked until you clear this sheet. An unanswered check stays <strong>unknown</strong>.</p>
<div class="rail">${lines}</div>
<div class="line"><button type="button" id="read">Review wording</button><span id="private">Private by default</span></div>
</section>
<section class="interact" id="review" hidden>
<small>PRIVATE DRAFT</small>
<h2 id="result-title" tabindex="-1">Review together</h2>
<p>Keep this on the private route. Even a short account may identify a small group. Leave it private if anyone is unsure.</p>
<p id="summary"></p>
<p>Check both statements privately. Any change to an answer or leaving this tab clears these choices.</p>
<div class="switches" role="group" aria-label="Optional sharing checks">
<button type="button" id="permission">Everyone agreed to these exact words</button>
<button type="button" id="risk">We checked the posting time, public profile and risk of identifying someone</button>
</div>
<div id="status" role="status"><p class="warn" id="limited">Keep this draft private. No group report agreed.</p>
<p id="ready" hidden>Both checks marked locally. If still agreed, share only the paragraph later. Nothing was sent or verified by this sheet.</p></div>
</section></div>
<footer>No sign-in, submission or automatic saving. Close the tab when finished. This sheet cannot verify the people, the observation or consent.</footer>
</main><script>${script}</script></body></html>\n`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.length !== 2 || read('review.html') !== render()) throw Error('Review the offline copy');
  console.log('The offline copy matches its reviewed sources.');
}
