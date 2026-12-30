// Build-time choices only. No request or user-supplied URL can change placement.
import assert from 'node:assert/strict';
import {themes} from './scenes8.mjs';
import {artShelf} from './art-library.mjs';

// Explicit list. A later collection should never become optional by accident.
export function coverPlan(args){
  if(!args.length)return [];
  assert(args.length===1 && typeof args[0]==='string' && args[0].startsWith('--on-demand='),
    'Use one --on-demand=NAME[,NAME] option');
  const names=args[0].slice('--on-demand='.length).split(',');
  assert(names.every(name=>themes.includes(name)) && new Set(names).size===names.length,
    'Expected distinct names from the pinned gallery');
  return themes.filter(name=>names.includes(name));
}

// Check the whole inventory, including artwork absent from the Worker.
// The published December base is immutable and must always be available offline.
export function checkPlacement(gallery,manifest,previous,resident,choices){
  const plain=new Set(Object.keys(previous).filter(f=>f.endsWith('.webp')));
  const all=new Set(plain),digests=new Set([...plain].map(f=>previous[f]));
  assert.equal(plain.size,829);
  assert.equal(digests.size,plain.size);
  const {names}=artShelf(gallery.groups,gallery.revision);
  const covers=Object.keys(gallery.core).length;
  assert.equal(covers,4*(themes.length-choices.length));
  assert.equal(resident.size,plain.size+covers,'Wrong number of embedded pictures');
  for(const pin of digests)assert(resident.has(pin),'Missing original illustration');
  for(const row of Object.values(manifest)){
    for(const [file,,pin] of row.members){
      assert(!all.has(file)&&!digests.has(pin),'Duplicate illustration '+file);
      all.add(file);digests.add(pin);
      const entry=names.get('/'+file);
      const local=Object.hasOwn(gallery.core,file);
      assert.equal(local,!entry,'Expected one delivery route for '+file);
      assert.equal(local,resident.has(pin),'Incorrect placement for '+file);
      if(!local){
        const backup=entry.fallback.slice(1);
        assert(plain.has(backup)||Object.hasOwn(gallery.core,backup),'Missing embedded fallback for '+file);
        assert(!names.has(entry.fallback),'Fallback requires an upstream request');
      }
    }
  }
  assert.equal(all.size,plain.size+48*themes.length);
  assert.equal(names.size+covers,48*themes.length);
}
