import {journalMedia} from './media.mjs';
const clips=journalMedia();

// The composer produces single-scan JPEGs. Validate their envelope, dimensions,
// tables and scan boundaries. Drop metadata, including any EXIF or comments.
function journalPhoto(data) {
  if (typeof data !== 'string' || data.length > 305836 || data.length % 4 ||
      !/^\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(data)) return null;
  const src = atob(data);
  if (src.length > 224 * 1024 || !src.endsWith('\xff\xd9')) return null;
  const byte = i => src.charCodeAt(i);
  const word = i => byte(i)*256 + byte(i+1);
  let image = src.slice(0,2), frame = false, quant = false, huffman = false;
  let i=2, segments=0;
  while (i+4 < src.length && ++segments <= 64) {
    const marker=byte(i+1), length=word(i+2), next=i+2+length;
    if (byte(i)!==255 || length<2 || next>src.length-2) return null;
    if (marker===0xc0) {
      if (frame || length!==17 || byte(i+4)!==8 || byte(i+9)!==3 ||
          !word(i+5) || word(i+5)>1800 || !word(i+7) || word(i+7)>1800) return null;
      frame = true;
    } else if (marker===0xdb) quant = true;
    else if (marker===0xc4) huffman = true;
    else if (marker===0xda) {
      if (!frame || !quant || !huffman || length!==12 || byte(i+4)!==3 || next>=src.length-2) return null;
      for (let j=next; j<src.length-2; j++) {
        if (byte(j)!==255) continue;
        const code=byte(++j);
        if (code!==0 && (code<0xd0 || code>0xd7)) return null;
      }
      return btoa(image+src.slice(i));
    } else if (marker===0xfe || (marker>=0xe0 && marker<=0xef)) {
      i=next;
      continue;
    } else if (marker!==0xdd) return null;
    image+=src.slice(i,next);
    i=next;
  }
  return null;
}

