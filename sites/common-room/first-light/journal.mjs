// Source transformation for the public alpha. The caller verifies the input digest.
// Leave the private Journal headers, sign-in boundary and existing D1 schema intact.
export function updateJournal(api) {
  function before(start, end, replacement) {
    const i=api.indexOf(start), j=api.indexOf(end, i+start.length);
    if (i<0 || j<0 || api.indexOf(start,i+1)!==-1) throw new Error('Unexpected Journal source near ' + start);
    api=api.slice(0,i)+replacement+api.slice(j);
  }
  before('  const positive = n =>', '  const boards =', `  const positive = n => Number.isSafeInteger(n) && n > 0;
  // Alpha storage policy, per website profile. The stored representation includes
  // base64, brackets, descriptions and CIDs. No charge for a pair of empty arrays.
  const maxMediaBytes = 16 * 1024 * 1024;
  const occupied = '(SELECT COALESCE(sum(length(CAST(photos AS BLOB)) + length(CAST(photo_labels AS BLOB))),0) '+
    "FROM notes WHERE author=? AND removed=0 AND photos<>'[]')";
  function jpeg(data, cid) {
    // Look up the live row and check its content BEFORE considering validators.
    // An old browser copy can never validate a removed portrait or image.
    const tag = '"' + cid + '"';
    const h = {...headers,'Content-Type':'image/jpeg','Content-Disposition':'inline',
      'Content-Security-Policy':"default-src 'none'; sandbox",
      'Cache-Control':'private, no-cache, max-age=0, must-revalidate', ETag:tag};
    const tags=(request.headers.get('If-None-Match') || '').split(',');
    if (tags.some(t => ['*',tag,'W/'+tag].includes(t.trim()))) return new Response(null,{status:304,headers:h});
    return new Response(data,{headers:{...h,'Content-Length':String(data.byteLength)}});
  }
`);
  before("      if (typeof meta!=='string' && (meta?.version!==1", "    if (url.pathname.startsWith('/api/portrait/'))", `      const digest=await clips.cid(data);
      if (typeof meta!=='string' && (meta?.version!==1 || meta.bytes!==data.length || meta.cid!==digest))
        return fail('Media unavailable.',404);
      if (picture) return jpeg(data,digest);
      // Clips still require deliberate retrieval and client-side checks.
      return new Response(data, {headers:{...headers,
        'Content-Type':'application/octet-stream','Content-Disposition':'attachment',
        'Content-Length':String(data.length),
        'Content-Security-Policy':"default-src 'none'; sandbox"}});
    }
`);
  before("      return new Response(bytes, {headers:{...headers,'Content-Type':'image/jpeg'", "    if (url.pathname !== '/api/flock')", `      return jpeg(bytes,await clips.cid(bytes));
    }
`);
  before('      if (parent !== null && (!positive(parent)', "    if (!positive(id)) return fail('Unknown entry.');", `      if (parent !== null && !positive(parent)) return fail('That conversation is unavailable.',409);
      const now=Date.now(), encoded=JSON.stringify(images), descriptions=JSON.stringify(labels);
      const utf8=new TextEncoder();
      const added=images.length ? utf8.encode(encoded).byteLength + utf8.encode(descriptions).byteLength : 0;
      const available=maxMediaBytes-added;
      const conversation='EXISTS(SELECT 1 FROM notes WHERE id=? AND board=? AND removed=0)';
      // One SQLite statement serializes the admission decision with the write.
      // Don't scan stored images on a text submission, even for legacy profiles
      // over the limit. Removal and erasure release space without a counter.
      const result=await run('INSERT OR IGNORE INTO notes(author,body,board,parent,stamp,request,photos,photo_labels) SELECT ?,?,?,?,?,?,?,? '+
        'WHERE EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?) '+
        'AND (SELECT count(*) FROM notes WHERE author=? AND stamp>?) < 12 '+
        'AND (? IS NULL OR '+conversation+')'+(added?' AND '+occupied+'<=?':''),
        viewer,body.trim(),board,parent,now,ticket,encoded,descriptions,viewer,principal,viewer,now-60000,
        parent,parent,board,...(added?[viewer,available]:[]));
      if (result.meta.changes) return reply({ok:true});
      // Repeating the same completed request is harmless even at either limit.
      // Reusing its ticket with different content must not look like a success.
      const prior=await first('SELECT removed=0 AND body=? AND board=? AND parent IS ? AND photos=? AND photo_labels=? AS same '+
        'FROM notes WHERE author=? AND request=?',body.trim(),board,parent,encoded,descriptions,viewer,ticket);
      if (prior) return prior.same ? reply({ok:true}) : fail('Post changed. Refresh and try again.',409);
      if (!await first('SELECT 1 FROM hunters WHERE id=? AND principal=?',viewer,principal)) return fail('Refresh your profile first.',409);
      if (parent!==null && !(await first('SELECT '+conversation+' AS active',parent,board)).active)
        return fail('That conversation is unavailable.',409);
      if (added && (await first('SELECT '+occupied+' AS used',viewer)).used>available)
        return fail('Profile media budget exceeded.',413);
      return fail('Wait a minute before posting again.',429);
    }
`);
  before('      const result = await run("UPDATE notes SET body=', "    if (typeof data.on !== 'boolean')", `      const [result]=await db.batch([
        sql("UPDATE notes SET body='',photos='[]',photo_labels='[]',removed=1 WHERE id=? AND author=? AND removed=0 "+
          'AND EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?)',id,viewer,viewer,principal),
        sql('DELETE FROM marks WHERE note=? AND EXISTS(SELECT 1 FROM notes WHERE id=? AND author=? AND removed=1) '+
          'AND EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?)',id,id,viewer,viewer,principal)
      ]);
      return result.meta.changes ? reply({ok:true}) : fail('Post unavailable.',404);
    }
`);
  before("      if (data.on) await run('INSERT OR IGNORE INTO marks", "    } else return fail('Unknown action.');", `      if (data.on) {
        const marked=await run('INSERT OR IGNORE INTO marks SELECT ?,id,? FROM notes WHERE id=? AND removed=0 AND author<>? '+
          'AND EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?)',viewer,action,id,viewer,viewer,principal);
        if (!marked.meta.changes) {
          const post=await first('SELECT author FROM notes WHERE id=? AND removed=0',id);
          if (!post) return fail('Post unavailable.',404);
          if (post.author===viewer) return fail('You cannot react to your own post.',409);
          if (!await first('SELECT 1 FROM marks WHERE hunter=? AND note=? AND action=?',viewer,id,action))
            return fail('Post unavailable.',409);
        }
      } else await run('DELETE FROM marks WHERE hunter=? AND note=? AND action=?',viewer,id,action);
`);
  return api;
}
