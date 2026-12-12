// Local ciphertext only. The caller checks current NFT ownership before release.
// Pagination uses insertion order so clock changes cannot skip or repeat rows.
import { DatabaseSync } from 'node:sqlite';
import { closeSync, lstatSync, mkdirSync, openSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const hash=value=>typeof value==='string' && /^0x[0-9a-f]{64}$/.test(value);
const walletSignature=value=>typeof value==='string' && /^0x[0-9a-fA-F]{130}$/.test(value);
const username=value=>typeof value==='string' && /^[a-z0-9]{1,1024}$/.test(value);
const positive=value=>Number.isSafeInteger(value) && value>0;

function validPacket(packet,limit=16384) {
  return typeof packet==='string' && packet.length>0 && packet.length<=limit &&
    packet.isWellFormed() && !packet.includes('\0') && Buffer.byteLength(packet)<=limit;
}

function checked({id,from,to,anchor,packet}) {
  if(!hash(id) || !hash(anchor) || !username(from) || !username(to) || from===to || !validPacket(packet))
    throw Error('Invalid encrypted DM record.');
  return {id,from,to,anchor,packet};
}

function requirePrivate(path,directory) {
  const stat=lstatSync(path);
  if(directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink!==1)
    throw Error('Invalid DM storage path.');
  if(process.platform!=='win32' &&
     (stat.uid!==process.getuid() || (stat.mode & 0o077)!==0))
    throw Error('DM storage must be private to its owner.');
}

export function openDmStore(directory,namespace,deliveryCode) {
  if(!hash(namespace) || !isAbsolute(directory))throw Error('Invalid DM storage configuration.');
  const root=resolve(directory);
  mkdirSync(root,{recursive:true,mode:0o700});
  requirePrivate(root,true);
  const path=join(root,'dm-history.sqlite');
  try{closeSync(openSync(path,'wx',0o600));}
  catch(e){if(e.code!=='EEXIST')throw e;}
  requirePrivate(path,false);

  const db=new DatabaseSync(path,{timeout:3000});
  try{
    db.exec(`
      PRAGMA trusted_schema=OFF;
      PRAGMA synchronous=EXTRA;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS messages (
        cursor INTEGER PRIMARY KEY AUTOINCREMENT,
        deployment TEXT NOT NULL,
        id TEXT NOT NULL,
        sender TEXT NOT NULL,
        recipient TEXT NOT NULL,
        anchor TEXT NOT NULL,
        packet TEXT NOT NULL CHECK(length(CAST(packet AS BLOB)) BETWEEN 1 AND 16384),
        storedAt INTEGER NOT NULL CHECK(storedAt>0),
        UNIQUE(deployment,id)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS bySender ON messages(deployment,sender,cursor);
      CREATE INDEX IF NOT EXISTS byRecipient ON messages(deployment,recipient,cursor);
      CREATE TABLE IF NOT EXISTS device_backups (
        deployment TEXT NOT NULL,
        target TEXT NOT NULL,
        revision TEXT NOT NULL,
        packet TEXT NOT NULL CHECK(length(CAST(packet AS BLOB)) BETWEEN 1 AND 36864),
        PRIMARY KEY(deployment,target)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS grants (
        deployment TEXT NOT NULL,
        id TEXT NOT NULL,
        target TEXT NOT NULL,
        packet TEXT NOT NULL CHECK(length(CAST(packet AS BLOB)) BETWEEN 1 AND 16384),
        PRIMARY KEY(deployment,id,target),
        FOREIGN KEY(deployment,id) REFERENCES messages(deployment,id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS invitations (
        deployment TEXT NOT NULL,
        code TEXT NOT NULL,
        expires INTEGER NOT NULL CHECK(expires>0),
        packet TEXT NOT NULL CHECK(length(CAST(packet AS BLOB)) BETWEEN 1 AND 16384),
        PRIMARY KEY(deployment,code)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS inheritances (
        deployment TEXT NOT NULL,
        target TEXT NOT NULL,
        packet TEXT NOT NULL CHECK(length(CAST(packet AS BLOB)) BETWEEN 1 AND 409600),
        PRIMARY KEY(deployment,target)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS delivery_receipts (
        deployment TEXT NOT NULL,
        code TEXT NOT NULL,
        target TEXT NOT NULL,
        id TEXT,
        signature TEXT,
        PRIMARY KEY(deployment,code),
        UNIQUE(deployment,target),
        FOREIGN KEY(deployment,target) REFERENCES inheritances(deployment,target),
        CHECK((id IS NULL AND signature IS NULL) OR
          (id IS NOT NULL AND signature IS NOT NULL AND length(id)=66 AND length(signature)=132))
      ) STRICT;
    `);
    const insert=db.prepare(`INSERT INTO messages
      (deployment,id,sender,recipient,anchor,packet,storedAt) VALUES (?,?,?,?,?,?,?)`);
    const recordById=db.prepare(`SELECT id,sender AS "from",recipient AS "to",anchor,packet
      FROM messages WHERE deployment=? AND id=?`);
    const putGrant=db.prepare(`INSERT INTO grants(deployment,id,target,packet) VALUES (?,?,?,?)
      ON CONFLICT(deployment,id,target) DO NOTHING`);
    const findGrant=db.prepare('SELECT packet FROM grants WHERE deployment=? AND id=? AND target=?');
    const firstBackup=db.prepare('INSERT OR IGNORE INTO device_backups VALUES (?,?,?,?)');
    const nextBackup=db.prepare('UPDATE device_backups SET revision=?, packet=? WHERE deployment=? AND target=? AND revision=?');
    const findBackup=db.prepare('SELECT revision,packet FROM device_backups WHERE deployment=? AND target=?');
    const prune=db.prepare('DELETE FROM invitations WHERE deployment=? AND expires<=unixepoch()');
    const putInvitation=db.prepare(`INSERT INTO invitations(deployment,code,expires,packet) VALUES (?,?,?,?)
      ON CONFLICT(deployment,code) DO NOTHING`);
    const findInvitation=db.prepare('SELECT packet FROM invitations WHERE deployment=? AND code=?');
    const putInheritance=db.prepare(`INSERT INTO inheritances(deployment,target,packet) VALUES (?,?,?)
      ON CONFLICT(deployment,target) DO NOTHING`);
    const findInheritance=db.prepare('SELECT packet FROM inheritances WHERE deployment=? AND target=?');
    const putReceipt=db.prepare(`INSERT INTO delivery_receipts(deployment,code,target) VALUES (?,?,?)
      ON CONFLICT(deployment,code) DO NOTHING`);
    const findReceipt=db.prepare(`SELECT r.target,i.packet,r.id,r.signature
      FROM delivery_receipts r JOIN inheritances i USING(deployment,target)
      WHERE r.deployment=? AND r.code=?`);
    const confirm=db.prepare(`UPDATE delivery_receipts SET id=?,signature=?
      WHERE deployment=? AND code=? AND signature IS NULL`);
    function receipt(code){
      if(!hash(code))throw Error('Invalid DM receipt code.');
      const row=findReceipt.get(namespace,code);
      if(row && (!hash(row.target) || !validPacket(row.packet,409600) ||
         (row.id===null ? row.signature!==null : !hash(row.id) || !walletSignature(row.signature))))
        throw Error('Inconsistent DM receipt.');
      return row;
    }
    function indexDelivery(target,packet){
      const code=deliveryCode(packet);
      if(!hash(target) || !hash(code))throw Error('Invalid DM delivery index.');
      putReceipt.run(namespace,code,target);
      if(receipt(code)?.target!==target)throw Error('Conflicting DM delivery code.');
    }
    // Older v3 deliveries predate receipts. Reconstruct their codes from
    // signed parcels without needing the short-lived invitation table.
    if(deliveryCode){
      const missing=db.prepare(`SELECT i.target FROM inheritances i
        LEFT JOIN delivery_receipts r USING(deployment,target)
        WHERE i.deployment=? AND r.code IS NULL`);
      for(const {target} of missing.all(namespace))indexDelivery(target,findInheritance.get(namespace,target).packet);
    }
    const page=db.prepare(`
      SELECT * FROM messages WHERE deployment=? AND sender=? AND cursor<?
      UNION ALL
      SELECT * FROM messages WHERE deployment=? AND recipient=? AND cursor<?
      ORDER BY cursor DESC LIMIT 50`);
    return {
      backup(target,previous,id,packet){
        if(!hash(target)||!hash(previous)||!hash(id)||!validPacket(packet,36864))throw Error('Invalid snapshot.');
        const result=previous==='0x'+'0'.repeat(64)
          ?firstBackup.run(namespace,target,id,packet)
          :nextBackup.run(id,packet,namespace,target,previous);
        if(result.changes!==1)throw Error('Snapshot has changed.');
      },
      findBackup(target){
        if(!hash(target))throw Error('Invalid snapshot target.');
        const row=findBackup.get(namespace,target);
        if(row&&(!hash(row.revision)||!validPacket(row.packet,36864)))throw Error('Invalid snapshot.');
        return row;
      },
      append(record){
        if(!record || Object.keys(record).length!==5)throw Error('Unexpected DM record fields.');
        const {id,from,to,anchor,packet}=checked(record);
        return insert.run(namespace,id,from,to,anchor,packet,Date.now()).lastInsertRowid;
      },
      get(id){
        if(!hash(id))throw Error('Invalid DM record id.');
        const record=recordById.get(namespace,id);
        return record && checked(record);
      },
      // One immutable envelope per message and recipient device in an NFT epoch.
      grant(id,target,packet){
        if(!hash(id) || !hash(target) || !validPacket(packet))throw Error('Invalid DM grant.');
        putGrant.run(namespace,id,target,packet);
      },
      findGrant(id,target){
        if(!hash(id) || !hash(target))throw Error('Invalid DM grant.');
        const row=findGrant.get(namespace,id,target);
        if(row && !validPacket(row.packet))throw Error('Inconsistent DM grant.');
        return row?.packet;
      },
      invite(code,expires,packet){
        if(!hash(code) || !positive(expires) || !validPacket(packet))throw Error('Invalid DM invitation.');
        prune.run(namespace);
        putInvitation.run(namespace,code,expires,packet);
        if(findInvitation.get(namespace,code)?.packet!==packet)throw Error('Conflicting DM invitation.');
      },
      findInvitation(code){
        if(!hash(code))throw Error('Invalid DM invitation code.');
        const row=findInvitation.get(namespace,code);
        if(row && !validPacket(row.packet))throw Error('Inconsistent DM invitation.');
        return row?.packet;
      },
      // Store the whole signed set atomically. A retry may acknowledge the
      // identical parcel, but may never replace another delivery.
      deliver(target,packet){
        if(!hash(target) || !validPacket(packet,409600))throw Error('Invalid DM inheritance.');
        db.exec('BEGIN IMMEDIATE');
        try{
          putInheritance.run(namespace,target,packet);
          if(findInheritance.get(namespace,target)?.packet!==packet)throw Error('Conflicting DM inheritance.');
          if(deliveryCode)indexDelivery(target,packet);
          db.exec('COMMIT');
        }catch(error){
          db.exec('ROLLBACK');
          throw error;
        }
      },
      findInheritance(target){
        if(!hash(target))throw Error('Invalid DM inheritance target.');
        const row=findInheritance.get(namespace,target);
        if(row && !validPacket(row.packet,409600))throw Error('Inconsistent DM inheritance.');
        return row?.packet;
      },
      receipt,
      confirm(code,id,signature){
        if(!hash(code) || !hash(id) || !walletSignature(signature))throw Error('Invalid DM confirmation.');
        // The first valid signature wins even if retrying signs differently.
        confirm.run(id,signature,namespace,code);
        const row=receipt(code);
        if(row?.id!==id)throw Error('Missing or conflicting DM receipt.');
        return row.signature;
      },
      list(name,before=Number.MAX_SAFE_INTEGER){
        if(!username(name) || !positive(before))throw Error('Invalid DM page request.');
        return page.all(namespace,name,before,namespace,name,before).map(row=>{
          const {deployment,sender,recipient,cursor,storedAt}=row;
          if(deployment!==namespace || (name!==sender && name!==recipient) ||
             !positive(cursor) || cursor>=before || !positive(storedAt))
            throw Error('Inconsistent DM history.');
          const record=checked({...row,from:sender,to:recipient});
          return {...record,cursor,storedAt};
        });
      },
      close(){db.close();}
    };
  }catch(error){
    db.close();
    throw error;
  }
}
