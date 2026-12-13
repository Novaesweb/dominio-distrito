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
const { computeDistrictInfraSummary } = await import('../src/engine/infrastructureEngine.ts');

function finishAllConstructions() {
  useGameStore.getState().setSpeed(8);
  for (let i = 0; i < 45; i++) {
    useGameStore.getState().tickUpgrades();
  }
  useGameStore.getState().setSpeed(1);
}

useGameStore.getState().resetCity('Infra Teste', 'green_plains', 36);
useGameStore.getState().setUrbanNeedsEnabled(true);

// 1. Casa popular sem rua -> deve acusar falta de acesso viário (mostUrgentNeed === 'road')
assert.equal(useGameStore.getState().placeBuilding(15, 15, 'pop_vila'), true);
finishAllConstructions();
const houseUid = useGameStore.getState().tiles[15 * 36 + 15].buildingUid!;
let rep = useGameStore.getState().infraSim.reports[houseUid];
assert.equal(rep.roadConnected, false, 'Sem rua ainda');
assert.equal(rep.mostUrgentNeed, 'road', 'Necessidade mais urgente deve ser rua');
assert.equal(rep.maxPopulation, 4, 'Casa popular configurável = 4 moradores');

// 2. Rua isolada de 1 tile NÃO deve contar como conectada à cidade!
assert.equal(useGameStore.getState().placeBuilding(15, 16, 'road_street'), true);
rep = useGameStore.getState().infraSim.reports[houseUid];
assert.equal(rep.roadConnected, false, 'Rua isolada de 1 tile não conta como rede conectada');

// 3. Conectar 2º trecho de rua -> aviso de rua desaparece e passa para energia!
assert.equal(useGameStore.getState().placeBuilding(16, 16, 'road_street'), true);
assert.equal(useGameStore.getState().placeBuilding(17, 16, 'road_street'), true);
assert.equal(useGameStore.getState().placeBuilding(18, 16, 'road_street'), true);
assert.equal(useGameStore.getState().placeBuilding(19, 16, 'road_street'), true);
rep = useGameStore.getState().infraSim.reports[houseUid];
assert.equal(rep.roadConnected, true, 'Conectada à malha viária');
assert.equal(rep.mostUrgentNeed, 'power', 'Próxima necessidade urgente: energia');
console.log('[OK] Etapas 1–2: Necessidades progressivas e malha viária (rejeita rua isolada).');

// 4. Rede elétrica: postes desconectados NÃO fornecem energia!
useGameStore.getState().setActiveInfraTool('power_pole');
useGameStore.getState().applyInfraPath([{ x: 15, y: 16 }, { x: 16, y: 16 }]);
assert.equal(useGameStore.getState().infraSim.power.disconnectedNetworks, 1, 'Rede elétrica isolada detectada');
assert.equal(useGameStore.getState().infraSim.reports[houseUid].powerNetworkId, null, 'Sem fonte ativa');

// Construir Usina Eólica (1x1) em (18, 15) e ligar com postes!
assert.equal(useGameStore.getState().placeBuilding(18, 15, 'infra_wind'), true);
finishAllConstructions();
useGameStore.getState().setActiveInfraTool('power_pole');
useGameStore.getState().applyInfraPath([{ x: 17, y: 16 }, { x: 18, y: 16 }]);
rep = useGameStore.getState().infraSim.reports[houseUid];
assert.notEqual(rep.powerNetworkId, null, 'Casa energizada pela usina conectada');
assert.equal(rep.mostUrgentNeed, 'water', 'Próxima necessidade urgente: água');
console.log('[OK] Etapa 3: Rede elétrica por componente conectado + desconexão validada.');

// 5. Água subterrânea: Estação de Água longe NÃO abastece sem cano azul!
assert.equal(useGameStore.getState().placeBuilding(20, 15, 'infra_water'), true);
finishAllConstructions();
assert.equal(useGameStore.getState().infraSim.reports[houseUid].waterNetworkId, null, 'Sem cano azul = sem água');

// Arrastar tubulação azul sob a rua ligando (20,15) -> (15,16)
useGameStore.getState().setActiveInfraTool('water_pipe');
useGameStore.getState().applyInfraPath([
  { x: 20, y: 16 },
  { x: 19, y: 16 },
  { x: 18, y: 16 },
  { x: 17, y: 16 },
  { x: 16, y: 16 },
  { x: 15, y: 16 },
]);
rep = useGameStore.getState().infraSim.reports[houseUid];
assert.notEqual(rep.waterNetworkId, null, 'Casa abastecida via tubulação azul sob a rua');
assert.equal(rep.mostUrgentNeed, null, 'Todas as necessidades básicas de Nív. 1 atendidas!');
console.log('[OK] Etapa 4: Tubulação subterrânea de água (azul) sob estradas validada.');

