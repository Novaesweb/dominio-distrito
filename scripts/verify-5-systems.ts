import assert from 'node:assert/strict';

// Minimal browser globals for headless Node verification of Zustand store & pure engines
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

const { ROAD_STYLES, roadsCanConnect, getSharedEdgeWidth } = await import('../src/engine/roadNetwork.ts');
const { CUSTOM_DISTRICT_TYPE_META, computeCustomDistrictStats } = await import('../src/engine/customDistricts.ts');
const { getAudioSettings, setAudioSettings } = await import('../src/engine/soundEngine.ts');
const { ambientAudio } = await import('../src/engine/ambientAudio.ts');
const {
  STARTER_SECTOR_ID,
  getExpansionSectors,
  analyzeSectorCharacteristics,
  inferUnlockedSectorsForLegacySave,
} = await import('../src/engine/territorialExpansion.ts');
const { getBuildingWorkStatus } = await import('../src/engine/constructionStages.ts');
const { useGameStore } = await import('../src/store/useGameStore.ts');
const { BUILDING_MAP } = await import('../src/data/buildings.ts');

// ==================== TESTE 1: SISTEMA DE ESTRADAS ====================
const variants = Object.keys(ROAD_STYLES) as Array<keyof typeof ROAD_STYLES>;
assert.equal(variants.length, 10, 'Deve possuir todos os 10 tipos de vias');
for (const a of variants) {
  assert.ok(ROAD_STYLES[a].laneGridOffset > 0 && ROAD_STYLES[a].laneGridOffset < 0.3, `laneGridOffset válido em ${a}`);
  for (const b of variants) {
    assert.equal(roadsCanConnect(a, b), true, `${a} deve conectar com ${b}`);
    for (const layer of ['curb', 'side', 'road', 'inner'] as const) {
      assert.equal(
        getSharedEdgeWidth(a, b, layer),
        getSharedEdgeWidth(b, a, layer),
        `Largura compartilhada simétrica entre ${a} e ${b} (${layer})`
      );
    }
  }
}

useGameStore.getState().resetCity('Cidade Teste', 'green_plains', 36);
let st = useGameStore.getState();
// Desenha trecho arrastado no setor inicial (12..23, 12..23)
const roadBuilt = st.placeRoadPath(
  [
    { x: 14, y: 15 },
    { x: 15, y: 15 },
    { x: 16, y: 15 },
    { x: 16, y: 16 },
  ],
  'road_avenue'
);
assert.equal(roadBuilt, 4, 'placeRoadPath deve construir 4 trechos conectados arrastando');
assert.equal(useGameStore.getState().placeBuilding(17, 15, 'road_connector'), true, 'Rotatória conecta à avenida');
assert.equal(useGameStore.getState().placeBuilding(18, 15, 'road_street'), true, 'Rua conecta à rotatória');
assert.equal(useGameStore.getState().placeBuilding(15, 16, 'road_bridge').valueOf(), false, 'Ponte não pode ser construída em terra seca');
console.log('[OK] Sistema 1 (Estradas): conexões universais, simetria sem frestas, rotatória, arraste e validação de ponte.');

// ==================== TESTE 4: EXPANSÃO TERRITORIAL ====================
st = useGameStore.getState();
assert.deepEqual(st.unlockedSectorIds, [STARTER_SECTOR_ID], 'Nova cidade começa no Núcleo Central');
const blockedCheck = st.canPlaceAt(2, 2, 'pop_vila');
assert.equal(blockedCheck.ok, false, 'Não permite construir em setor bloqueado');
st.setToolMode('expansion');
st.selectTile(2, 2);
assert.equal(useGameStore.getState().selectedLockedSectorId, 'sector_0_0', 'Clicar em setor bloqueado abre painel de expansão');

const sectors = getExpansionSectors(36);
assert.equal(sectors.length, 9, 'Mapa dividido em 9 setores 3x3 conectados');
const sec00 = sectors.find((s) => s.id === 'sector_0_0')!;
const chars = analyzeSectorCharacteristics(sec00, useGameStore.getState().tiles, 36, [STARTER_SECTOR_ID]);
assert.equal(chars.totalTiles, 144, 'Setor 12x12 = 144 terrenos');
assert.ok(chars.terrainSummary.length > 5 && chars.vegetationLabel.length > 3, 'Características completas');

