import {lanternRules} from './rules.mjs';
// Invitations are for play only. The Journal authenticates each POST and
// supplies its own, checked actor. Never send a profile ID or the stored room.
export async function lanternDesk({first,run,viewer,principal,reply,fail},data,now=Date.now()){
  const invalid=()=>fail('Invalid table request.',400);
  const changed=()=>fail('Check the table again.',409);
  const ended=()=>reply({table:null});
  const own='(north=? OR south=?)';
  const alive='EXISTS(SELECT 1 FROM hunters WHERE id=? AND principal=?)';
  const available='NOT EXISTS(SELECT 1 FROM lantern_tables WHERE '+own+' AND expires>?)';
  const allowed=()=>[viewer,principal],mine=()=>[viewer,viewer];
  const clean=(...fields)=>{
    const keys=['action','move',...fields];
    return Object.keys(data).length===keys.length&&keys.every(k=>Object.hasOwn(data,k));
  };
  const rules=lanternRules();
  const {move,code,serial}=data;
  const codes=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{16}$/;
  const valid=typeof code==='string'&&codes.test(code);
  const speaking=move==='speak'||move==='signal';
  const reserve=['create','find','join'].includes(move);
  if(!Number.isSafeInteger(viewer)||viewer<1||!principal||Array.isArray(data)||data.action!=='lantern'||typeof move!=='string')return invalid();
  if(move==='read'||reserve){
    if(move==='join'?!valid||!clean('code'):!clean())return invalid();
  }else if(speaking){
    if(!valid||!Number.isSafeInteger(data.cursor)||data.cursor<0||
      !clean('code','cursor',move==='speak'?'text':'signal'))return invalid();
    if(move==='signal'&&!['wave','nice','cheers','gg'].includes(data.signal))return invalid();
    if(move==='speak'&&(typeof data.text!=='string'||!data.text.trim()||/[\ud800-\udfff]/u.test(data.text)||
      [...data.text].length>140||/[\u0000-\u001f\u007f-\u009f<>\u2028-\u202e\u2066-\u2069]/u.test(data.text)||
      !/[^\p{Cf}\s]/u.test(data.text)))return invalid();
  }else{
    if(!valid||!Number.isSafeInteger(serial)||serial<1||!['call','check','raise','fold','next','leave'].includes(move)||
      !clean('code','serial',...(move==='raise'?['to']:[])))return invalid();
  }
  const fetchSeat=()=>first('SELECT * FROM lantern_tables WHERE '+own+' AND expires>? AND '+alive,...mine(),now,...allowed());
  function send(row){
    if(!row)return ended();
    const seat=row.north===viewer?0:row.south===viewer?1:-1;
    if(seat<0||row.expires<=now)return ended();
    const value=JSON.parse(row.room),instance=value.game;
    const table={code:row.code,serial:row.serial,listed:!!row.listed,remaining:Math.max(0,row.expires-now),seat,
      game:instance?rules.view(instance,seat):null,ready:value.ready,
      cursor:row.chatter,messages:JSON.parse(row.messages).filter(visible).map(m=>({
        seat:m.seat,id:m.id,remaining:Math.min(180000,180000-(now-m.at)),
        ...(m.signal?{signal:m.signal}:{text:m.text})
      }))};
    return reply({table});
  }
  const visible=m=>m.at<=now&&now-m.at<180000;
  // The deadline is enforced on every read. Physical removal is opportunistic.
  // No history, list of members, scores or watch endpoint.
  if(reserve)await run('DELETE FROM lantern_tables WHERE expires<=?',now);
  const current=await fetchSeat();
  if(move==='read'){
    if(!current)await run('DELETE FROM lantern_tables WHERE '+own+' AND expires<=?',...mine(),now);
    else if(current.messages!=='[]'){
      const rows=JSON.parse(current.messages),kept=rows.filter(visible);
      if(kept.length!==rows.length){
        // Do not restore a concurrently pruned or replaced message.
        await run('UPDATE lantern_tables SET messages=? WHERE code=? AND chatter=? AND messages=? AND '+
          own+' AND expires>? AND '+alive,JSON.stringify(kept),current.code,current.chatter,current.messages,...mine(),now,...allowed());
      }
    }
    return send(current);
  }
  const span=15*60000,hard=90*60000;
  const empty=()=>({game:null,ready:[false,false]});
  if(reserve){
    if(current)return send(current);
    if(move==='join'||move==='find'){
      const pick=move==='join'?'code=? AND listed=0':'listed=1';
      const pending=await first('SELECT code FROM lantern_tables WHERE '+pick+
        ' AND south IS NULL AND north<>? AND expires>? ORDER BY opened,code LIMIT 1',
        ...(move==='join'?[code]:[]),viewer,now);
      if(pending){
        const room=empty();room.game=rules.deal();
        const winner=await run('UPDATE lantern_tables SET south=?,listed=0,room=?,serial=serial+1,expires=min(opened+?,?) '+
          'WHERE code=? AND south IS NULL AND north<>? AND expires>? AND listed=? AND '+available+' AND '+alive,
          viewer,JSON.stringify(room),hard,now+span,pending.code,viewer,now,Number(move==='find'),...mine(),now,...allowed());
        if(winner.meta.changes!==1)return changed();
        return send(await fetchSeat());
      }
      if(move==='join')return changed();
    }
    const id=Array.from({length:16},()=> '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[rules.random(32)]).join('');
    // Serialize simultaneous Find requests. A second request must take the
    // first free seat or retry, never create two disconnected waiting tables.
    const listed=Number(move==='find');
    const added=await run('INSERT OR IGNORE INTO lantern_tables(code,north,south,listed,serial,opened,expires,room) '+
      'SELECT ?,?,NULL,?,1,?,?,? WHERE '+available+' AND '+alive+
      ' AND (SELECT count(*) FROM lantern_tables)<256'+
      (listed?' AND NOT EXISTS(SELECT 1 FROM lantern_tables WHERE listed=1 AND south IS NULL AND expires>?)':''),
      id,viewer,listed,now,now+span,JSON.stringify(empty()),...mine(),now,...allowed(),...(listed?[now]:[]));
    if(added.meta.changes!==1)return changed();
    return send(await fetchSeat());
  }
  if(!current)return ended();
  if(current.code!==code)return changed();
  if(speaking){
    // Chat has its own compare-and-swap counter. A greeting cannot cancel a
    // turn, extend a deadline or carry into the next table. No free HTML.
    const seat=current.north===viewer?0:1;
    const since=seat?'said_s':'said_n';
    if(!current.south||current.chatter!==data.cursor||current[since]>now-2500)return changed();
    const messages=JSON.parse(current.messages).filter(visible).slice(-7);
    messages.push({seat,at:now,id:data.cursor+1,...(move==='speak'?{text:data.text.trim()}:{signal:data.signal})});
    const result=await run('UPDATE lantern_tables SET messages=?,chatter=chatter+1,'+since+'=? WHERE code=? AND chatter=? AND messages=? AND '+
      own+' AND expires>? AND '+alive,JSON.stringify(messages),now,code,data.cursor,current.messages,...mine(),now,...allowed());
    if(result.meta.changes!==1)return changed();
    return send(await fetchSeat());
  }
  if(current.serial!==serial)return changed();
  const match='code=? AND serial=? AND '+own+' AND expires>? AND '+alive;
  const args=[code,serial,...mine(),now,...allowed()];
  if(move==='leave'){
    const done=await run('DELETE FROM lantern_tables WHERE '+match,...args);
    return done.meta.changes===1?ended():changed();
  }
  const position=current.north===viewer?0:1;
  const room=JSON.parse(current.room),game=room.game;
  if(!game)return changed();
  if(move==='next'){
    if(!game.result||room.ready[position])return changed();
    room.ready[position]=true;
    if(room.ready.every(Boolean)){
      room.game=rules.deal(game.stack.includes(0)?null:game);
      room.ready=[false,false];
    }
  }else{
    try{rules.act(game,position,move,data.to)}catch{return changed()}
  }
  const until=Math.min(current.opened+hard,now+span);
  const saved=await run('UPDATE lantern_tables SET room=?,serial=serial+1,expires=? WHERE '+match,
    JSON.stringify(room),until,...args);
  if(saved.meta.changes!==1)return changed();
  return send({...current,serial:serial+1,room:JSON.stringify(room),expires:until});
}