// Public website only. Dispatch supplies the authenticated site visitor id.
// A web profile is independent of a wallet, an NFT and the protocol's accounting.
export async function flockAPI(request, db) {
  const url = new URL(request.url);
  const headers = {
    'Cache-Control':'private, no-store, max-age=0', 'CDN-Cache-Control':'no-store',
    'Vary':'Cookie, X-CAW-View, X-CAW-Request', 'Cross-Origin-Resource-Policy':'same-origin',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
  };
  const reply = (body, status = 200) => Response.json(body, {status, headers});
  const fail = (error, status = 400) => reply({error}, status);
  if (!db) return fail('The shared Journal is unavailable on this mirror.', 503);
  const sql = (text, ...args) => db.prepare(text).bind(...args);
  const first = (...args) => sql(...args).first();
  const run = (...args) => sql(...args).run();
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const boards = new Set(('general feed following threads conversation compose profile workshop review crossing archive watch messages before-transfer former-owner pending-recovery shared-history inherited saved handoff-review handoff-receipt handoff-history confirmed attested archive-recovery third-owner flock flight palette custom').split(' '));
  try {
    const photo = url.pathname.match(/^\/api\/photo\/([1-9]\d*)\/([0-3])$/);
    if (photo && request.method==='GET' && positive(Number(photo[1]))) {
      const index='$['+photo[2]+']';
      const result = await first("SELECT json_extract(photos,?) AS data,photo_labels FROM notes WHERE id=? AND removed=0",
        index,Number(photo[1]));
      if (!result?.data) return fail('Image unavailable.',404);
      const meta=JSON.parse(result.photo_labels)[Number(photo[2])];
      const data=clips.bytes(result.data);
      const picture=typeof meta==='string'||meta?.kind==='jpg';
      if (!picture && (!meta || !['gif','wav','mp4'].includes(meta.kind)))return fail('Media unavailable.',404);
      if (typeof meta!=='string' && (meta?.version!==1 || meta.bytes!==data.length || meta.cid!==await clips.cid(data)))
        return fail('Media unavailable.',404);
      // Existing photos remain ordinary images. A clip is a download until a
      // reader deliberately checks its CID and recreates the typed blob.
      return new Response(data, {headers:{...headers,
        'Content-Type':picture?'image/jpeg':'application/octet-stream',
        'Content-Disposition':picture?'inline':'attachment',
        'Content-Length':String(data.length),
        'Content-Security-Policy':"default-src 'none'; sandbox"}});
    }
    if (url.pathname.startsWith('/api/portrait/')) {
      const id = Number(url.pathname.split('/')[3]);
      if (request.method !== 'GET' || !positive(id)) return fail('Unknown portrait.', 404);
      const profile = await first('SELECT portrait FROM hunters WHERE id=?', id);
      if (!profile?.portrait) return fail('No portrait.',404);
      const bytes = Uint8Array.from(atob(profile.portrait), c => c.charCodeAt(0));
      return new Response(bytes, {headers:{...headers,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'; sandbox"}});
    }
    if (url.pathname !== '/api/flock') return fail('Page not found.',404);
    // A default read never requests or returns a personalized feed. On the
    // explicit browser path only Dispatch authenticates. The public number
    // below is an additional mismatch check, never a credential or lookup.
    const intent = request.headers.get('X-CAW-View') || 'public';
    const visit = request.headers.get('X-CAW-Request');
    const fresh = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(visit);
    if (fresh) headers['X-CAW-Request'] = visit;
    if (intent !== 'public' || request.method !== 'GET') {
      if (intent === 'public' || !fresh || !/^(enter|0|[1-9]\d{0,15})$/.test(intent) ||
          (intent === 'enter' && request.method !== 'GET') ||
          (request.headers.has('Sec-Fetch-Site') && request.headers.get('Sec-Fetch-Site') !== 'same-origin'))
        return fail('Refresh your profile first.', 409);
    }
    const user = intent === 'public' ? null : request.headers.get('oai-authenticated-user-id')?.trim();
    if (intent !== 'public' && !user) return fail('Sign in first.',401);
    const principal = user && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
      new TextEncoder().encode('CAW.web.v1/' + user))), n=>n.toString(16).padStart(2,'0')).join('');
    const me = principal && await first("SELECT id,name,about,revision,portrait<>'' AS picture FROM hunters WHERE principal=?",principal);
    const viewer = me?.id || 0;
    if (intent !== 'public' && intent !== 'enter' && intent !== String(viewer)) {
      headers['X-CAW-Reset']='1';
      return fail('Refresh your profile first.',409);
    }
    if (request.method === 'GET' && url.searchParams.has('presence'))
      return reply({signedIn:!!user,viewer});
    if (request.method === 'GET') {
      const q = url.searchParams, board = q.get('board'), profile = q.get('profile');
      const parent = Number(q.get('post') || 0), cursor = Number(q.get('before') || 0);
      if ((board && !boards.has(board)) || (profile && !/^[a-z0-9]{2,24}$/.test(profile)) ||
          (cursor !== 0 && !positive(cursor)) || (parent !== 0 && !positive(parent))) return fail('Unknown selection.');
      const author = profile ? await first("SELECT h.id,name,about,revision,portrait<>'' AS picture," +
        '(SELECT count(*) FROM flock WHERE author=h.id) AS followers,'+
        '(SELECT count(*) FROM flock WHERE follower=h.id) AS following,'+
        'EXISTS(SELECT 1 FROM flock WHERE follower=? AND author=h.id) AS followed FROM hunters h WHERE name=?',viewer,profile) : null;
      const fields = "SELECT n.id,n.body,n.board,n.parent,n.stamp,n.removed,n.photo_labels,h.name,h.id AS author,h.portrait<>'' AS picture,h.revision,"+
        '(SELECT count(*) FROM notes WHERE parent=n.id AND removed=0) AS replies,'+
        "(SELECT count(*) FROM marks WHERE note=n.id AND action='like') AS likes,"+
        "(SELECT count(*) FROM marks WHERE note=n.id AND action='recaw') AS shares,"+
        "EXISTS(SELECT 1 FROM marks WHERE note=n.id AND hunter=?1 AND action='like') AS liked,"+
        "EXISTS(SELECT 1 FROM marks WHERE note=n.id AND hunter=?1 AND action='recaw') AS shared,"+
        'EXISTS(SELECT 1 FROM flock WHERE follower=?1 AND author=h.id) AS followed '+
        'FROM notes n JOIN hunters h ON h.id=n.author WHERE ';
      const clauses=['n.removed=0'], args=[viewer];
      if (parent) { clauses.push('n.parent=?'); args.push(parent); }
      if (cursor) { clauses.push('n.id<?'); args.push(cursor); }
      if (board) { clauses.push('n.board=?'); args.push(board); }
      if (profile) {
        clauses.push("(h.name=? OR EXISTS(SELECT 1 FROM marks WHERE hunter=? AND action='recaw' AND note=n.id))");
        args.push(profile,author?.id || 0);
      }
      if (q.has('following')) clauses.push('(h.id IN (SELECT author FROM flock WHERE follower=?1) OR EXISTS '+
        "(SELECT 1 FROM marks m JOIN flock f ON f.author=m.hunter WHERE f.follower=?1 AND m.action='recaw' AND m.note=n.id))");
      if (q.has('threads')) clauses.push('EXISTS(SELECT 1 FROM notes r WHERE r.parent=n.id AND r.removed=0)');
      const result = await sql(fields + clauses.join(' AND ') + ' ORDER BY n.id DESC LIMIT 26', ...args).all();
      const focus = parent ? await first(fields + 'n.id=?', viewer, parent) : null;
      const more = result.results.length > 25;
      const entry = ({photo_labels,...post}) => {
        const labels=JSON.parse(photo_labels);
        // An already-open Reading 13 tab requests every caption as an inline
        // JPEG. Offer only its JPEG prefix. Filtering out a middle clip would
        // silently renumber the remaining URLs. Preserve the body unchanged.
        if (!fresh || !request.headers.has('X-CAW-View')) {
          const photos=[];
          for (const item of labels) {
            if (typeof item==='string') photos.push(item);
            else if (item?.kind==='jpg') photos.push(item.alt);
            else break;
          }
          return {...post,photos};
        }
        // Keep old string captions without inventing a digest. A current
        // reader gets all original indices, never clip bytes on a feed read.
        return {...post,photos:labels.map(m=>typeof m==='string'?m:m.alt),
          media:labels.map(m=>typeof m==='string'?null:m)};
      };
      return reply({signedIn:Boolean(user),me:me || null,author,focus:focus ? entry(focus) : null,posts:result.results.slice(0,25).map(entry),more});
    }
    if (request.method !== 'POST') return fail('Use GET or POST.',405);
    if (request.headers.get('origin') !== url.origin || request.headers.get('content-type') !== 'application/json')
      return fail('Please use the website to post.',403);
    if (!principal) return fail('Sign in first.',401);
    // Four encoded attachments plus text and descriptions. Count streamed bytes
    // as well as the declared length, including when the length is unavailable.
    const limit = 1250000;
    if (Number(request.headers.get('content-length')) > limit) return fail('File is too large.',413);
    const reader=request.body?.getReader(), decoder=new TextDecoder();
    if (!reader) return fail('Missing submission.');
    let size=0, raw='';
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>limit) {
        await reader.cancel();
        return fail('File is too large.',413);
      }
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
    let data;
    try { data = JSON.parse(raw); } catch { return fail('Invalid submission.'); }
    if (!data || typeof data !== 'object') return fail('Invalid submission.');
    const {action,id} = data;
    if (size>72000 && (action!=='publish' || !data.photos?.length)) return fail('File is too large.',413);
    if (action === 'profile') {
      const {name,about,portrait} = data;
      if (typeof name !== 'string' || !/^[a-z0-9]{2,24}$/.test(name) ||
          typeof about !== 'string' || [...about].length > 160) return fail('Use 2–24 lowercase letters or digits and up to 160 characters for your bio.');
      if (portrait !== null && (typeof portrait !== 'string' || portrait.length > 65536 ||
          (portrait && (!/^\/9j\/[a-zA-Z0-9+/]{12,}={0,2}$/.test(portrait) || portrait.length%4 !== 0 ||
           !atob(portrait).endsWith('\xff\xd9'))))) return fail('Use a smaller JPEG portrait.');
      if (me && me.name !== name) return fail('The profile name stays with this sign-in.');
      const result = me ? await run('UPDATE hunters SET about=?,portrait=coalesce(?,portrait),revision=revision+1 WHERE id=? AND principal=?',about.trim(),portrait,viewer,principal)
        : await run('INSERT OR IGNORE INTO hunters(principal,name,about,portrait) VALUES(?,?,?,?)',principal,name,about.trim(),portrait || '');
      if (!result.meta.changes) return fail('That name is already in use. Choose another.',409);
      const saved = me || await first('SELECT id FROM hunters WHERE principal=?',principal);
      if (!saved) return fail('Profile unavailable.',409);
      return reply({ok:true,viewer:saved.id});
    }
    if (!me) return fail('Create your profile first.',409);
    if (action === 'export') {
      if (id!==viewer || !Number.isSafeInteger(data.after) || data.after<0)
        return fail('Refresh your profile first.',409);
      // One post at a time keeps even four-photo rows within worker limits.
      const note=await first('SELECT id,body,board,parent,stamp,photos,photo_labels FROM notes WHERE author=? AND id>? AND removed=0 ORDER BY id LIMIT 1',viewer,data.after);
      if (note) {
        note.photos=JSON.parse(note.photos);
        note.photo_labels=JSON.parse(note.photo_labels);
      }
      const result={note};
      if (!data.after) {
        result.profile=await first('SELECT name,about,portrait FROM hunters WHERE id=? AND principal=?',viewer,principal);
        if (!result.profile) return fail('Profile unavailable.',409);
        result.following=(await sql('SELECT name FROM hunters JOIN flock ON hunters.id=flock.author WHERE follower=? ORDER BY name',viewer).all()).results.map(row=>row.name);
        result.reactions=(await sql('SELECT note,action FROM marks JOIN notes ON notes.id=marks.note WHERE hunter=? AND removed=0 ORDER BY note,action',viewer).all()).results;
      }
      return reply(result);
    }
    if (action === 'erase') {
      if (id!==viewer || data.confirm!==me.name) return fail('Type your current website name to confirm.',409);
      // D1 batch commits all changes together. Never reuse the numeric author
      // id, so old thread references cannot become a new member's history.
      const marker='removed-'+crypto.randomUUID();
      const [changed]=await db.batch([
        sql("UPDATE hunters SET principal=?,name=?,about='',portrait='',revision=revision+1 WHERE id=? AND principal=?",marker,marker,viewer,principal),
        sql('DELETE FROM marks WHERE hunter=? OR note IN (SELECT id FROM notes WHERE author=?)',viewer,viewer),
        sql('DELETE FROM flock WHERE follower=? OR author=?',viewer,viewer),
        sql("UPDATE notes SET removed=1,body='',photos='[]',photo_labels='[]',request='removed-'||id,stamp=0,board='',parent=NULL WHERE author=?",viewer)
      ]);
      return changed.meta.changes ? reply({ok:true}) : fail('Profile unavailable.',409);
    }
    if (action === 'publish') {
      const {body,parent,board,ticket,photos=[]} = data;
      if (!Array.isArray(photos) || photos.length>4) return fail('Media budget exceeded.');
      if (typeof body !== 'string' || (!body.trim() && !photos.length) || [...body].length>420 || /[\u0000\ud800-\udfff]/u.test(body) ||
          !boards.has(board) || typeof ticket !== 'string' || !/^[a-f0-9-]{36}$/.test(ticket)) return fail('Add an image or write up to 420 characters in a valid board.');
      const images=[], labels=[];
      let total=0;
      for (const photo of photos) {
        if (typeof photo?.alt!=='string' || [...photo.alt].length>240 || /[\u0000\ud800-\udfff]/u.test(photo.alt))
          return fail('Use up to 240 characters per image description.');
        try {
          // Never take a claimed digest, MIME type, caption markup, duration,
          // dimensions or storage cost from the browser as authority.
          const alt=photo.alt.trim();
          if (photo.kind===undefined || photo.kind==='jpg') {
            const encoded=journalPhoto(photo.data);
            if (!encoded) return fail('Use a photo prepared by the website. Choose another image and try again.');
            const bytes=clips.bytes(encoded);
            images.push(encoded);
            labels.push({version:1,kind:'jpg',alt,bytes:bytes.length,cid:await clips.cid(bytes)});
          } else {
            const canonical=await clips.prepare(photo.kind,clips.bytes(photo.data));
            images.push(canonical.data);
            labels.push({...canonical.label,alt});
          }
          total+=labels.at(-1).bytes;
          if(total>clips.budget)return fail('Media budget exceeded.',413);
        } catch { return fail('Invalid media.'); }
      }
      if (parent !== null && (!positive(parent) || !await first('SELECT id FROM notes WHERE id=? AND board=? AND removed=0',parent,board))) return fail('That conversation is unavailable.',409);
      const now=Date.now();
      const result=await run('INSERT OR IGNORE INTO notes(author,body,board,parent,stamp,request,photos,photo_labels) SELECT ?,?,?,?,?,?,?,? '+
        'WHERE EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?) AND (SELECT count(*) FROM notes WHERE author=? AND stamp>?) < 12',viewer,body.trim(),board,parent,now,ticket,
        JSON.stringify(images),JSON.stringify(labels),viewer,principal,viewer,now-60000);
      if (!result.meta.changes && !await first('SELECT id FROM notes WHERE author=? AND request=?',viewer,ticket)) return fail('Wait a minute before posting again.',429);
      return reply({ok:true});
    }
    if (!positive(id)) return fail('Unknown entry.');
    if (action === 'remove') {
      const result = await run("UPDATE notes SET body='',photos='[]',photo_labels='[]',removed=1 WHERE id=? AND author=? AND removed=0",id,viewer);
      return result.meta.changes ? reply({ok:true}) : fail('Post unavailable.',404);
    }
    if (typeof data.on !== 'boolean') return fail('Missing choice.');
    if (action === 'follow' && id !== viewer) {
      if (data.on) await run('INSERT OR IGNORE INTO flock SELECT ?,id FROM hunters WHERE id=? AND name NOT LIKE \'removed-%\' AND EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?)',viewer,id,viewer,principal);
      else await run('DELETE FROM flock WHERE follower=? AND author=?',viewer,id);
    } else if (action === 'like' || action === 'recaw') {
      if (data.on) await run('INSERT OR IGNORE INTO marks SELECT ?,id,? FROM notes WHERE id=? AND removed=0 AND EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?)',viewer,action,id,viewer,principal);
      else await run('DELETE FROM marks WHERE hunter=? AND note=? AND action=?',viewer,id,action);
    } else return fail('Unknown action.');
    return reply({ok:true});
  } catch {
    return fail('The Journal could not complete this request. Please refresh and try again.',503);
  }
}