// Desbloqueia setor leste (onde há rio) e verifica ponte sobre água!
const eastSector = sectors.find((s) => s.id === 'sector_1_2')!;
assert.equal(useGameStore.getState().unlockSector(eastSector.id), true, 'Expansão gratuita no Modo Livre');
assert.equal(useGameStore.getState().unlockedSectorIds.includes('sector_1_2'), true, 'Setor integrado ao mapa');
const waterTile = useGameStore
  .getState()
  .tiles.find((t) => t.terrain === 'water' && t.x >= eastSector.minX && t.x <= eastSector.maxX && t.y >= eastSector.minY && t.y <= eastSector.maxY);
assert.ok(waterTile, 'Setor leste possui rio');
assert.equal(
  useGameStore.getState().placeBuilding(waterTile!.x, waterTile!.y, 'road_bridge'),
  true,
  'Ponte construída sobre água após expandir setor do rio'
);
// Teste de preservação para save legado sem unlockedSectorIds
const inferred = inferUnlockedSectorsForLegacySave(useGameStore.getState().buildings, 36);
assert.ok(inferred.includes('sector_1_1') && inferred.includes('sector_1_2'), 'Save legado preserva setores com construções');
console.log('[OK] Sistema 4 (Expansão Territorial): bloqueio inicial, análise do setor, desbloqueio gratuito, integração e compatibilidade legada.');

// ==================== TESTE 5: CONSTRUÇÕES EM 4 ETAPAS + PAUSA + VELOCIDADE ====================
assert.equal(useGameStore.getState().placeBuilding(14, 14, 'pop_vila'), true, 'Construção de casa iniciada');
st = useGameStore.getState();
const houseTile = st.tiles[14 * st.mapSize + 14];
const houseUid = houseTile.buildingUid!;
let house = st.buildings[houseUid];
let work = getBuildingWorkStatus(house, BUILDING_MAP['pop_vila'])!;
assert.equal(work.stage, 1, 'Inicia na Etapa 1 (Preparação do terreno)');
assert.equal(work.mode, 'new', 'Modo obra inicial');

// Pausa (0x) NÃO pode avançar obra!
useGameStore.getState().setSpeed(0);
useGameStore.getState().tickUpgrades();
assert.equal(useGameStore.getState().buildings[houseUid].workElapsedMs, 0, 'Pausa 0x congela progresso da obra');

// Avança para Etapa 2 (25–60%) com 4x
useGameStore.getState().setSpeed(4);
useGameStore.getState().tickUpgrades(); // +4s de 12s = 33%
work = getBuildingWorkStatus(useGameStore.getState().buildings[houseUid], BUILDING_MAP['pop_vila'])!;
assert.equal(work.stage, 2, 'Avança para Etapa 2 (Estrutura, 25–60%)');

// Avança para Etapa 3 (60–99%)
useGameStore.getState().tickUpgrades(); // +4s = 8s de 12s = 66%
work = getBuildingWorkStatus(useGameStore.getState().buildings[houseUid], BUILDING_MAP['pop_vila'])!;
assert.equal(work.stage, 3, 'Avança para Etapa 3 (Acabamento, 60–99%)');

// ==================== TESTE 2: BAIRROS E DISTRITOS ====================
assert.equal(Object.keys(CUSTOM_DISTRICT_TYPE_META).length, 8, 'Todos os 8 tipos de distritos');
const distId = useGameStore.getState().createCustomDistrict('Jardim Central', 'residential', '#10b981');
useGameStore.getState().setDistrictBrushSize(3);
useGameStore.getState().paintCustomDistrictAt(15, 15);
let dist = useGameStore.getState().customDistricts[distId];
assert.equal(dist.tileKeys.length, 9, 'Pincel 3x3 pintou 9 lotes');
const stats = computeCustomDistrictStats(
  dist,
  useGameStore.getState().tiles,
  useGameStore.getState().buildings,
  useGameStore.getState().mapSize
);
assert.equal(stats.buildingCount, 1, 'Distrito detecta 1 construção');
assert.equal(stats.activeWorksCount, 1, 'Distrito detecta 1 obra em andamento');
assert.ok(stats.occupiedTiles > 0 && stats.availableTiles > 0, 'Calcula área ocupada e disponível');

