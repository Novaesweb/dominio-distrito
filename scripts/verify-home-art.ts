import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { BUILDINGS } from '../src/data/buildings.ts';
import { homeLights } from '../src/data/homeLights.ts';

const paths = new Set<string>();
for (const def of BUILDINGS.filter(b => b.category === 'residential')) {
  assert(def.spritePath,def.id);
  if (def.levelSprites?.length) assert.equal(def.levelSprites[0],def.spritePath,def.id);
  for (const path of [def.spritePath,...def.levelSprites??[]]) {
    assert(existsSync('public'+path),path);
    assert(homeLights[path]?.length,path);
    assert(homeLights[path].every(([x,y])=>x>=0 && x<144 && y>=0),path);
    paths.add(path);
  }
}
console.log('Fachadas verificadas:',paths.size);