// 6. Evolução Nív. 1 -> 2 BLOQUEADA enquanto faltar Esgoto/Lixo!
assert.equal(useGameStore.getState().upgradeBuilding(houseUid), false, 'Bloqueia evolução Nív. 2 sem esgoto/lixo');

// 7. Esgoto independente (roxo) no MESMO corredor (15..20, 16) + ETE + Ecoponto!
assert.equal(useGameStore.getState().placeBuilding(20, 17, 'infra_sanitation'), true);
assert.equal(useGameStore.getState().placeBuilding(17, 17, 'infra_ecoponto'), true);
finishAllConstructions();
useGameStore.getState().setActiveInfraTool('sewage_pipe');
useGameStore.getState().applyInfraPath([
  { x: 20, y: 16 },
  { x: 19, y: 16 },
  { x: 18, y: 16 },
  { x: 17, y: 16 },
  { x: 16, y: 16 },
  { x: 15, y: 16 },
]);
assert.notEqual(useGameStore.getState().infraSim.reports[houseUid].sewageNetworkId, null, 'Esgoto roxo independente conectado');
assert.ok(useGameStore.getState().infraSim.waste.activeTrucksTarget >= 1, 'Caminhão de lixo ativo');
assert.equal(useGameStore.getState().upgradeBuilding(houseUid), true, 'Evolução Nív. 2 liberada com esgoto + lixo!');
finishAllConstructions();
assert.equal(useGameStore.getState().buildings[houseUid].level, 2, 'Casa evoluiu para Nív. 2!');
console.log('[OK] Etapas 5–10: Esgoto independente, coleta de lixo, evolução progressiva validados.');

// 8. Internet (antena + fibra), Ocupação progressiva e Integração com Distritos
useGameStore.getState().setActiveInfraTool('internet_antenna');
useGameStore.getState().applyInfraPath([{ x: 16, y: 14 }]);
assert.equal(useGameStore.getState().infraSim.reports[houseUid].internetConnected, true, 'Internet por antena ativa');

// Ocupação populacional progressiva
useGameStore.getState().advanceSimulation();
useGameStore.getState().advanceSimulation();
assert.ok(useGameStore.getState().buildings[houseUid].residents > 0, 'Ocupação numérica progressiva ativa');

// Integração com Distritos
const did = useGameStore.getState().createCustomDistrict('Centro Infra', 'residential', '#10b981');
useGameStore.getState().setDistrictBrushSize(3);
useGameStore.getState().paintCustomDistrictAt(15, 15);
const dInfra = computeDistrictInfraSummary(
  useGameStore.getState().customDistricts[did],
  useGameStore.getState().infraSim,
  useGameStore.getState().tiles,
  useGameStore.getState().buildings,
  36
);
assert.ok(dInfra.powerConsumption > 0 && dInfra.waterConsumption > 0 && dInfra.internetCoveragePct === 100, 'Resumo de infraestrutura do distrito real');

// 9. Salvamento e recarga preservando TODAS as 4 redes + configuração de necessidades urbanas
const savedJson = useGameStore.getState().exportCityJson();
useGameStore.getState().resetCity('Limpa', 'green_plains', 36);
assert.equal(useGameStore.getState().importCityJson(savedJson), true, 'Importação concluída');
const reloaded = useGameStore.getState();
assert.equal(reloaded.urbanNeedsEnabled, true, 'Configuração urbanNeedsEnabled preservada');
assert.ok(Object.keys(reloaded.utilityNetworks.water).length === 6, 'Rede de água preservada');
assert.ok(Object.keys(reloaded.utilityNetworks.sewage).length === 6, 'Rede de esgoto preservada');
assert.ok(Object.keys(reloaded.utilityNetworks.power).length >= 4, 'Rede elétrica preservada');
assert.ok(Object.keys(reloaded.utilityNetworks.internet).length >= 1, 'Rede de internet preservada');
assert.notEqual(reloaded.infraSim.reports[houseUid]?.waterNetworkId, null, 'Conexões reconstruídas automaticamente ao carregar!');

// 10. Modo Livre desativando necessidades urbanas -> evolução imediata sem bloqueios!
useGameStore.getState().setUrbanNeedsEnabled(false);
assert.equal(useGameStore.getState().upgradeBuilding(houseUid), true, 'Modo Livre permite evolução sem restrições');
console.log('[OK] Etapas 11–14: Internet, ocupação populacional, integração com Distritos, Modo Livre e salvamento 100% validados!');
console.log('ALL_INFRASTRUCTURE_TESTS_PASSED');
