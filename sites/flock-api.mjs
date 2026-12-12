// Public website only. Dispatch supplies the authenticated site visitor id.
// A web profile is independent of a wallet, an NFT and the protocol's accounting.
export async function flockAPI(request, db) {
  const url = new URL(request.url);
  const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
  const reply = (body, status = 200) => Response.json(body, {status, headers});
  const fail = (error, status = 400) => reply({error}, status);
  if (!db) return fail('The shared Journal is unavailable on this mirror.', 503);
  const sql = (text, ...args) => db.prepare(text).bind(...args);
  const first = (...args) => sql(...args).first();
  const run = (...args) => sql(...args).run();
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const boards = new Set(('feed following threads conversation compose profile workshop review crossing archive watch messages before-transfer former-owner pending-recovery shared-history inherited saved handoff-review handoff-receipt handoff-history confirmed attested archive-recovery third-owner flock flight palette custom').split(' '));
  try {
    if (url.pathname.startsWith('/api/portrait/')) {
      const id = Number(url.pathname.split('/')[3]);
      if (request.method !== 'GET' || !positive(id)) return fail('Unknown portrait.', 404);
      const profile = await first('SELECT portrait FROM hunters WHERE id=?', id);
      if (!profile?.portrait) return fail('No portrait.',404);
      const bytes = Uint8Array.from(atob(profile.portrait), c => c.charCodeAt(0));
      return new Response(bytes, {headers:{...headers,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'; sandbox"}});
    }
    if (url.pathname !== '/api/flock') return fail('Page not found.',404);
    const user = request.headers.get('oai-authenticated-user-id');
    const principal = user && Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
      new TextEncoder().encode('CAW.web.v1/' + user))), n=>n.toString(16).padStart(2,'0')).join('');
    const me = principal && await first("SELECT id,name,about,revision,portrait<>'' AS picture FROM hunters WHERE principal=?",principal);
    const viewer = me?.id || 0;
    if (request.method === 'GET') {
      const q = url.searchParams, board = q.get('board'), profile = q.get('profile');
      const parent = Number(q.get('post') || 0), cursor = Number(q.get('before') || 0);
      if ((board && !boards.has(board)) || (profile && !/^[a-z0-9]{2,24}$/.test(profile)) ||
          (cursor !== 0 && !positive(cursor)) || (parent !== 0 && !positive(parent))) return fail('Unknown selection.');
      const author = profile ? await first("SELECT h.id,name,about,revision,portrait<>'' AS picture," +
        '(SELECT count(*) FROM flock WHERE author=h.id) AS followers,'+
        '(SELECT count(*) FROM flock WHERE follower=h.id) AS following,'+
        'EXISTS(SELECT 1 FROM flock WHERE follower=? AND author=h.id) AS followed FROM hunters h WHERE name=?',viewer,profile) : null;
      const fields = "SELECT n.id,n.body,n.board,n.parent,n.stamp,n.removed,h.name,h.id AS author,h.portrait<>'' AS picture,h.revision,"+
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
      return reply({signedIn:Boolean(user),me:me || null,author,focus,posts:result.results.slice(0,25),more});
    }
    if (request.method !== 'POST') return fail('Use GET or POST.',405);
    if (request.headers.get('origin') !== url.origin || request.headers.get('content-type') !== 'application/json')
      return fail('Please use the website to post.',403);
    if (!principal) return fail('Sign in first.',401);
    if (Number(request.headers.get('content-length')) > 72000) return fail('File is too large.',413);
    const raw = await request.text();
    if (raw.length > 72000) return fail('File is too large.',413);
    let data;
    try { data = JSON.parse(raw); } catch { return fail('Invalid submission.'); }
    if (!data || typeof data !== 'object') return fail('Invalid submission.');
    const {action,id} = data;
    if (action === 'profile') {
      const {name,about,portrait} = data;
      if (typeof name !== 'string' || !/^[a-z0-9]{2,24}$/.test(name) ||
          typeof about !== 'string' || [...about].length > 160) return fail('Use 2–24 lowercase letters or digits and up to 160 characters for your bio.');
      if (portrait !== null && (typeof portrait !== 'string' || portrait.length > 65536 ||
          (portrait && (!/^\/9j\/[a-zA-Z0-9+/]{12,}={0,2}$/.test(portrait) || portrait.length%4 !== 0 ||
           !atob(portrait).endsWith('\xff\xd9'))))) return fail('Use a smaller JPEG portrait.');
      if (me && me.name !== name) return fail('The profile name stays with this sign-in.');
      const result = me ? await run('UPDATE hunters SET about=?,portrait=coalesce(?,portrait),revision=revision+1 WHERE id=?',about.trim(),portrait,viewer)
        : await run('INSERT OR IGNORE INTO hunters(principal,name,about,portrait) VALUES(?,?,?,?)',principal,name,about.trim(),portrait || '');
      return result.meta.changes ? reply({ok:true}) : fail('That name is already in use. Choose another.',409);
    }
    if (!me) return fail('Create your profile first.',409);
    if (action === 'publish') {
      const {body,parent,board,ticket} = data;
      if (typeof body !== 'string' || !body.trim() || [...body].length>420 || /[\u0000\ud800-\udfff]/u.test(body) ||
          !boards.has(board) || typeof ticket !== 'string' || !/^[a-f0-9-]{36}$/.test(ticket)) return fail('Write 1–420 characters in a valid board.');
      if (parent !== null && (!positive(parent) || !await first('SELECT id FROM notes WHERE id=? AND board=? AND removed=0',parent,board))) return fail('That conversation is unavailable.',409);
      const now=Date.now();
      const result=await run('INSERT OR IGNORE INTO notes(author,body,board,parent,stamp,request) SELECT ?,?,?,?,?,? '+
        'WHERE (SELECT count(*) FROM notes WHERE author=? AND stamp>?) < 12',viewer,body.trim(),board,parent,now,ticket,viewer,now-60000);
      if (!result.meta.changes && !await first('SELECT id FROM notes WHERE author=? AND request=?',viewer,ticket)) return fail('Wait a minute before posting again.',429);
      return reply({ok:true});
    }
    if (!positive(id)) return fail('Unknown entry.');
    if (action === 'remove') {
      const result = await run("UPDATE notes SET body='',removed=1 WHERE id=? AND author=? AND removed=0",id,viewer);
      return result.meta.changes ? reply({ok:true}) : fail('Post unavailable.',404);
    }
    if (typeof data.on !== 'boolean') return fail('Missing choice.');
    if (action === 'follow' && id !== viewer) {
      if (data.on) await run('INSERT OR IGNORE INTO flock SELECT ?,id FROM hunters WHERE id=?',viewer,id);
      else await run('DELETE FROM flock WHERE follower=? AND author=?',viewer,id);
    } else if (action === 'like' || action === 'recaw') {
      if (data.on) await run('INSERT OR IGNORE INTO marks SELECT ?,id,? FROM notes WHERE id=? AND removed=0',viewer,action,id);
      else await run('DELETE FROM marks WHERE hunter=? AND note=? AND action=?',viewer,id,action);
    } else return fail('Unknown action.');
    return reply({ok:true});
  } catch {
    return fail('The Journal could not complete this request. Please refresh and try again.',503);
  }
}
