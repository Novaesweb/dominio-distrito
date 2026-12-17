import assert from 'node:assert/strict';
import { fold, searchRank } from '../src/data/catalogSearch.ts';
import { BUILDINGS } from '../src/data/buildings.ts';
assert.equal(fold('  ESTAÇÃO   de ÁGUA '),'estacao de agua');
const ranked = [...BUILDINGS].sort((a,b)=>searchRank(b.name,'agua',b.infraSubcategory)-searchRank(a.name,'agua',a.infraSubcategory));
assert.equal(ranked[0].id,'infra_water');
assert(searchRank('Estação de Água','agua estacao')>searchRank('Toboágua','agua'));
console.log('Busca por água OK');
