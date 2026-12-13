import { BUILDING_MAP, BUILDINGS } from '../src/data/buildings';
import {
  LEVEL_REWARD_TABLE,
  STARTING_ECONOMIC_BALANCE,
  applyCityXpGain,
  getBuildingPrice,
  getBuildingRequiredLevel,
  getBuildingUpgradePrice,
  getTitleForLevel,
  getXpRequiredForNextLevel,
} from '../src/data/economyCatalog';
import { useGameStore } from '../src/store/useGameStore';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function run() {
  const storageMap = new Map<string, string>();
  if (typeof globalThis.window === 'undefined') {
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => storageMap.set(k, v),
        removeItem: (k: string) => storageMap.delete(k),
      },
      innerWidth: 1440,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      setInterval: globalThis.setInterval,
      clearInterval: globalThis.clearInterval,
    };
  }

  // 1. FÓRMULA OFICIAL DE XP & TÍTULOS (SEÇÕES 11, 12, 14)
  assert(getXpRequiredForNextLevel(1) === 100, 'Lv1->2 deve ser 100 XP');
  assert(getXpRequiredForNextLevel(2) === 303, 'Lv2->3 deve ser 303 XP');
  assert(getXpRequiredForNextLevel(5) === 1313, 'Lv5->6 deve ser 1.313 XP');
  assert(getXpRequiredForNextLevel(10) === 3981, 'Lv10->11 deve ser 3.981 XP');
  assert(getXpRequiredForNextLevel(20) === 12068, 'Lv20->21 deve ser 12.068 XP');
  assert(getTitleForLevel(1) === 'Prefeito iniciante', 'Título Nv 1');
  assert(getTitleForLevel(5) === 'Administrador urbano', 'Título Nv 5');
  assert(getTitleForLevel(10) === 'Gestor municipal', 'Título Nv 10');
  assert(getTitleForLevel(50) === 'Lenda dos Distritos', 'Título Nv 50');

  // Excedente de XP preservado + recompensas únicas
  const prog = applyCityXpGain(1, 0, 450, []);
  // 100 (Lv1->2) + 303 (Lv2->3) = 403 -> sobram 47 XP no Nível 3 + recompensa $5.000
  assert(prog.level === 3 && prog.xp === 47, `Excedente XP preservado (got L${prog.level} XP=${prog.xp})`);
  assert(prog.totalRewardCredits === LEVEL_REWARD_TABLE[3], 'Recompensa Nv 3 = $5.000');

  // 2. TODAS AS CONSTRUÇÕES DO CATÁLOGO TÊM PREÇO CENTRALIZADO E EVOLUÇÃO EXATA
  for (const def of BUILDINGS) {
    assert(getBuildingPrice(def) > 0, `Preço > 0 para ${def.id}`);
    assert(getBuildingRequiredLevel(def) >= 1, `Nível >= 1 para ${def.id}`);
  }
  const popVila = BUILDING_MAP['pop_vila'];
  assert(getBuildingPrice(popVila) === 6_000, 'Casa popular = $6.000');
  assert(getBuildingUpgradePrice(popVila, 1) === 3_500, 'Casa popular Nv1->2 = $3.500');
  assert(getBuildingUpgradePrice(popVila, 2) === 6_000, 'Casa popular Nv2->3 = $6.000');
  assert(getBuildingUpgradePrice(popVila, 3) === 10_000, 'Casa popular Nv3->4 = $10.000');
  assert(getBuildingUpgradePrice(popVila, 4) === 18_000, 'Casa popular Nv4->5 = $18.000');

  // 3. MODO LIVRE INTACTO: GRATUITO, SEM BLOQUEIO, SEM XP ECONÔMICA E REEMBOLSO $0
  const store = useGameStore;
  store.getState().resetCity('Cidade Teste Parte 01', 'green_plains', 36);
  assert(store.getState().sandboxMode === true, 'Nova cidade inicia no Modo Livre por padrão');
  assert(store.getState().economy.money === STARTING_ECONOMIC_BALANCE, 'Saldo base preparado = $150.000');
  assert(store.getState().cityLevel === 1 && store.getState().cityXp === 0, 'Nível 1 / 0 XP');

  // Encontra área livre no setor inicial (12..23)
  let bx = 14;
  let by = 14;
  const st0 = store.getState();
  outer: for (let y = 13; y <= 19; y++) {
    for (let x = 13; x <= 19; x++) {
      let ok = true;
      for (let dy = 0; dy < 5; dy++) {
        for (let dx = 0; dx < 5; dx++) {
          const t = st0.tiles[(y + dy) * st0.mapSize + (x + dx)];
          if (!t || t.terrain === 'water' || t.buildingUid) ok = false;
        }
      }
      if (ok) {
        bx = x;
        by = y;
        break outer;
      }
    }
  }

  // No Modo Livre pode construir mansão Nível 10 de graça e não ganha XP
  store.getState().selectBuildingToBuild('man_imperial');
  assert(store.getState().placeBuilding(bx, by), 'Modo Livre constrói mansão sem bloqueio de nível');
  assert(store.getState().economy.money === STARTING_ECONOMIC_BALANCE, 'Modo Livre não desconta saldo');
  assert(store.getState().cityXp === 0, 'Modo Livre nunca concede XP econômica');

  // Ativa Modo Econômico de Teste -> demolir mansão construída de graça no Modo Livre deve reembolsar $0!
  store.getState().setEconomicTestMode(true);
  assert(store.getState().sandboxMode === false, 'Modo econômico de teste ativo');
  assert(store.getState().demolishAt(bx, by), 'Demolir mansão gratuita');
  assert(
    store.getState().economy.money === STARTING_ECONOMIC_BALANCE,
    `Construção gratuita nunca gera reembolso (saldo=${store.getState().economy.money})`
  );

  // 4. BLOQUEIO POR NÍVEL NO MODO ECONÔMICO
  assert(
    store.getState().canUnlockBuilding('med_suburbana').unlocked === false,
    'Casa padrão médio (Nv 3) bloqueada no Nv 1'
  );
  store.getState().selectBuildingToBuild('med_suburbana');
  assert(
    store.getState().placeBuilding(bx, by) === false,
    'Compra de construção bloqueada por nível é recusada e preserva saldo'
  );
  assert(store.getState().economy.money === STARTING_ECONOMIC_BALANCE, 'Saldo preservado após recusa');

  // 5. COMPRA DE CASA POPULAR ($6.000) + PATRIMÔNIO + HISTÓRICO + EVOLUÇÃO + CANCELAMENTO + REEMBOLSO 25%
  store.getState().selectBuildingToBuild('pop_vila');
  assert(store.getState().placeBuilding(bx + 1, by), 'Comprar Casa Popular ($6.000)');
  assert(
    store.getState().economy.money === STARTING_ECONOMIC_BALANCE - 6_000,
    `Saldo após casa popular = $144.000 (got ${store.getState().economy.money})`
  );
  const houseUid = store.getState().tiles[by * store.getState().mapSize + (bx + 1)].buildingUid!;
  const houseAsset = store.getState().propertyAssets[`prop_${houseUid}`];
  assert(houseAsset && houseAsset.originalPrice === 6_000 && houseAsset.status === 'free', 'Patrimônio registrado');

  // Concluir obra inicial via tickUpgrades (simula passagem de tempo) -> concede +20 XP
  const curHouse = store.getState().buildings[houseUid];
  if (curHouse.upgradeDurationMs) {
    store.setState({
      buildings: {
        ...store.getState().buildings,
        [houseUid]: { ...curHouse, workElapsedMs: curHouse.upgradeDurationMs - 500 },
      },
    });
    store.getState().tickUpgrades();
  }
  assert(store.getState().cityXp === 20, `Concluir casa concede +20 XP (got ${store.getState().cityXp})`);

  // Evoluir casa (Nv 1->2 = $3.500) -> cancelar evolução -> estorna $3.500 integral!
  assert(store.getState().upgradeBuilding(houseUid), 'Iniciar evolução Nv1->2 ($3.500)');
  assert(
    store.getState().economy.money === STARTING_ECONOMIC_BALANCE - 9_500,
    `Saldo após iniciar evolução = $140.500 (got ${store.getState().economy.money})`
  );
  assert(store.getState().cancelBuildingWork(houseUid), 'Cancelar evolução em andamento');
  assert(
    store.getState().economy.money === STARTING_ECONOMIC_BALANCE - 6_000,
    `Cancelamento estornou $3.500 (got ${store.getState().economy.money})`
  );

  // Demolir casa paga ($6.000) -> reembolso 25% = +$1.500!
  assert(store.getState().demolishAt(bx + 1, by), 'Demolir casa popular paga');
  assert(
    store.getState().economy.money === STARTING_ECONOMIC_BALANCE - 4_500,
    `Reembolso 25% ($1.500) aplicado -> $145.500 (got ${store.getState().economy.money})`
  );

  // Anti-exploração: reconstruir a mesma casa na mesma coordenada imediatamente NÃO concede XP repetida!
  const xpBeforeRebuild = store.getState().cityXp;
  store.getState().selectBuildingToBuild('pop_vila');
  assert(store.getState().placeBuilding(bx + 1, by), 'Reconstruir mesma casa no mesmo lote');
  const rebuiltUid = store.getState().tiles[by * store.getState().mapSize + (bx + 1)].buildingUid!;
  const rebuiltB = store.getState().buildings[rebuiltUid];
  if (rebuiltB.upgradeDurationMs) {
    store.setState({
      buildings: {
        ...store.getState().buildings,
        [rebuiltUid]: { ...rebuiltB, workElapsedMs: rebuiltB.upgradeDurationMs - 500 },
      },
    });
    store.getState().tickUpgrades();
  }
  assert(
    store.getState().cityXp === xpBeforeRebuild,
    `Proteção anti-exploração bloqueou farm de XP por demolição/reconstrução (${store.getState().cityXp} === ${xpBeforeRebuild})`
  );

  // 6. ESTRADAS & REDES: CUSTO LÍQUIDO AO ARRASTAR (SEÇÃO 8)
  const moneyBeforeRoad = store.getState().economy.money;
  const roadCoords = [
    { x: bx, y: by + 2 },
    { x: bx + 1, y: by + 2 },
    { x: bx + 2, y: by + 2 },
  ];
  const dirtEst = store.getState().computeRoadPathCost(roadCoords, 'road_dirt');
  assert(dirtEst.count === 3 && dirtEst.totalCost === 150, `3 estradas de terra = $150 (got ${dirtEst.totalCost})`);
  assert(store.getState().placeRoadPath(roadCoords, 'road_dirt') === 3, 'Traçar 3 estradas de terra');
  assert(store.getState().economy.money === moneyBeforeRoad - 150, 'Cobrou exatamente $150');

  // Substituir por Rua Asfaltada ($150): cobra somente a diferença líquida ($100 x 3 = $300)!
  const streetEst = store.getState().computeRoadPathCost(roadCoords, 'road_street');
  assert(streetEst.totalCost === 300, `Upgrade terra->asfalto custa diferença líquida $300 (got ${streetEst.totalCost})`);
  assert(store.getState().placeRoadPath(roadCoords, 'road_street') === 3, 'Promover 3 estradas para asfalto');
  assert(store.getState().economy.money === moneyBeforeRoad - 450, 'Cobrou diferença líquida de $300');

  // Tubulação de água ($50 x 3 = $150) e esgoto ($60 x 3 = $180)
  const moneyBeforePipes = store.getState().economy.money;
  store.getState().setActiveInfraTool('water_pipe');
  assert(store.getState().applyInfraPath(roadCoords) === 3, 'Instalar 3 tubos de água');
  store.getState().setActiveInfraTool('sewage_pipe');
  assert(store.getState().applyInfraPath(roadCoords) === 3, 'Instalar 3 tubos de esgoto');
  assert(
    store.getState().economy.money === moneyBeforePipes - 330,
    `Água ($150) + Esgoto ($180) = $330 (diff=${moneyBeforePipes - store.getState().economy.money})`
  );

  // 7. SUBIDA DE NÍVEL -> EXPANSÃO TERRITORIAL ($20.000, Nv 2) + +150 XP
  assert(store.getState().unlockSector('sector_0_1') === false, 'Expansão pequena (Nv 2) bloqueada no Nv 1');
  store.getState().grantCityXp(100, 'Teste de progressão');
  assert(store.getState().cityLevel === 2, 'Subiu para o Nível 2');
  const moneyBeforeLand = store.getState().economy.money;
  assert(store.getState().unlockSector('sector_0_1') === true, 'Comprou expansão pequena no Nv 2 ($20.000)');
  assert(
    store.getState().economy.money === moneyBeforeLand - 20_000,
    'Cobrou $20.000 pela expansão pequena'
  );
  const landAsset = Object.values(store.getState().propertyAssets).find(
    (a) => a.assetKind === 'land' && a.refId === 'sector_0_1'
  );
  assert(landAsset && landAsset.originalPrice === 20_000 && landAsset.status === 'free', 'Terreno registrado no patrimônio');

  // 8. ZERO IMPOSTOS/RECEITAS RECORRENTES NO ADVANCE SIMULATION (SEÇÃO 22)
  const moneyBeforeSim = store.getState().economy.money;
  store.getState().setSpeed(1);
  for (let i = 0; i < 10; i++) store.getState().advanceSimulation();
  assert(
    store.getState().economy.money === moneyBeforeSim,
    `Nenhuma receita/imposto recorrente alterou o saldo na Parte 01 (${store.getState().economy.money} === ${moneyBeforeSim})`
  );

  // 9. SALVAMENTO & RESTAURAÇÃO COMPLETA (EXPORT -> IMPORT)
  const exported = store.getState().exportCityJson();
  const snapBefore = {
    money: store.getState().economy.money,
    level: store.getState().cityLevel,
    xp: store.getState().cityXp,
    assetsCount: Object.keys(store.getState().propertyAssets).length,
    txCount: store.getState().financialHistory.length,
  };
  store.getState().resetCity('Outra Cidade', 'green_plains', 36);
  assert(store.getState().importCityJson(exported), 'Importar save econômico Parte 01');
  assert(store.getState().economicTestMode === true && store.getState().sandboxMode === false, 'Modo econômico preservado no save');
  assert(store.getState().economy.money === snapBefore.money, 'Saldo preservado no save');
  assert(store.getState().cityLevel === snapBefore.level && store.getState().cityXp === snapBefore.xp, 'Nível e XP preservados no save');
  assert(Object.keys(store.getState().propertyAssets).length === snapBefore.assetsCount, 'Patrimônio preservado no save');
  assert(store.getState().financialHistory.length === snapBefore.txCount, 'Histórico financeiro preservado no save');

  console.log('ECONOMY_PART_01_ALL_TESTS_PASSED', snapBefore);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
