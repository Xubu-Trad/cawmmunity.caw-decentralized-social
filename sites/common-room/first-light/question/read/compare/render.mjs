import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const read=n=>readFileSync(new URL(n,import.meta.url),'utf8').replaceAll('\r\n','\n');
const digest=s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const logo='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9Ii01OTUgLTU5NSAxMTkwIDExOTAiIGFyaWEtbGFiZWw9IkNBVyIgZmlsbD0iIzc3ZmZhMSI+PGNpcmNsZSByPSI1NTIiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzc3ZmZhMSIgc3Ryb2tlLXdpZHRoPSI0NSIvPjxwYXRoIGlkPSJtYXJrIiBkPSJNLTM2MCAtMzA0TC0xNDEgLTI4NFEtODAgLTI4MCAtNDAgLTMyOUwtNjkgLTQ0MlEwIC00NTIgNjkgLTQ0Mkw0MCAtMzI5UTgwIC0yODAgMTQxIC0yODRMMzYwIC0zMDRMMjQyIC0xNDFMMTUyIC0xMzJROTQgLTEyNiA0MyAtMTY0TDAgLTYyTC00MyAtMTY0US05NCAtMTI2IC0xNTIgLTEzMkwtMjQyIC0xNDFaIi8+PHVzZSBocmVmPSIjbWFyayIgdHJhbnNmb3JtPSJyb3RhdGUoMTIwKSIvPjx1c2UgaHJlZj0iI21hcmsiIHRyYW5zZm9ybT0icm90YXRlKDI0MCkiLz48L3N2Zz4=';
export const revision='6cd8a7959b380c0a61f3aa3a4475960eef8b09f7';
export function render(){
  const css=read('compare.css'),js=read('compare.js'),labels=JSON.parse(read('labels.json'));
  const data=JSON.parse(read('questions.json'));
  const referenceJa=JSON.parse(read('reference-ja.json'));
  assert.deepEqual(Object.keys(referenceJa),['manifesto','r2']);
  const expected={manifesto:new Set(),r2:new Set()};
  assert.equal(data.revision,revision);
  assert.deepEqual(Object.keys(labels),['en','ja']);
  assert.deepEqual(Object.keys(labels.en),Object.keys(labels.ja));
  assert.equal(data.questions.length,14);
  for(const [i,row] of data.questions.entries()){
    assert.equal(row.id,String(i+1).padStart(2,'0'));
    for(const key of Object.keys(labels))
      assert(row[key].length===4&&row[key].every(s=>typeof s==='string'&&s.trim()));
    assert(row.sources.length>0);
    for(const [type,n,text] of row.sources){
      assert(['manifesto','r2'].includes(type)&&Number.isSafeInteger(n)&&n>0&&typeof text==='string'&&text.trim());
      expected[type].add(String(n));
      const gloss=referenceJa[type][n];
      assert(typeof gloss==='string'&&gloss.trim()===gloss&&/[ぁ-んァ-ン]/u.test(gloss),row.id+' '+type+' '+n);
    }
  }
  for(const [type,lines] of Object.entries(expected))
    assert.deepEqual(new Set(Object.keys(referenceJa[type])),lines,type);
  assert(!/<\/script/i.test(js)&&!/<\/style/i.test(css));
  const bundle=JSON.stringify({...data,labels,referenceJa}).replaceAll('<','\\u003c');
  const policy=["default-src 'none'","base-uri 'none'","connect-src 'none'",
    "form-action 'none'","object-src 'none'","img-src data:","style-src "+digest(css),"script-src "+digest(js)].join('; ');
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n'+
    '<meta http-equiv="Content-Security-Policy" content="'+policy+'">\n'+
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'+
    '<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">\n'+
    '<title>CAW · Community review</title><style>'+css+'</style></head>\n'+
    '<body><header><div class="seal"><img alt="" width="28" height="28" src="'+logo+'">'+
    '<div><span id="brand">Community review</span><span id="status"></span></div></div><select id="language" autocomplete="off" aria-label="Language">'+
    '<option value="en" lang="en">English</option><option value="ja" lang="ja">日本語</option></select></header>\n'+
    '<main><noscript>This offline draft needs JavaScript. No answers are submitted. 下書きにはJavaScriptが必要です。回答は送信されません。</noscript></main>\n'+
    '<footer><span id="local"></span></footer>\n'+
    '<script type="application/json" id="copy">'+bundle+'</script>\n<script>'+js+'</script></body></html>\n';
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,3);
  writeFileSync(process.argv[2],render(),{flag:'wx',mode:0o600});
}
