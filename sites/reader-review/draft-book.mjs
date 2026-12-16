// One effective English catalog. Contributions are offline drafts only.
// This pure function is also included verbatim in the generated review page.
export function draftBook(pack) {
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const require=(ok,message)=>{if(!ok)throw Error(message)};
  const tags=new Set(pack.languages.map(row=>row.id));
  const keys=Object.keys(pack.source);
  const placeholders=text=>(text.match(/\{[a-zA-Z]\w*\}/g)||[]).sort().join(' ');
  const quantities=text=>{
    // Consecutive Unicode decimal blocks contain complete sets of ten.
    // Compare digit groups only. Reviewers must still check punctuation.
    const numeric=text.replace(/\{[a-zA-Z]\w*\}/g,'').normalize('NFKC')
      .replace(/\p{Decimal_Number}/gu,token=>{
        const n=token.codePointAt(0);
        let base=n;
        while(base>0 && /\p{Decimal_Number}/u.test(String.fromCodePoint(base-1)))base--;
        return String((n-base)%10);
      });
    return (numeric.match(/\d+/g)||[]).join('|');
  };
  const identifiers=s=>(s.match(/0x[a-fA-F0-9]{8,}|cawmmunity\.(?:codes|tech)|Sepolia/g)||[]).sort().join('|');
  function check(key,text){
    require(typeof key==='string' && own(pack.source,key),'Unknown text ID.');
    const value=pack.source[key];
    require(typeof text==='string' && text.trim()===text && text && text.length<=1600 &&
      text.normalize('NFC')===text &&
      !/[<>{}\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}\u200b\ufeff]/u.test(text.replace(/\{[a-zA-Z]\w*\}/g,'')),
      'Use a single line of plain text without extra spaces, markup or direction controls.');
    require(placeholders(value)===placeholders(text),'Keep every field in braces, including repeats.');
    require(quantities(value)===quantities(text),'Keep the original digit groups in order. Local digits are fine.');
    require(identifiers(value)===identifiers(text),'Keep the network, domains and hexadecimal identifiers.');
    return text;
  }
  function encode(id,rows){
    require(tags.has(id),'Choose a planned language.');
    require(Array.isArray(rows) && rows.length<=keys.length,'Unexpected number of entries.');
    const notes=new Map();
    for(const row of rows){
      require(Array.isArray(row) && row.length===2 && !notes.has(row[0]),'Malformed or repeated text ID.');
      notes.set(row[0],check(row[0],row[1]));
    }
    const entries=keys.filter(k=>notes.has(k)).map(k=>[k,notes.get(k)]);
    return JSON.stringify({format:'caw-language-draft/1',candidate:pack.candidate,
      source:pack.sourceSha256,language:id,total:keys.length,publication:'HOLD',entries},null,2)+'\n';
  }
  function decode(raw){
    require(typeof raw==='string' && raw.length<=8388608,'File too large.');
    let obj;
    try{obj=JSON.parse(raw)}catch{throw Error('Select a downloaded JSON draft.')}
    require(obj?.format==='caw-language-draft/1' && obj.candidate===pack.candidate &&
      obj.source===pack.sourceSha256,'A different release or English source needs a separate review.');
    require(encode(obj.language,obj.entries)===raw,'Use the original file. Duplicate fields and edits outside the form are unsupported.');
    return obj;
  }
  function combine(id,saved,raw){
    const draft=decode(raw);
    require(draft.language===id,'Select the language of this draft first.');
    const merged=new Map(saved);
    for(const [k,v] of draft.entries){
      require(!merged.has(k)||merged.get(k)===v,'Conflicting suggestions for '+k+'. Compare both before merging.');
      merged.set(k,v);
    }
    return merged;
  }
  return {check,encode,decode,combine,keys,placeholders};
}
