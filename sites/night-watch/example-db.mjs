// Test adapter for the two website Workers. A new memory-only database per test.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

export function exampleDB(root,site='tech') {
  assert(['tech','codes'].includes(site));
  const conn=new DatabaseSync(':memory:');
  conn.exec('PRAGMA foreign_keys=ON');
  if (site==='tech') for (const name of readdirSync(join(root,'drizzle')).sort()) {
    assert(/^\d+_[a-z_]+\.sql$/.test(name));
    conn.exec(readFileSync(join(root,'drizzle',name),'utf8'));
  }
  return {conn,DB:exampleBinding(conn)};
}

// Also used with new disposable SQLite connections in the Journal race tests.
// Opening and closing a database remains the caller's responsibility.
export function exampleBinding(conn) {
  return {
    prepare(sql) {
      // node:sqlite handles numbered placeholders differently from D1.
      let last=0;
      const order=[];
      const text=sql.replace(/\?(\d*)/g,(_,n)=>{
        const num=n?Number(n):last+1;
        order.push(num-1);
        last=Math.max(num,last);
        return '?';
      });
      const prepared=conn.prepare(text);
      return {bind(...args) {
        assert.equal(args.length,last);
        const values=order.map(i=>args[i]);
        return {
          first:async()=>prepared.get(...values)??null,
          all:async()=>({results:prepared.all(...values)}),
          run:async()=>({meta:prepared.run(...values)})
        };
      }};
    },
    async batch(items) {
      conn.exec('BEGIN');
      try {
        const result=[];
        for (const item of items) result.push(await item.run());
        conn.exec('COMMIT');
        return result;
      } catch (e) {conn.exec('ROLLBACK');throw e;}
    }
  };
}
