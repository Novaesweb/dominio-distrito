import { useGameStore } from '../src/store/useGameStore';
import {
  computeBusLineRoadPath,
  evaluateCityInfrastructure,
  inspectNetworkAtTile,
} from '../src/engine/infrastructureEngine';

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function run() {
  // Stub browser globals for Node verification
  if (typeof globalThis.window === 'undefined') {
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      },
      innerWidth: 1440,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      setInterval: globalThis.setInterval,
      clearInterval: globalThis.clearInterval,
    };
  }

  const store = useGameStore;
  store.getState().resetCity('Teste Urbano Avançado', 'green_plains', 36);

  // Encontra área plana livre de água/árvores no setor central (12..23)
  let baseX = 14;
  let baseY = 14;
  const st0 = store.getState();
  outer: for (let y = 12; y <= 17; y++) {
    for (let x = 12; x <= 17; x++) {
      let allOk = true;
      for (let dy = 0; dy < 7; dy++) {
        for (let dx = 0; dx < 8; dx++) {
          const t = st0.tiles[(y + dy) * st0.mapSize + (x + dx)];
          if (!t || t.terrain === 'water' || t.buildingUid) allOk = false;
        }
      }
      if (allOk) {
        baseX = x;
        baseY = y;
        break outer;
      }
    }
  }

  // 1. PROGRESSÃO DE NECESSIDADE EM CIMA DA CASA (mesmo no Modo Livre padrão!)
  store.getState().selectBuildingToBuild('pop_vila');
  assert(store.getState().placeBuilding(baseX, baseY + 1), 'Posicionar casa popular');
  const houseUid = store.getState().tiles[(baseY + 1) * store.getState().mapSize + baseX].buildingUid!;
  assert(houseUid, 'Casa posicionada tem UID');
  assert(store.getState().showBuildingAlerts === true, 'Avisos flutuantes ativados por padrão');
  assert(
    store.getState().infraSim.reports[houseUid]?.mostUrgentNeed === 'road',
    'Casa sem rua deve exibir mostUrgentNeed === "road" ("Precisa de Rua")'
  );

  // Coloca rua de terra conectada na frente da casa -> deve mudar automaticamente para "power"!
  store.getState().placeRoadPath(
    [
      { x: baseX, y: baseY + 2 },
      { x: baseX + 1, y: baseY + 2 },
      { x: baseX + 2, y: baseY + 2 },
      { x: baseX + 3, y: baseY + 2 },
    ],
    'road_dirt'
  );
  assert(
    store.getState().infraSim.reports[houseUid]?.mostUrgentNeed === 'power',
    `Após colocar rua, deve mudar para "power" (got: ${store.getState().infraSim.reports[houseUid]?.mostUrgentNeed})`
  );

  // Helper para concluir obra inicial de instalações recém-colocadas durante o teste
  const finishAllWorks = () => {
    const cur = store.getState();
    const nextB = { ...cur.buildings };
    for (const [uid, b] of Object.entries(nextB)) {
      if (b.upgradeDurationMs) {
        nextB[uid] = {
          ...b,
          upgradeStartedAt: null,
          upgradeDurationMs: null,
          upgradeTargetLevel: null,
          workElapsedMs: null,
          workMode: null,
        };
      }
    }
    store.setState({ buildings: nextB });
    store.getState().recomputeInfra();
  };

  // 2. ENERGIA SOLAR + CLIMA + POSTES -> deve mudar para "water"!
  store.getState().selectBuildingToBuild('infra_solar');
  assert(store.getState().placeBuilding(baseX + 3, baseY), 'Posicionar Usina Solar');
  finishAllWorks();
  store.getState().setActiveInfraTool('power_pole');
  store.getState().applyInfraPath([
    { x: baseX + 3, y: baseY },
    { x: baseX + 3, y: baseY + 1 },
    { x: baseX + 3, y: baseY + 2 },
    { x: baseX + 2, y: baseY + 2 },
    { x: baseX + 1, y: baseY + 2 },
    { x: baseX, y: baseY + 2 },
  ]);
  assert(
    store.getState().infraSim.reports[houseUid]?.mostUrgentNeed === 'water',
    `Após conectar energia, deve mudar para "water" (got: ${store.getState().infraSim.reports[houseUid]?.mostUrgentNeed})`
  );

  // Redes independentes de água, esgoto e fibra.
  store.getState().selectBuildingToBuild('infra_water');
  assert(store.getState().placeBuilding(baseX + 5, baseY), 'Posicionar Estação de Água');
  finishAllWorks();
  store.setState({ cityLevel: 50 }); // Todos os tipos de rede desbloqueados
  store.getState().setActiveInfraTool('utility_trench');
  assert(store.getState().activeInfraTool === null, 'Vala conjunta permanece desativada');
  const route = [
    { x: baseX + 5, y: baseY },
    { x: baseX + 5, y: baseY + 1 },
    { x: baseX + 5, y: baseY + 2 },
    { x: baseX + 4, y: baseY + 2 },
    { x: baseX + 3, y: baseY + 2 },
    { x: baseX + 2, y: baseY + 2 },
    { x: baseX + 1, y: baseY + 2 },
    { x: baseX, y: baseY + 2 },
  ];
  for (const tool of ['water_pipe', 'sewage_pipe', 'internet_fiber'] as const) {
    store.getState().setActiveInfraTool(tool);
    assert(store.getState().applyInfraPath(route) >= 5, tool + ' instalou segmentos');
  }
  const kCheck = `${baseX},${baseY + 2}`;
  assert(store.getState().utilityNetworks.water[kCheck] === true, 'Rede instalou tubulação azul de água');
  assert(store.getState().utilityNetworks.sewage[kCheck] === true, 'Rede instalou tubulação roxa de esgoto');
  assert(store.getState().utilityNetworks.internet[kCheck] === 'fiber', 'Rede instalou fibra óptica laranja');
  assert(
    store.getState().infraSim.reports[houseUid]?.mostUrgentNeed === null,
    `Após rua+energia+água, casa Nív. 1 deve zerar alerta urgente (got: ${store.getState().infraSim.reports[houseUid]?.mostUrgentNeed})`
  );

  // 4. INSPETOR DE SEGMENTO
  const powerInspect = inspectNetworkAtTile(
    baseX,
    baseY + 2,
    'power',
    store.getState().utilityNetworks,
    store.getState().infraSim
  );
  assert(powerInspect && powerInspect.energized && powerInspect.capacity > 0, 'Inspetor de energia ativo');
  assert(powerInspect!.producerNames.length >= 1, 'Inspetor lista nome da usina produtora');
  const waterInspect = inspectNetworkAtTile(
    baseX,
    baseY + 2,
    'water',
    store.getState().utilityNetworks,
    store.getState().infraSim
  );
  assert(waterInspect && waterInspect.energized && waterInspect.connectedBuildings >= 1, 'Inspetor de água ativo');

  // 5. PROMOVER VIA (road_upgrade sem demolir) + TRÂNSITO
  const roadKey = `${baseX},${baseY + 2}`;
  const dirtCap = store.getState().infraSim.roadCongestionByKey[roadKey]?.capacity ?? 0;
  assert(dirtCap === 12, `Capacidade da estrada de terra deve ser 12 (got: ${dirtCap})`);
  assert(store.getState().upgradeRoadAt(baseX, baseY + 2), 'Promover terra -> rural');
  assert(store.getState().upgradeRoadAt(baseX, baseY + 2), 'Promover rural -> residencial');
  assert(store.getState().upgradeRoadAt(baseX, baseY + 2), 'Promover residencial -> rua asfaltada');
  const streetCap = store.getState().infraSim.roadCongestionByKey[roadKey]?.capacity ?? 0;
  assert(streetCap === 42, `Capacidade da rua asfaltada deve ser 42 (got: ${streetCap})`);

  // 6. LINHAS DE ÔNIBUS REAIS (BFS pelas estradas)
  store.getState().selectBuildingToBuild('infra_bus_stop');
  assert(store.getState().placeBuilding(baseX, baseY + 3), 'Posicionar Terminal de Ônibus 1');
  assert(store.getState().placeBuilding(baseX + 3, baseY + 3), 'Posicionar Terminal de Ônibus 2');
  const stop1Uid = store.getState().tiles[(baseY + 3) * store.getState().mapSize + baseX].buildingUid!;
  const stop2Uid = store.getState().tiles[(baseY + 3) * store.getState().mapSize + (baseX + 3)].buildingUid!;
  const path = computeBusLineRoadPath([stop1Uid, stop2Uid], store.getState().buildings);
  assert(path.length === 4, `Rota BFS de ônibus deve ter 4 trechos (got: ${path.length})`);
  assert(store.getState().createBusLine('Expresso Centro', '#38bdf8', [stop1Uid, stop2Uid]), 'Criar linha de ônibus');
  assert(store.getState().busLines.length === 1, 'Linha de ônibus salva no store');

  // 7. CLIMA INTEGRADO À INFRAESTRUTURA + POLUIÇÃO & VALORIZAÇÃO DO SOLO
  const sunnyPower = store.getState().infraSim.power.produced;
  const sunnyWater = store.getState().infraSim.water.produced;
  store.getState().setWeather('rain');
  const rainPower = store.getState().infraSim.power.produced;
  const rainWater = store.getState().infraSim.water.produced;
  assert(rainPower < sunnyPower, `Chuva reduz solar (${rainPower} < ${sunnyPower})`);
  assert(rainWater > sunnyWater, `Chuva aumenta água (${rainWater} > ${sunnyWater})`);

  store.getState().setWeather('sunny');
  store.getState().selectBuildingToBuild('infra_landfill');
  assert(store.getState().placeBuilding(baseX + 5, baseY + 4), 'Posicionar Aterro Sanitário');
  finishAllWorks();
  const pollNearLandfill = store.getState().infraSim.tilePollution[`${baseX + 5},${baseY + 4}`] ?? 0;
  assert(pollNearLandfill >= 20, `Aterro gera poluição local (got: ${pollNearLandfill})`);
  const valNearLandfill = store.getState().infraSim.tileLandValue[`${baseX + 5},${baseY + 4}`] ?? 100;
  assert(valNearLandfill < 35, `Poluição reduz valor do solo (got: ${valNearLandfill})`);

  // 8. HISTÓRICO DIÁRIO DA CIDADE
  store.getState().setSpeed(1);
  for (let i = 0; i < 50; i++) {
    store.getState().advanceSimulation();
  }
  assert(store.getState().cityHistory.length >= 1, `Histórico diário gravado (len=${store.getState().cityHistory.length})`);

  // Validação direta da assinatura do motor
  const directSim = evaluateCityInfrastructure(
    store.getState().tiles,
    store.getState().buildings,
    store.getState().utilityNetworks,
    store.getState().mapSize,
    true,
    'partly_cloudy',
    store.getState().busLines
  );
  assert(directSim.weatherModifiers.windMult === 1.2, 'Clima ventania aplica +20% Eólica');

  console.log('ALL_8_ADVANCED_URBAN_SYSTEMS_PASSED', {
    sunnyPower,
    rainPower,
    sunnyWater,
    rainWater,
    pollNearLandfill,
    valNearLandfill,
    busRouteLen: path.length,
    historyPoints: store.getState().cityHistory.length,
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
