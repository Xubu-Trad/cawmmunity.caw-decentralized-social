// All filenames come from these closed lists at build time, never from URLs.
// Short topic names are the current Board destinations. Order is stable.
export const originals = ['vale','xubu','shiba','eileen','ryoshi'];
export const main = ['cipher','gilgamesh','king','enkidu','dream','hunter','punk'];
export const collection = [
  ['herring','Red Herring'], ['arcade','Midnight Arcade'], ['rail','Last Train'],
  ['orbit','Lunar Relay'], ['tide','Low Tide']
];
export const themes = [...originals,...main,...collection.map(([key])=>key)];
export const topics = [
  'feed','following','threads','conversation','compose','profile',
  'workshop','review','crossing','archive','watch',
  'messages','before-transfer','former-owner','pending-recovery','shared-history','inherited','saved',
  'handoff-review','handoff-receipt','handoff-history','confirmed','attested','archive-recovery','third-owner',
  'flock','flight','palette','custom'
];
export const chapters = ['threads','wallet','messages','transfer','forum'].map(name=>'chapter-'+name);
export const leaves = ['following','threads','profile','post','general','samples','thread','receiver'].map(name=>'journal-'+name);
export const locations = ['tech','codes','journal','boards',...topics,...chapters,'bridge-tech','bridge-codes',...leaves];

// This pure function is also the browser's file selector. Unknown topics
// cannot affect a path, protocol, query, fragment or filename.
export function artwork(theme,section) {
  if(!themes.includes(theme))theme='vale';
  const old=originals.includes(theme);
  if (section==='tech'||section==='codes') {
    if(theme==='ryoshi')return section==='codes'?'ryoshi-desk':'ryoshi-lake';
    return section+'-'+theme;
  }
  if (section==='boards') {
    if (!old)return 'boards-'+theme;
    if (theme==='ryoshi')return 'ryoshi-shrine';
    if (theme==='vale')return 'scene-vale10';
    return 'boards-'+theme;
  }
  const index=[...topics,...chapters,'bridge-tech','bridge-codes'].indexOf(section);
  if(index>=0)return 'plate-'+theme+'-'+String(index+1).padStart(2,'0');
  const page=leaves.indexOf(section);
  if(page>=0)return 'leaf-'+theme+'-'+(page+1);
  return old?'leaf-'+theme+'-9':'journal-'+theme;
}
export function catalog(){
  const data={themes,originals,topics,chapters,leaves};
  // Prefix the chapter list inside the closure because paintDirectory
  // already has a map called chapters.
  return '(function(){const '+Object.entries(data).map(([key,value])=>key+'='+JSON.stringify(value)).join(',')+';\nreturn '+artwork.toString()+';\n})()';
}
