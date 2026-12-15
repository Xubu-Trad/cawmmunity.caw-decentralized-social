// Offline reading copy only. Run the pinned parent catalog check first.
// No external resources, account, service, storage, sign-off input or scripts.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';

const local=f=>new URL(f,import.meta.url);
const sha=s=>createHash('sha256').update(s).digest('hex');
const site='../../../sites/';
const read=f=>readFileSync(local(f),'utf8');
const old=lang=>JSON.parse(read(site+'access/messages/'+lang+'.json')).messages;
const marks=s=>[...s.matchAll(/\{[A-Za-z]\w*\}/g)].map(x=>x[0]).sort();
const numbers=s=>(s.match(/[0-9]+/g)||[]).sort();
const fixed=new Set(['edition.japanese','edition.english']);
const phrases={
  'edition.ledger6':['Do not send funds','送金しない'],
  'edition.trial':['No test tokens move','移動することはありません'],
  'balance.explain':['includes unsettled rewards','未精算の報酬が含まれます','加算するものではありません'],
  'balance.retained':['Both wallets stay separate','資産は移りません'],
  'balance.without':['does not mean it is safe to resend','再送しないでください'],
  'balance.sealed':['trusted separately','別途確認'],
  'balance.noAccount':['unavailable','利用できません'],
  'balance.gasTip':['Never give anyone','誰にも教えない']
};
export function validate(id,pair){
  assert.match(id,/^(edition|balance)\.[A-Za-z0-9]+$/);
  assert.ok(Array.isArray(pair)&&pair.length===2);
  for(const s of pair){
    assert.ok(typeof s==='string'&&s.trim()===s&&s.length>0);
    assert.doesNotMatch(s.replace(/\{[A-Za-z]\w*\}/g,''),/[{}<>\x00-\x1f\u202a-\u202e\u2066-\u2069]/u);
  }
  const [a,b]=pair;
  assert.deepEqual(marks(a),marks(b));
  // The guide heading spells out "two" in English and uses 2 in Japanese.
  const numericText=id==='edition.title' ? a.replace(/\btwo\b/,'2') : a;
  assert.deepEqual(numbers(numericText),numbers(b),id);
  if(id==='balance.public')assert.deepEqual(pair,['Ethereum Sepolia · 11155111','Ethereum Sepolia・11155111']);
  else if(!fixed.has(id)){
    assert.notEqual(a,b);
    assert.match(b,/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
  }else assert.deepEqual(pair,Array(2).fill(id.endsWith('.english')?'English':'日本語'));
  const [source,...targets]=phrases[id]||[];
  if(source)assert.ok(a.includes(source)&&targets.every(v=>b.includes(v)),id);
}
export function additions(prefix,bytes,expected){
  const data=JSON.parse(bytes);
  assert.equal(JSON.stringify(data,null,2)+'\n',bytes,'noncanonical or duplicate catalog entry');
  assert.equal(Object.keys(data).length,expected);
  return Object.entries(data).map(([k,pair])=>{
    const key=prefix+'.'+k;
    validate(key,pair);
    return [key,...pair];
  });
}
export function inventory(){
  const base=old('en'),ja=old('ja');
  assert.deepEqual(Object.keys(base).sort(),Object.keys(ja).sort());
  assert.equal(Object.keys(base).length,710);
  const next=additions('edition',read(site+'edition/entries.json'),70);
  const ledger=additions('balance',read('../browser/pilot/labels.json'),91);
  const extras=new Map([...next,...ledger].map(row=>[row[0],row]));
  for(const id of Object.keys(phrases))assert.ok(extras.has(id),id);
  const original=Object.keys(base).sort().map(k=>[k,base[k],ja[k]]);
  const rows=[...ledger,...next,...original];
  const ids=new Set();
  return rows.map(([key,en,ja])=>{
    assert.ok(!ids.has(key)&&typeof en==='string'&&typeof ja==='string');
    ids.add(key);
    return {key,en,ja,pair:sha(JSON.stringify([key,en,ja]))};
  });
}

const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;');
const group=row=>row.key.split('.')[0];
export function reader(rows){
  const blocks=Object.entries(Object.groupBy(rows,group));
  const title=k=>({balance:'Hunter’s Ledger / 狩人の台帳',edition:'Guides / ガイド'}[k]||k);
  const digest=sha(JSON.stringify(rows));
  const nav=blocks.map(([key,list],i)=>'<a href="#g'+i+'">'+esc(title(key))+' · '+list.length+'</a>').join('');
  const chapters=blocks.map(([key,list],i)=>
    '<section id="g'+i+'"><h2>'+esc(title(key))+'<a href="#index" aria-label="Index / 目次">↑</a></h2>'+
    list.map(row=>'<article id="p'+row.pair+'"><h3><a href="#p'+row.pair+'">'+esc(row.key)+'</a></h3>'+
      '<p>'+esc(row.en)+'</p><p lang="ja">'+esc(row.ja)+'</p></article>').join('')+'</section>').join('\n');
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'">'+
    '<title>CAW · English / 日本語</title><style>'+
    'body{margin:0;background:#0b1115;color:#e8efeb;font:1.05rem/1.65 system-ui,sans-serif}'+
    'main{margin:auto;max-width:74rem;padding:1.1rem 4vw;overflow-wrap:anywhere}'+
    'h1,h2{font:2.5rem/1.24 Georgia,serif;color:#f1deb0}h1{margin:.5em 0}h2{font-size:1.8rem;display:flex;justify-content:space-between}'+
    'nav{display:flex;flex-wrap:wrap;gap:.2rem 1rem}a{display:inline-flex;align-items:center;min-height:44px;min-width:44px;color:#98edc7;text-underline-offset:.28em}'+
    'a:focus-visible{outline:3px solid #ffce70}h3{font:.92rem monospace;grid-column:1/-1;margin:0}'+
    'article{border-top:1px solid #35504a;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:4%;padding:.5em}'+
    'article:target{outline:3px solid #dabc7b;background:#142822}p{margin:.4em 0 1em;white-space:pre-wrap}'+
    'p:lang(ja){line-break:strict;line-height:1.85}small{color:#c7cbc6}'+
    '@media(max-width:46em){article{display:block}h1{font-size:1.8rem}}'+
    '@media print{body{background:white}body,h1,h2,a,small{color:black}article{break-inside:avoid}nav{display:none}}'+
    '</style><main id="index"><h1>CAW · English / 日本語</h1>'+
    '<p>Reading copy · '+rows.length+' pairs · Both reviews pending</p>'+
    '<p lang="ja">日本語の表現と専門用語は確認中です。気になる表現があれば、項目名と修正案をお知らせください。個人情報やウォレットの情報は不要です。</p>'+
    '<p>Compare the wording with the screen. Quote the key and suggest a correction. Check consequences, fees, proof limits and privacy separately. Omit identifying and wallet details.</p>'+
    '<small>SHA-256 · '+digest+'</small><nav aria-label="Index / 目次">'+nav+'</nav>'+chapters+'</main></html>\n';
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [mode,path,...extra]=process.argv.slice(2);
  assert.ok(!extra.length&&((mode==='--html'&&path)||(mode==='--check'&&!path)));
  execFileSync(process.execPath,[fileURLToPath(local(site+'access/check.mjs'))],{timeout:60000});
  const rows=inventory(),html=reader(rows);
  if(path)writeFileSync(path,html,{flag:'wx',mode:0o600});
  console.log(JSON.stringify({pairs:rows.length,pairsSha256:sha(JSON.stringify(rows)),htmlSha256:sha(html),
    fluentReview:'PENDING',criticalReview:'PENDING',readyToPublish:false},null,2));
}
