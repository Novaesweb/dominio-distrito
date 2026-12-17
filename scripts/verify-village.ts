import assert from 'node:assert/strict';

const memStorage = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>).localStorage = {
  getItem: (k: string) => memStorage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memStorage.set(k, String(v));
  },
  removeItem: (k: string) => {
    memStorage.delete(k);
  },
  clear: () => memStorage.clear(),
};
(globalThis as unknown as Record<string, unknown>).window = {
  innerWidth: 1440,
  innerHeight: 900,
  devicePixelRatio: 1,
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  setInterval: () => 0,
  clearInterval: () => {},
};

const { useGameStore } = await import('../src/store/useGameStore.ts');

for (const mode of ['free','survival'] as const) {
  useGameStore.getState().resetCity('Teste Vila','tropical_island',240,true,mode);
  for(let i=0;i<12;i++) useGameStore.getState().advanceSimulation();
  const st=useGameStore.getState();
  const village=Object.values(st.buildings).filter(b=>b.uid.startsWith('starter_'));
  const homes = village.filter(b => b.residents > 0);
  assert.equal(homes.length,10);
  assert.equal(new Set(homes.map(b=>b.defId)).size,10);
  for(const id of ['infra_solar','infra_water','infra_sanitation','infra_waste_company','shop_bakery','shop_cafe']) {
    assert(village.some(b=>b.defId===id && (b.workers??0)>0),id);
  }
  for(const b of village) {
    assert(!st.infraSim.reports[b.uid]?.mostUrgentNeed, b.defId);
    assert.equal(st.tiles[b.y*240+b.x].buildingUid,b.uid);
  }
  assert.equal(Object.keys(st.utilityNetworks.water).length,31);
  console.log(mode, 'Vila inicial OK após 12 ciclos');
}
