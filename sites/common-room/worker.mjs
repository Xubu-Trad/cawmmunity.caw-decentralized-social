// Run from one Sites project root: node /path/to/build-worker.mjs [cawmmunity.tech|cawmmunity.codes]
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { join } from 'node:path';

const types = new Map([
  ['html', 'text/html; charset=utf-8'],
  ['css', 'text/css; charset=utf-8'],
  ['js', 'text/javascript; charset=utf-8'],
  ['txt', 'text/plain; charset=utf-8'],
  ['json', 'application/json; charset=utf-8'],
  ['svg', 'image/svg+xml'],
  ['webp', 'image/webp'],
  ['mp3', 'audio/mpeg'],
  ['woff2', 'font/woff2'],
]);

function read(path) {
  if (!lstatSync(path).isFile()) throw new Error('Expected regular file ' + path);
  return readFileSync(path);
}

function output(folder, name, bytes) {
  if (!lstatSync(folder, { throwIfNoEntry: false })) mkdirSync(folder);
  if (!lstatSync(folder).isDirectory()) throw new Error('Expected directory ' + folder);
  const path = join(folder, name);
  const existing = lstatSync(path, { throwIfNoEntry: false });
  if (existing && !existing.isFile()) throw new Error('Expected regular output ' + path);
  writeFileSync(path, bytes);
}

const manifest = read('.openai/hosting.json');
JSON.parse(manifest.toString());
if (!lstatSync('public').isDirectory()) throw new Error('Expected a public directory');
const index = read('public/index.html');
const canonical = index.toString().match(/<link\b(?=[^>]*\srel\s*=\s*["']canonical["'])[^>]*\shref\s*=\s*["']https:\/\/([^/]+)\/?["']/i)?.[1];
const apex = process.argv[2] ?? canonical;
if (process.argv.length > 3 || !['cawmmunity.tech', 'cawmmunity.codes'].includes(apex) || (canonical && canonical !== apex)) {
  throw new Error('Expected a CAW apex domain matching the index canonical link');
}

const entries = readdirSync('public').sort().map(name => {
  const extension = name.split('.').at(-1);
  if (!/^[a-z0-9_-][a-z0-9._-]*\.[a-z0-9]+$/i.test(name) || !types.has(extension)) {
    throw new Error('Unexpected public entry ' + name);
  }
  const bytes = name === 'index.html' ? index : read(join('public', name));
  return ['/' + name, [types.get(extension), bytes.toString('base64')]];
});

// Only the public project owns the Journal database. The guide stays static.
const shared = apex === 'cawmmunity.tech' && JSON.parse(manifest.toString()).d1 === 'DB';
const policy = Object.fromEntries(entries.filter(([n])=>n.endsWith('.html')).map(([n,[type,b64]])=>{
  const text=Buffer.from(b64,'base64').toString('utf8');
  const match=/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i.exec(text);
  if(!match || !match[1].includes("default-src 'none'") || /unsafe-inline|unsafe-eval/.test(match[1]))
    throw Error('Unexpected document policy '+n);
  return [n,match[1]+"; frame-ancestors 'none'; object-src 'none'"];
}));
// Only compress public build inputs. No visitor or request data is ever
// compressed with these bytes. Keep the identity representation over HTTP.
const packed=entries.map(([name,[type,raw]])=>{
  if (!/^(text\/|image\/svg|application\/json)/.test(type)) return [name,[type,raw]];
  const input=Buffer.from(raw,'base64');
  const zipped=gzipSync(input,{level:9});
  zipped[9]=255; // no dependency on the build host OS field
  if(zipped.length+10>=input.length)return [name,[type,raw]];
  if(!gunzipSync(zipped).equals(input))throw Error('Asset round trip '+name);
  return [name,[type,zipped.toString('base64'),1]];
});
const worker = `${shared ? read('flock-api.mjs').toString().replace('export async function flockAPI','async function flockAPI') : ''}
const apex = ${JSON.stringify(apex)};
const policy = ${JSON.stringify(policy)};\nfunction journalRoute(method,path){
  return path==='/api/flock' ? method==='GET'||method==='POST' :
    method==='GET' && /^[/]api[/](?:portrait[/][1-9][0-9]*|photo[/][1-9][0-9]*[/][0-3])$/.test(path);
}
const files = new Map(${JSON.stringify(packed)});
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.host === 'www.' + apex) {
      // Keep the entire authority fixed even when the requested path starts with //.
      return new Response(null, { status: 308, headers: {
        'Location': 'https://' + apex + url.pathname + url.search,
        'Cache-Control': 'public, max-age=300',
      } });
    }
    ${shared ? "if (url.pathname.startsWith('/api/')) { if(url.origin!=='https://'+apex)return new Response(null,{status:403,headers:{'Cache-Control':'no-store'}});if(!journalRoute(request.method,url.pathname))return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}});return flockAPI(request,env.DB); }" : ''}
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const alternate=apex.endsWith('.codes')?'/tech':'/codes';
    if(url.host===apex && [alternate,alternate+'.html'].includes(url.pathname)){
      const other=apex.endsWith('.codes')?'cawmmunity.tech':'cawmmunity.codes';
      return new Response(null,{status:308,headers:{Location:'https://'+other+'/'+url.search,'Cache-Control':'no-store'}});
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const entry = files.get(path) ?? files.get(path + '.html');
    if (!entry) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    const [type, base64, zipped] = entry;
    const headers = {
      'Content-Type': type,
      'Cache-Control': type.startsWith('image/') ? 'public, max-age=300' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=()',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
    };
    const doc=files.has(path)?path:path+'.html';
    if(type.startsWith('text/html'))headers['Content-Security-Policy']=policy[doc];
    if (request.method === 'HEAD') return new Response(null, { headers });
    const binary = atob(base64);
    const body = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) body[i] = binary.charCodeAt(i);
    const stream = zipped ? new Response(body).body.pipeThrough(new DecompressionStream('gzip')) : body;
    return new Response(stream, { headers });
  },
};
`;
if (!lstatSync('dist', { throwIfNoEntry: false })) mkdirSync('dist');
if (!lstatSync('dist').isDirectory()) throw new Error('Expected a dist directory');
output('dist/server', 'index.js', worker);
output('dist/.openai', 'hosting.json', manifest);
if (shared) {
  for (const file of readdirSync('drizzle').sort()) {
    if (!/^\d+_[a-z_]+\.sql$/.test(file)) throw Error('Unexpected migration');
    output('dist/drizzle', file, read(join('drizzle', file)));
  }
}
console.log('Built', apex, entries.length, 'files in', Buffer.byteLength(worker), 'worker bytes');