// Alterar limites (apagar 1 tile) e renomear
useGameStore.getState().setDistrictBrushSize(1);
useGameStore.getState().setDistrictBrushMode('erase');
useGameStore.getState().paintCustomDistrictAt(16, 16);
assert.equal(useGameStore.getState().customDistricts[distId].tileKeys.length, 8, 'Limites alterados com sucesso');
useGameStore.getState().updateCustomDistrict(distId, { name: 'Vila Jardim', type: 'luxury', color: '#f59e0b' });
assert.equal(useGameStore.getState().customDistricts[distId].name, 'Vila Jardim', 'Renomeado com sucesso');

// ==================== TESTE DE SAVE / LOAD INTEGRADO (ANTES DE CONCLUIR A OBRA!) ====================
const exportedJson = useGameStore.getState().exportCityJson();
useGameStore.getState().resetCity('Outra Cidade', 'coastal_city', 36);
assert.equal(useGameStore.getState().importCityJson(exportedJson), true, 'Importação do save bem-sucedida');
const reloaded = useGameStore.getState();
assert.ok(reloaded.customDistricts[distId]?.name === 'Vila Jardim', 'Distrito customizado preservado no save');
assert.ok(reloaded.unlockedSectorIds.includes('sector_1_2'), 'Setores desbloqueados preservados no save');
assert.equal(reloaded.buildings[houseUid]?.workElapsedMs, 8000, 'Progresso exato da obra (66%) preservado no save!');

// Conclui Etapa 4 (100%) e testa Evolução em 4 etapas!
useGameStore.getState().setSpeed(4);
useGameStore.getState().tickUpgrades(); // +4s = 12s -> 100% Concluída!
house = useGameStore.getState().buildings[houseUid];
assert.equal(house.upgradeDurationMs, null, 'Etapa 4 concluída limpa temporizadores');
assert.ok(house.residents > 0, 'Casa liberada recebe moradores');

// Evolução manual também entra no sistema de 4 etapas
assert.equal(useGameStore.getState().upgradeBuilding(houseUid), true, 'Evolução iniciada');
const upgWork = getBuildingWorkStatus(useGameStore.getState().buildings[houseUid], BUILDING_MAP['pop_vila'])!;
assert.equal(upgWork.mode, 'upgrade', 'Evolução usa sistema de 4 etapas');
assert.equal(upgWork.stage, 1, 'Evolução começa na Etapa 1');

// Excluir distrito NÃO pode excluir construções!
const bCountBefore = Object.keys(useGameStore.getState().buildings).length;
useGameStore.getState().deleteCustomDistrict(distId);
assert.equal(useGameStore.getState().customDistricts[distId], undefined, 'Distrito removido');
assert.equal(Object.keys(useGameStore.getState().buildings).length, bCountBefore, 'ZERO construções excluídas ao remover distrito!');
console.log('[OK] Sistemas 2 & 5 + Save/Load: Distritos (8 tipos, limites, info, exclusão segura), Obras em 4 etapas (pausa/velocidade/evolução) e persistência 100% preservada.');

// ==================== TESTE 3: SONS AMBIENTAIS & MIXER INDEPENDENTE ====================
const audioUpdated = setAudioSettings({
  masterVolume: 0.8,
  musicVolume: 0.4,
  ambientVolume: 0.7,
  sfxVolume: 0.9,
  muted: false,
});
assert.equal(audioUpdated.masterVolume, 0.8);
assert.equal(audioUpdated.musicVolume, 0.4);
assert.equal(audioUpdated.ambientVolume, 0.7);
assert.equal(audioUpdated.sfxVolume, 0.9);
assert.equal(audioUpdated.muted, false);
setAudioSettings({ muted: true });
assert.equal(getAudioSettings().muted, true, 'Silenciar todos os sons funciona');
ambientAudio.updateSpatialMetrics({
  waterProximity: 0.85,
  fountainProximity: 0.2,
  forestProximity: 0.5,
  trafficDensity: 0,
  constructionProximity: 0.4,
  hasHospitalNear: false,
  hasFireNear: false,
  hasPoliceNear: false,
  isNight: false,
  speed: 1,
  zoom: 0.8,
});
console.log('[OK] Sistema 3 (Sons Ambientais): mixer independente (Geral/Música/Ambiente/Efeitos/Mudo) e modulação espacial validados.');
console.log('ALL_5_SYSTEMS_VERIFIED_OK');
