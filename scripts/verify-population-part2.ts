import { BUILDING_MAP, BUILDINGS, getBuildingConnectionGuide, getBuildingDisplayCategory } from '../src/data/buildings';
import { INFRA_NETWORK_TOOL_CATALOG } from '../src/data/infrastructureConfig';
import {
  getResidentialCapacityForLevel,
  getStaffCapacityForLevel,
} from '../src/data/populationConfig';
import { distributePopulationGroups } from '../src/engine/populationEngine';
import { useGameStore } from '../src/store/useGameStore';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function setupBrowserPolyfills(): void {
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
}

/** Limpa água no interior do setor inicial para criar um tabuleiro determinístico de testes */
function clearDryPlot(x0: number, y0: number, w: number, h: number): void {
  const st = useGameStore.getState();
  const tiles = st.tiles.map((t) => {
    if (t.x >= x0 && t.x < x0 + w && t.y >= y0 && t.y < y0 + h) {
      return {
        ...t,
        terrain: 'grass' as const,
        elevation: 0,
        hasNaturalTree: false,
        buildingUid: undefined,
        buildingOrigin: false,
        waterPipe: false,
        sewagePipe: false,
        powerLine: false,
        fiberLine: false,
      };
    }
    return t;
  });
  useGameStore.setState({ tiles, buildings: {} });
  useGameStore.getState().recomputeInfra();
}

/** Finaliza obras de construção inicial ('new') instantaneamente nos testes */
function finishNewConstructions(): void {
  const st = useGameStore.getState();
  const next = { ...st.buildings };
  let changed = false;
  for (const [uid, b] of Object.entries(next)) {
    if (b.workMode === 'new' && b.upgradeDurationMs) {
      next[uid] = {
        ...b,
        upgradeStartedAt: null,
        upgradeDurationMs: null,
        workElapsedMs: null,
        workMode: null,
      };
      changed = true;
    }
  }
  if (changed) {
    useGameStore.setState({ buildings: next });
    useGameStore.getState().recomputeInfra();
  }
}

function placeInstant(defId: string, x: number, y: number): string {
  assert(BUILDING_MAP[defId], `ID inexistente no catálogo: ${defId}`);
  const store = useGameStore;
  store.getState().selectBuildingToBuild(defId);
  const ok = store.getState().placeBuilding(x, y);
  assert(ok, `Falha ao posicionar ${defId} em (${x},${y})`);
  finishNewConstructions();
  const st = store.getState();
  const tile = st.tiles[y * st.mapSize + x];
  assert(tile?.buildingUid, `Tile (${x},${y}) sem buildingUid após posicionar ${defId}`);
  return tile!.buildingUid!;
}

function layInfraLine(
  tool: 'power_pole' | 'water_pipe' | 'sewage_pipe',
  coords: Array<{ x: number; y: number }>
): void {
  useGameStore.getState().setActiveInfraTool(tool);
  useGameStore.getState().applyInfraPath(coords);
  useGameStore.getState().setActiveInfraTool(null);
}

function layFullUtilities(coords: Array<{ x: number; y: number }>): void {
  layInfraLine('power_pole', coords);
  layInfraLine('water_pipe', coords);
  layInfraLine('sewage_pipe', coords);
}

function tickSim(times: number): void {
  for (let i = 0; i < times; i++) {
    useGameStore.getState().advanceSimulation();
  }
}

function makeFreshCity(size = 36): void {
  const store = useGameStore;
  store.getState().resetCity('Cidade Teste Parte 02', 'green_plains', size);
  clearDryPlot(12, 12, 12, 12);
  store.getState().setUrbanNeedsEnabled(true);
  store.getState().setPopulationSimEnabled(true);
}

async function run() {
  setupBrowserPolyfills();
  const store = useGameStore;

  // =========================================================================
  // CENÁRIO 1: Casa sem infraestrutura (permanece sem moradores)
  // =========================================================================
  makeFreshCity();
  const h1 = placeInstant('pop_vila', 14, 14);
  tickSim(5);
  {
    const st = store.getState();
    const b = st.buildings[h1];
    const rep = st.popSim.buildingReports[h1];
    assert(b.residents === 0, `Cenário 1: casa sem infra deve ter 0 moradores (got ${b.residents})`);
    assert(rep.operationalState === 'no_road', `Cenário 1: estado esperado no_road (got ${rep.operationalState})`);
    assert(rep.operationalEfficiencyPct === 0, `Cenário 1: eficiência 0% (got ${rep.operationalEfficiencyPct})`);
  }
  console.log('✓ Cenário 1 passou: Casa sem infraestrutura permanece desocupada (no_road, 0%)');

  // =========================================================================
  // CENÁRIO 2: Casa totalmente abastecida (chegada gradual, não instantânea!)
  // =========================================================================
  makeFreshCity();
  // Rua contínua y=16, x=13..20
  const roadStrip = Array.from({ length: 8 }, (_, i) => ({ x: 13 + i, y: 16 }));
  for (const p of roadStrip) placeInstant('road_street', p.x, p.y);
  // Energia solar (2x2 em 13,14), Água (1x1 em 15,15), Esgoto (2x2 em 17,14)
  placeInstant('infra_solar', 13, 14);
  placeInstant('infra_water', 15, 15);
  placeInstant('infra_sanitation', 17, 14);
  // Tubulações e postes conectando as usinas ao longo da rua y=16
  layFullUtilities([
    { x: 13, y: 15 }, { x: 14, y: 15 }, { x: 15, y: 15 },
    { x: 16, y: 15 }, { x: 17, y: 15 }, { x: 18, y: 15 },
    ...roadStrip,
    { x: 19, y: 17 },
  ]);
  const h2 = placeInstant('pop_vila', 19, 17);
  {
    const b0 = store.getState().buildings[h2];
    assert(b0.residents === 0, `Cenário 2: casa nova NÃO deve nascer cheia (got ${b0.residents})`);
  }
  tickSim(3);
  assert(store.getState().buildings[h2].residents === 0, 'Aguardar mudança antes da ocupação');
  tickSim(1);
  {
    const b1 = store.getState().buildings[h2];
    assert(b1.residents > 0 && b1.residents <= 4, `Cenário 2: moradores devem chegar gradualmente após 4 ciclos (got ${b1.residents})`);
  }
  tickSim(12);
  {
    const st = store.getState();
    const b = st.buildings[h2];
    const rep = st.popSim.buildingReports[h2];
    assert(b.residents === 4, `Cenário 2: casa popular abastecida deve atingir 4 moradores (got ${b.residents})`);
    assert(rep.operationalState === 'normal_operation', `Cenário 2: estado normal_operation (got ${rep.operationalState})`);
    assert(rep.operationalEfficiencyPct === 100, `Cenário 2: eficiência 100% (got ${rep.operationalEfficiencyPct})`);
  }
  console.log('✓ Cenário 2 passou: Casa abastecida recebe moradores gradualmente até 4/4 (normal_operation)');

  // =========================================================================
  // CENÁRIO 3: Empresa sem funcionários (0 trabalhadores -> awaiting_workers, 0%)
  // =========================================================================
  makeFreshCity();
  const road3 = Array.from({ length: 8 }, (_, i) => ({ x: 13 + i, y: 16 }));
  for (const p of road3) placeInstant('road_street', p.x, p.y);
  placeInstant('infra_solar', 13, 14);
  placeInstant('infra_water', 15, 15);
  placeInstant('infra_sanitation', 17, 14);
  layFullUtilities([
    { x: 13, y: 15 }, { x: 15, y: 15 }, { x: 17, y: 15 },
    ...road3,
    { x: 19, y: 17 },
  ]);
  const shop3 = placeInstant('shop_bakery', 19, 17); // 4 funcionários necessários
  {
    const st = store.getState();
    const rep = st.popSim.buildingReports[shop3];
    assert(rep.staffCapacity === 4, `Cenário 3: padaria deve pedir 4 func. (got ${rep.staffCapacity})`);
    assert(rep.activeWorkers === 0, `Cenário 3: sem moradores = 0 func. (got ${rep.activeWorkers})`);
    assert(rep.workerEfficiencyPct === 0, `Cenário 3: workerEfficiencyPct 0%`);
    assert(rep.operationalState === 'awaiting_workers', `Cenário 3: estado awaiting_workers (got ${rep.operationalState})`);
  }
  console.log('✓ Cenário 3 passou: Empresa sem funcionários fica em awaiting_workers (0/4, 0%)');

  // =========================================================================
  // CENÁRIO 4 & 5: Empresa parcialmente ocupada e depois 100% ocupada
  // =========================================================================
  // Na mesma cidade: infra_solar(2), infra_water(2), infra_sanitation(2) = 6 vagas prioritárias
  // + shop_bakery (4 vagas).
  // Com 14 habitantes (60% = 8 aptos): 6 vão para utilidades essenciais, sobram 2/4 na padaria (50%!)
  const h4a = placeInstant('pop_vila', 13, 17);
  const h4b = placeInstant('pop_vila', 14, 17);
  const apt4 = placeInstant('apt_pequeno', 15, 17); // 2x2 em (15..16, 17..18), 24 moradores + 2 func
  {
    const st = store.getState();
    const next = {
      ...st.buildings,
      [h4a]: { ...st.buildings[h4a], residents: 4 },
      [h4b]: { ...st.buildings[h4b], residents: 2 },
      [apt4]: { ...st.buildings[apt4], residents: 8 },
    };
    useGameStore.setState({ buildings: next });
    store.getState().recomputeInfra();
    const after = store.getState();
    const rep = after.popSim.buildingReports[shop3];
    assert(after.popSim.totalPopulation === 14, `Cenário 4: pop esperada 14 (got ${after.popSim.totalPopulation})`);
    assert(after.popSim.workablePopulation === 8, `Cenário 4: 60% de 14 = 8 aptos (got ${after.popSim.workablePopulation})`);
    assert(rep.activeWorkers === 2, `Cenário 4: padaria deve receber 2/4 func. (got ${rep.activeWorkers})`);
    assert(rep.workerEfficiencyPct === 50, `Cenário 4: eficiência parcial 50% (got ${rep.workerEfficiencyPct})`);
    assert(rep.operationalState === 'partial_operation', `Cenário 4: estado partial_operation (got ${rep.operationalState})`);
  }
  console.log('✓ Cenário 4 passou: Empresa parcialmente ocupada (2/4 func., 50%, partial_operation)');

  // Agora aumenta moradores para 24 (14 aptos -> 6 utilidades + 4 padaria = 4/4 = 100%!)
  {
    const st = store.getState();
    const next = {
      ...st.buildings,
      [h4a]: { ...st.buildings[h4a], residents: 4 },
      [h4b]: { ...st.buildings[h4b], residents: 4 },
      [apt4]: { ...st.buildings[apt4], residents: 16 },
    };
    useGameStore.setState({ buildings: next });
    store.getState().recomputeInfra();
    const after = store.getState();
    const rep = after.popSim.buildingReports[shop3];
    assert(rep.activeWorkers === 4, `Cenário 5: padaria deve preencher 4/4 func. (got ${rep.activeWorkers})`);
    assert(rep.workerEfficiencyPct === 100, `Cenário 5: eficiência 100% (got ${rep.workerEfficiencyPct})`);
    assert(rep.operationalState === 'normal_operation', `Cenário 5: estado normal_operation (got ${rep.operationalState})`);
  }
  console.log('✓ Cenário 5 passou: Empresa com 100% dos funcionários (4/4, normal_operation)');

  // =========================================================================
  // CENÁRIO 6: Cidade com desemprego + distribuição 60%/25%/15% exata
  // =========================================================================
  for (const n of [0, 1, 7, 33, 100, 999, 12345]) {
    const g = distributePopulationGroups(n);
    assert(g.workable + g.youth + g.retired === n, `Soma demográfica exata para ${n}`);
  }
  {
    // Adiciona mais moradores que vagas -> desemprego real
    const st = store.getState();
    const apt6 = placeInstant('apt_luxo', 20, 14); // 2x2 cap 100, 8 func
    const st2 = store.getState();
    useGameStore.setState({
      buildings: {
        ...st2.buildings,
        [apt6]: { ...st2.buildings[apt6], residents: 100 },
      },
    });
    store.getState().recomputeInfra();
    const after = store.getState();
    const p = after.popSim;
    assert(p.workablePopulation + p.youthPopulation + p.retiredPopulation === p.totalPopulation, 'Cenário 6: soma 60/25/15 exata');
    assert(p.unemployedWorkers > 0, `Cenário 6: deve haver desempregados (got ${p.unemployedWorkers})`);
    assert(p.unemploymentRatePct > 0, `Cenário 6: taxa de desemprego > 0% (got ${p.unemploymentRatePct}%)`);
    assert(p.employedWorkers + p.unemployedWorkers === p.workablePopulation, 'Cenário 6: empregados + desempregados === aptos');
    assert(st.popSim.totalJobSlots <= p.totalJobSlots, 'Cenário 6: vagas atualizadas');
  }
  console.log('✓ Cenário 6 passou: Cidade com desemprego e distribuição 60/25/15 inteira exata');

  // =========================================================================
  // CENÁRIO 7: Cidade com excesso de vagas (prioridade de contratação respeitada!)
  // =========================================================================
  makeFreshCity();
  const road7 = Array.from({ length: 10 }, (_, i) => ({ x: 12 + i, y: 16 }));
  for (const p of road7) placeInstant('road_street', p.x, p.y);
  const solar7 = placeInstant('infra_solar', 12, 14); // prioridade 1 (2 vagas)
  const water7 = placeInstant('infra_water', 14, 15); // prioridade 1 (2 vagas, 1x1 junto à rua y=16)
  const police7 = placeInstant('service_police', 16, 14); // prioridade 3 (6 vagas)
  const mall7 = placeInstant('shop_bakery', 18, 15); // prioridade 4 (4 vagas)
  layFullUtilities([...road7, { x: 12, y: 15 }, { x: 14, y: 15 }, { x: 16, y: 15 }, { x: 18, y: 15 }]);
  const apt7 = placeInstant('apt_pequeno', 12, 17); // 12 moradores -> 7 aptos (2 solar + 2 água + 3/6 polícia + 0/4 padaria)
  useGameStore.setState((s) => ({
    buildings: { ...s.buildings, [apt7]: { ...s.buildings[apt7], residents: 12 } },
  }));
  store.getState().recomputeInfra();
  {
    const p = store.getState().popSim;
    assert(p.openJobVacancies > 0, `Cenário 7: deve haver vagas abertas (got ${p.openJobVacancies})`);
    assert(p.buildingReports[solar7].activeWorkers === 2, `Cenário 7: solar prioridade 1 deve estar 2/2 (got ${p.buildingReports[solar7].activeWorkers})`);
    assert(p.buildingReports[water7].activeWorkers === 2, `Cenário 7: água prioridade 1 deve estar 2/2 (got ${p.buildingReports[water7].activeWorkers})`);
    assert(p.buildingReports[police7].activeWorkers === 3, `Cenário 7: polícia prioridade 3 recebe os 3 restantes (got ${p.buildingReports[police7].activeWorkers})`);
    assert(p.buildingReports[mall7].activeWorkers === 0, `Cenário 7: comércio prioridade 4 aguarda (got ${p.buildingReports[mall7].activeWorkers})`);
  }
  console.log('✓ Cenário 7 passou: Excesso de vagas respeita ordem estrita de prioridade');

  // =========================================================================
  // CENÁRIO 8: Apartamento evoluindo (capacidade 24->40, func. 2->4, preserva moradores!)
  // =========================================================================
  const aptDef = BUILDING_MAP['apt_pequeno'];
  assert(getResidentialCapacityForLevel(aptDef, 1) === 24, 'Apt pequeno Nv1 = 24 mor.');
  assert(getResidentialCapacityForLevel(aptDef, 2) === 40, 'Apt pequeno Nv2 = 40 mor.');
  assert(getStaffCapacityForLevel(aptDef, 1) === 2, 'Apt pequeno Nv1 = 2 func.');
  assert(getStaffCapacityForLevel(aptDef, 2) === 4, 'Apt pequeno Nv2 = 4 func.');
  {
    // Simula evolução em andamento (preservando os 24 moradores) e conclusão no Nv 2
    useGameStore.setState((s) => ({
      buildings: {
        ...s.buildings,
        [apt7]: {
          ...s.buildings[apt7],
          residents: 24,
          workMode: 'upgrade',
          upgradeTargetLevel: 2,
          upgradeStartedAt: Date.now() - 10_000,
          upgradeDurationMs: 60_000,
        },
      },
    }));
    store.getState().recomputeInfra();
    const during = store.getState().popSim.buildingReports[apt7];
    assert(during.operationalState === 'evolving', `Cenário 8: durante obra deve estar evolving (got ${during.operationalState})`);
    assert(during.residents === 24, `Cenário 8: preserva 24 moradores durante evolução`);

    // Conclui evolução via tickUpgrades
    useGameStore.setState((s) => ({
      buildings: {
        ...s.buildings,
        [apt7]: {
          ...s.buildings[apt7],
          workElapsedMs: 65_000,
          upgradeStartedAt: Date.now() - 65_000,
          upgradeDurationMs: 60_000,
        },
      },
    }));
    store.getState().tickUpgrades();
    const after = store.getState();
    const bAfter = after.buildings[apt7];
    const repAfter = after.popSim.buildingReports[apt7];
    assert(bAfter.level === 2, `Cenário 8: apartamento evoluiu para Nv 2 (got ${bAfter.level})`);
    assert(bAfter.residents === 24, `Cenário 8: preservou 24 moradores (sem encher instantaneamente para 40)`);
    assert(repAfter.residentialCapacity === 40, `Cenário 8: capacidade Nv2 = 40 (got ${repAfter.residentialCapacity})`);
    assert(repAfter.staffCapacity === 4, `Cenário 8: funcionários Nv2 = 4 (got ${repAfter.staffCapacity})`);
  }
  console.log('✓ Cenário 8 passou: Apartamento evolui Nv1→Nv2 (24→40 mor., 2→4 func.) preservando moradores');

  // =========================================================================
  // CENÁRIO 9: Demolição de empresa libera trabalhadores e realoca automaticamente!
  // =========================================================================
  makeFreshCity();
  const road9 = Array.from({ length: 8 }, (_, i) => ({ x: 13 + i, y: 16 }));
  for (const p of road9) placeInstant('road_street', p.x, p.y);
  const shopA = placeInstant('shop_bakery', 13, 15); // 4 vagas (criado antes)
  const shopB = placeInstant('shop_bakery', 15, 15); // 4 vagas (criado depois)
  const house9 = placeInstant('pop_vila', 17, 15); // 4 mor.
  const house9b = placeInstant('med_suburbana', 18, 17); // 6 mor. -> total 10 mor. = 6 aptos
  useGameStore.setState((s) => ({
    buildings: {
      ...s.buildings,
      [house9]: { ...s.buildings[house9], residents: 4 },
      [house9b]: { ...s.buildings[house9b], residents: 6 },
    },
  }));
  store.getState().recomputeInfra();
  {
    const before = store.getState().popSim;
    assert(
      before.buildingReports[shopA].activeWorkers === 4,
      `Cenário 9: shopA com 4/4 (got ${before.buildingReports[shopA].activeWorkers}, workable=${before.workablePopulation})`
    );
    assert(
      before.buildingReports[shopB].activeWorkers === 2,
      `Cenário 9: shopB com 2/4 (got ${before.buildingReports[shopB].activeWorkers}, workable=${before.workablePopulation}, totalPop=${before.totalPopulation})`
    );
    // Demole shopA -> os 4 trabalhadores são liberados e shopB vai imediatamente para 4/4!
    store.getState().demolishAt(13, 15);
    const after = store.getState().popSim;
    assert(!after.buildingReports[shopA], `Cenário 9: shopA demolida`);
    assert(after.buildingReports[shopB].activeWorkers === 4, `Cenário 9: shopB recebeu trabalhadores liberados -> 4/4 (got ${after.buildingReports[shopB].activeWorkers})`);
  }
  console.log('✓ Cenário 9 passou: Demolição libera trabalhadores e realoca automaticamente para empresa vizinha');

  // =========================================================================
  // CENÁRIO 10: Interrupção de conexão viária corta trabalhadores da empresa desconectada
  // =========================================================================
  makeFreshCity();
  // Segmento esquerdo (x=13..15, y=16), ponte de ligação (x=16, y=16), segmento direito (x=17..19, y=16)
  for (let x = 13; x <= 19; x++) placeInstant('road_street', x, 16);
  const home10 = placeInstant('apt_pequeno', 13, 17); // lado esquerdo
  const shop10 = placeInstant('shop_bakery', 18, 15); // lado direito
  useGameStore.setState((s) => ({
    buildings: { ...s.buildings, [home10]: { ...s.buildings[home10], residents: 20 } },
  }));
  store.getState().recomputeInfra();
  assert(store.getState().popSim.buildingReports[shop10].activeWorkers === 4, 'Cenário 10: conectado = 4/4');
  // Corta o trecho intermediário (16, 16) -> dois componentes desconectados!
  store.getState().demolishAt(16, 16);
  {
    const rep = store.getState().popSim.buildingReports[shop10];
    assert(rep.activeWorkers === 0, `Cenário 10: após corte viário, empresa isolada cai para 0 func. (got ${rep.activeWorkers})`);
  }
  console.log('✓ Cenário 10 passou: Interrupção da malha viária impede contratação da empresa isolada');

  // =========================================================================
  // CENÁRIO 11: Falta de energia em serviço público zera eficiência e capacidade de atendimento
  // =========================================================================
  makeFreshCity();
  for (let x = 13; x <= 19; x++) placeInstant('road_street', x, 16);
  const hosp11 = placeInstant('service_hospital', 13, 14); // 2x2 em (13..14, 14..15) adjacente a y=16, SEM energia!
  const apt11 = placeInstant('apt_luxo', 17, 17); // 100 mor = 60 aptos -> hospital recebe 50/50 func., mas SEM energia!
  useGameStore.setState((s) => ({
    buildings: { ...s.buildings, [apt11]: { ...s.buildings[apt11], residents: 100 } },
  }));
  store.getState().recomputeInfra();
  {
    const st = store.getState();
    const rep = st.popSim.buildingReports[hosp11];
    assert(rep.operationalState === 'no_power', `Cenário 11: hospital sem energia deve estar no_power (got ${rep.operationalState})`);
    assert(rep.operationalEfficiencyPct === 0, `Cenário 11: eficiência operacional 0% sem energia (got ${rep.operationalEfficiencyPct})`);
    assert(st.infraSim.services.health.capacity === 0, `Cenário 11: capacidade de saúde sem energia = 0 (got ${st.infraSim.services.health.capacity})`);
  }
  console.log('✓ Cenário 11 passou: Serviço público sem energia fica no_power (0% eficiência e 0 atendimento)');

  // =========================================================================
  // CENÁRIO 12: Crescimento populacional + marcos de XP (pop_10, pop_100 sem duplicar!)
  // =========================================================================
  makeFreshCity();
  store.getState().setEconomicTestMode(true);
  useGameStore.setState({ cityLevel: 20, cityXp: 0, economy: { ...store.getState().economy, money: 5_000_000 } });
  const road12 = Array.from({ length: 8 }, (_, i) => ({ x: 13 + i, y: 16 }));
  for (const p of road12) placeInstant('road_street', p.x, p.y);
  placeInstant('infra_solar', 13, 14);
  placeInstant('infra_water', 15, 15);
  placeInstant('infra_sanitation', 17, 14);
  layFullUtilities([
    { x: 13, y: 15 }, { x: 15, y: 15 }, { x: 17, y: 15 },
    ...road12,
    { x: 13, y: 17 },
  ]);
  const apt12b = placeInstant('apt_luxo', 13, 17); // 100 cap
  const h12extra = placeInstant('apt_pequeno', 16, 17); // +24 cap -> 124 total
  placeInstant('office_tower', 19, 14); // 180 vagas -> pleno emprego!
  const xpBefore = store.getState().cityXp;
  useGameStore.setState((s) => ({
    buildings: {
      ...s.buildings,
      [apt12b]: { ...s.buildings[apt12b], residents: 100 },
      [h12extra]: { ...s.buildings[h12extra], residents: 24 },
    },
  }));
  store.getState().recomputeInfra();
  store.getState().advanceSimulation();
  const afterFirst = store.getState();
  assert(afterFirst.claimedPopulationMilestones.includes('pop_10'), 'Cenário 12: marco pop_10 concedido');
  assert(afterFirst.claimedPopulationMilestones.includes('pop_100'), 'Cenário 12: marco pop_100 concedido');
  const xpAfterFirst = afterFirst.cityXp;
  assert(xpAfterFirst === xpBefore + 50 + 250, `Cenário 12: XP de pop_10(50) + pop_100(250) sem duplicar (got +${xpAfterFirst - xpBefore})`);
  // Segundo tick não pode duplicar nenhum marco!
  store.getState().advanceSimulation();
  assert(store.getState().cityXp === xpAfterFirst, 'Cenário 12: marcos nunca duplicam em ticks seguintes');
  console.log('✓ Cenário 12 passou: Marcos pop_10 (+50 XP) e pop_100 (+250 XP) concedidos 1 única vez sem duplicação');

  // =========================================================================
  // CENÁRIO 13: Salvamento e carregamento preservam residentes, funcionários, flags e marcos
  // =========================================================================
  const exportedJson = store.getState().exportCityJson();
  const savedPop = store.getState().popSim.totalPopulation;
  const savedEmp = store.getState().popSim.employedWorkers;
  const savedSat = store.getState().popSim.satisfactionPct;
  const savedMilestones = [...store.getState().claimedPopulationMilestones];

  store.getState().resetCity('Outra Cidade', 'green_plains', 36);
  assert(store.getState().popSim.totalPopulation === 0, 'Reset zerou cidade temporariamente');

  const loaded = store.getState().importCityJson(exportedJson);
  assert(loaded, 'Cenário 13: importCityJson retornou true');
  {
    const st = store.getState();
    assert(st.populationSimEnabled === true, 'Cenário 13: populationSimEnabled restaurado');
    assert(st.popSim.totalPopulation === savedPop, `Cenário 13: população restaurada (${st.popSim.totalPopulation} === ${savedPop})`);
    assert(st.popSim.employedWorkers === savedEmp, `Cenário 13: empregados restaurados (${st.popSim.employedWorkers} === ${savedEmp})`);
    assert(st.popSim.satisfactionPct === savedSat, `Cenário 13: satisfação restaurada (${st.popSim.satisfactionPct} === ${savedSat})`);
    assert(
      savedMilestones.every((m) => st.claimedPopulationMilestones.includes(m)),
      'Cenário 13: marcos populacionais preservados'
    );
  }
  console.log('✓ Cenário 13 passou: Save/Load preserva moradores, funcionários, satisfação, flags e marcos');

  // =========================================================================
  // CENÁRIO 14: Performance em mapa grande (60×60 com 60+ construções)
  // =========================================================================
  store.getState().resetCity('Metrópole 60x60', 'green_plains', 60);
  // Desbloqueia todo o mapa 60x60 e limpa área seca
  useGameStore.setState((s) => ({
    unlockedSectorIds: [
      'sector_0_0', 'sector_0_1', 'sector_0_2',
      'sector_1_0', 'sector_1_1', 'sector_1_2',
      'sector_2_0', 'sector_2_1', 'sector_2_2',
    ],
    tiles: s.tiles.map((t) => ({
      ...t,
      terrain: 'grass',
      elevation: 0,
      hasNaturalTree: false,
      unlocked: true,
      buildingUid: undefined,
      buildingOrigin: false,
    })),
    buildings: {},
  }));
  store.getState().setUrbanNeedsEnabled(true);
  store.getState().setPopulationSimEnabled(true);
  // Constrói avenida horizontal de 40 tiles e 60 construções (40 casas + 20 comércios/utilidades)
  for (let x = 5; x < 45; x++) {
    placeInstant('road_street', x, 30);
  }
  for (let x = 5; x < 45; x++) {
    const uid = placeInstant('pop_vila', x, 29);
    useGameStore.setState((s) => ({
      buildings: { ...s.buildings, [uid]: { ...s.buildings[uid], residents: 4 } },
    }));
  }
  for (let i = 0; i < 20; i++) {
    placeInstant('shop_bakery', 5 + i * 2, 31);
  }
  const t0 = performance.now();
  store.getState().recomputeInfra();
  store.getState().advanceSimulation();
  const elapsedMs = performance.now() - t0;
  assert(elapsedMs < 150, `Cenário 14: simulação em mapa 60x60 deve ser rápida (<150ms, got ${elapsedMs.toFixed(1)}ms)`);
  assert(store.getState().popSim.totalPopulation >= 100, 'Cenário 14: população agregada calculada em mapa grande');
  assert(store.getState().popSim.employedWorkers > 0, 'Cenário 14: empregados alocados em mapa grande');
  console.log(`✓ Cenário 14 passou: Mapa grande 60×60 (100+ objetos) simulado em ${elapsedMs.toFixed(1)}ms`);

  // =========================================================================
  // CENÁRIO 15: Preservação do Modo Livre (sem bloqueios, sem cobranças, sem exigência de func.)
  // =========================================================================
  store.getState().resetCity('Cidade Modo Livre', 'green_plains', 36);
  clearDryPlot(12, 12, 12, 12);
  assert(store.getState().sandboxMode === true, 'Cenário 15: sandboxMode true por padrão');
  assert(store.getState().populationSimEnabled === false, 'Cenário 15: populationSimEnabled false no Modo Livre');
  const moneyStart = store.getState().economy.money;
  const freeShop = placeInstant('shop_bakery', 14, 14);
  tickSim(5);
  {
    const st = store.getState();
    const rep = st.popSim.buildingReports[freeShop];
    assert(st.economy.money === moneyStart, 'Cenário 15: nenhum desconto recorrente ou cobrança no Modo Livre');
    assert(rep.operationalEfficiencyPct === 100, `Cenário 15: Modo Livre sem penalidade de funcionários (got ${rep.operationalEfficiencyPct}%)`);
    assert(rep.operationalState === 'normal_operation', `Cenário 15: Modo Livre opera normalmente (got ${rep.operationalState})`);
  }
  console.log('✓ Cenário 15 passou: Modo Livre preservado sem bloqueios, cobranças ou penalidades');

  // =========================================================================
  // CENÁRIO 16: Auditoria da organização do catálogo e ferramentas de rede
  // =========================================================================
  {
    const byInfra = (sub: string) =>
      BUILDINGS.filter((b) => b.category === 'infrastructure' && b.infraSubcategory === sub);
    const netBySub = (sub: string) =>
      INFRA_NETWORK_TOOL_CATALOG.filter((t) => t.infraSubcategory === sub && !t.isEraser);

    assert(byInfra('energy').length === 5, `Energia deve ter 5 instalações (got ${byInfra('energy').length})`);
    assert(netBySub('energy').length === 5, `Energia deve ter 5 ferramentas de rede (got ${netBySub('energy').length})`);
    assert(byInfra('water').length === 1, `Água deve ter 1 estação (got ${byInfra('water').length})`);
    assert(netBySub('water').length >= 1, 'Água deve expor tubulação azul');
    assert(byInfra('sewage').length === 1, `Esgoto deve ter 1 estação (got ${byInfra('sewage').length})`);
    assert(netBySub('sewage').length >= 1, 'Esgoto deve expor tubulação roxa');
    assert(byInfra('waste').length === 4, `Resíduos deve ter 4 instalações (got ${byInfra('waste').length})`);
    assert(netBySub('telecom').length >= 2, 'Telecomunicações deve expor Antena + Fibra');
    assert(BUILDINGS.filter((b) => b.category === 'commercial').length >= 7, 'Empresas & Comércio intacto');
    assert(BUILDINGS.filter((b) => b.category === 'industrial').length >= 5, 'Indústrias intactas');
    assert(BUILDINGS.filter((b) => b.category === 'services').length >= 10, 'Todos os 10+ Serviços Públicos presentes');
    for (const b of BUILDINGS) {
      assert(getBuildingDisplayCategory(b).length > 0, `Categoria válida para ${b.id}`);
      assert(getBuildingConnectionGuide(b).length > 10, `Guia de conexão claro para ${b.id}`);
    }
    // Verifica que selecionar uma ferramenta de rede no store ativa o modo infra + camada correta
    store.getState().setActiveInfraTool('water_pipe');
    assert(store.getState().activeInfraTool === 'water_pipe', 'Ferramenta water_pipe ativada');
    assert(store.getState().activeInfraLayer === 'water', 'Camada water ativada automaticamente');
    store.getState().selectBuildingToBuild('infra_water');
    assert(store.getState().activeInfraTool === null, 'Selecionar prédio limpa ferramenta de rede');
  }
  console.log('✓ Cenário 16 passou: Catálogo de Infraestrutura, Serviços, Empresas, Indústrias e Redes 100% íntegro');

  console.log('\nPOPULATION_PART_02_ALL_15_TESTS_PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
