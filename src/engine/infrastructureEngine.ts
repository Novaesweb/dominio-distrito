import { BUILDING_MAP } from '../data/buildings';
import {
  getBuildingPopulationSpec,
  getStaffCapacityForLevel,
} from '../data/populationConfig';
import {
  INFRA_CONFIG,
  NEED_DISPLAY_ORDER,
  NEED_LABELS,
  getBuildingResourceProfile,
  getRequiredNeedsForLevel,
} from '../data/infrastructureConfig';
import type {
  BuildingDefinition,
  BuildingInfraReport,
  BuildingNeedItem,
  BusLine,
  CityInfraSimulation,
  CustomDistrict,
  EvolutionRequirementCheck,
  InfraLayerView,
  NeedKey,
  NeedStatus,
  NetworkInspectionInfo,
  PlacedBuilding,
  ServiceCapacitySummary,
  TileData,
  UtilityNetworkSummary,
  UtilityNetworksState,
  WeatherType,
} from '../types/game';
import { getBuildingFootprint, getFootprintTiles } from './footprint';
import { getTileIndex } from './mapGenerator';
import { roadsCanConnect } from './roadNetwork';

export function createEmptyUtilityNetworks(): UtilityNetworksState {
  return {
    power: {},
    water: {},
    sewage: {},
    internet: {},
  };
}

interface BuildingMeta {
  b: PlacedBuilding;
  def: BuildingDefinition;
  w: number;
  h: number;
  cx: number;
  cy: number;
  footprintKeys: string[];
  profile: ReturnType<typeof getBuildingResourceProfile>;
  isUnderInitialConstruction: boolean;
}

const ORTHO_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function parseKey(key: string): [number, number] {
  const idx = key.indexOf(',');
  return [Number(key.slice(0, idx)), Number(key.slice(idx + 1))];
}

function buildGraphComponents(
  allNodeKeys: Set<string>,
  producerCapByKey: Map<string, number>
): {
  compByKey: Map<string, number>;
  compCapacity: Map<number, number>;
  compNodes: Map<number, string[]>;
  activeKeys: Set<string>;
  disconnectedKeys: Set<string>;
  disconnectedNetworks: number;
} {
  const compByKey = new Map<string, number>();
  const compCapacity = new Map<number, number>();
  const compNodes = new Map<number, string[]>();
  const activeKeys = new Set<string>();
  const disconnectedKeys = new Set<string>();

  let nextComp = 1;
  let disconnectedNetworks = 0;

  for (const startKey of allNodeKeys) {
    if (compByKey.has(startKey)) continue;
    const cid = nextComp++;
    const queue = [startKey];
    compByKey.set(startKey, cid);
    let cap = 0;
    const nodes: string[] = [];

    for (let qi = 0; qi < queue.length; qi++) {
      const k = queue[qi];
      nodes.push(k);
      cap += producerCapByKey.get(k) ?? 0;
      const [x, y] = parseKey(k);
      for (const [dx, dy] of ORTHO_DIRS) {
        const nk = `${x + dx},${y + dy}`;
        if (allNodeKeys.has(nk) && !compByKey.has(nk)) {
          compByKey.set(nk, cid);
          queue.push(nk);
        }
      }
    }

    compCapacity.set(cid, cap);
    compNodes.set(cid, nodes);
    if (cap > 0) {
      for (const n of nodes) activeKeys.add(n);
    } else {
      disconnectedNetworks++;
      for (const n of nodes) disconnectedKeys.add(n);
    }
  }

  return {
    compByKey,
    compCapacity,
    compNodes,
    activeKeys,
    disconnectedKeys,
    disconnectedNetworks,
  };
}

function findNearestActiveComponent(
  meta: BuildingMeta,
  activeKeys: Set<string>,
  compByKey: Map<string, number>,
  maxDist: number,
  extraReachKeys?: Set<string>,
  extraReachDist?: number
): number | null {
  const searchDist = Math.max(maxDist, extraReachDist ?? maxDist);
  const minX = meta.b.x - searchDist;
  const maxX = meta.b.x + meta.w - 1 + searchDist;
  const minY = meta.b.y - searchDist;
  const maxY = meta.b.y + meta.h - 1 + searchDist;

  let bestComp: number | null = null;
  let bestDist = Infinity;

  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      const k = `${tx},${ty}`;
      if (!activeKeys.has(k)) continue;
      // Distância de Manhattan/Chebyshev até a borda mais próxima do footprint
      const dx = tx < meta.b.x ? meta.b.x - tx : tx > meta.b.x + meta.w - 1 ? tx - (meta.b.x + meta.w - 1) : 0;
      const dy = ty < meta.b.y ? meta.b.y - ty : ty > meta.b.y + meta.h - 1 ? ty - (meta.b.y + meta.h - 1) : 0;
      const d = Math.hypot(dx, dy);
      const allowed = extraReachKeys?.has(k) && extraReachDist ? extraReachDist : maxDist;
      if (d <= allowed + 0.05 && d < bestDist) {
        bestDist = d;
        bestComp = compByKey.get(k) ?? null;
      }
    }
  }

  return bestComp;
}

function buildNeedGuidance(
  key: NeedKey,
  status: NeedStatus,
  overloaded: boolean
): { guidance?: string; fixAction?: BuildingNeedItem['fixAction'] } {
  if (status === 'met' || status === 'not_required') return {};
  switch (key) {
    case 'road':
      return {
        guidance:
          'Esta construção está sem acesso viário conectado. Construa uma rua ligada à malha da cidade ou mova/gire a entrada.',
        fixAction: { kind: 'road' },
      };
    case 'power':
      return {
        guidance: overloaded
          ? 'Rede elétrica em sobrecarga. Construa mais usinas (solar, eólica ou elétrica) encostadas em qualquer rua.'
          : 'Construção sem energia. As ruas já conduzem energia automaticamente — basta construir uma Usina encostada na malha viária!',
        fixAction: { kind: 'infra', layer: 'power', tool: 'power_pole' },
      };
    case 'water':
      return {
        guidance: overloaded
          ? 'Rede de água sem capacidade suficiente. Construa ou evolua Estações de Água encostadas em qualquer rua.'
          : 'Construção sem água. As ruas já levam água automaticamente — basta construir uma Estação de Água encostada na rua!',
        fixAction: { kind: 'infra', layer: 'water', tool: 'water_pipe' },
      };
    case 'sewage':
      return {
        guidance: overloaded
          ? 'Estação de Saneamento sobrecarregada. Amplie ou evolua sua ETE encostada em qualquer rua.'
          : 'Sem rede de esgoto. As ruas já coletam esgoto automaticamente — basta construir uma Estação de Saneamento (ETE) na rua!',
        fixAction: { kind: 'infra', layer: 'sewage', tool: 'sewage_pipe' },
      };
    case 'waste':
      return {
        guidance: overloaded
          ? 'Coleta sobrecarregada. Amplie a Empresa de Limpeza Urbana ou instale outra unidade na mesma malha viária.'
          : 'Lixo acumulado. Ligue o imóvel e uma Empresa de Limpeza Urbana, Central de Reciclagem, Ecoponto ou Aterro pela mesma rede de ruas.',
        fixAction: { kind: 'infra', layer: 'waste' },
      };
    case 'internet':
      return {
        guidance:
          'Sem sinal de internet. Instale uma Antena regional ou leve fibra óptica laranja até a região.',
        fixAction: { kind: 'infra', layer: 'internet', tool: 'internet_fiber' },
      };
    case 'security':
      return {
        guidance:
          'Região sem cobertura policial suficiente. Construa uma Delegacia ou Centro de Segurança conectado às ruas.',
        fixAction: { kind: 'infra', layer: 'security' },
      };
    case 'health':
      return {
        guidance:
          'Sem atendimento de saúde na área. Construa um Hospital ou Base SAMU com acesso viário.',
        fixAction: { kind: 'infra', layer: 'health' },
      };
    case 'education':
      return {
        guidance:
          'Falta vaga escolar nesta região. Construa uma Escola Pública ou Universidade próxima.',
        fixAction: { kind: 'infra', layer: 'education' },
      };
    case 'commerce_leisure':
      return {
        guidance:
          'Moradores buscam comércio e áreas de lazer próximos. Construa lojas, praças ou parques no bairro.',
        fixAction: { kind: 'build', defId: 'park_plaza' },
      };
    case 'transit':
      return {
        guidance:
          'Região sem transporte público. Instale um Terminal/Ponto de Ônibus conectado às ruas.',
        fixAction: { kind: 'infra', layer: 'transit' },
      };
  }
}

const ROAD_CAPACITY_BY_VARIANT: Record<string, number> = {
  dirt: 12,
  rural: 18,
  residential: 24,
  street: 42,
  bridge: 58,
  avenue: 78,
  connector: 90,
  dual_avenue: 115,
  highway: 165,
};

export function getWeatherInfraModifiers(
  weather: WeatherType = 'sunny'
): CityInfraSimulation['weatherModifiers'] {
  if (weather === 'partly_cloudy') {
    return {
      solarMult: 0.9,
      windMult: 1.2,
      waterMult: 1.0,
      pollutionMult: 0.95,
      label: 'Ventania (+20% Eólica)',
    };
  }
  if (weather === 'rain') {
    return {
      solarMult: 0.78,
      windMult: 1.12,
      waterMult: 1.15,
      pollutionMult: 0.8,
      label: 'Chuva (+15% Água, -20% Poluição)',
    };
  }
  return {
    solarMult: 1.15,
    windMult: 1.0,
    waterMult: 1.0,
    pollutionMult: 1.0,
    label: 'Ensolarado (+15% Solar)',
  };
}

/**
 * Calcula a rota conectada pelas estradas entre paradas de ônibus usando BFS.
 */
export function computeBusLineRoadPath(
  stopUids: string[],
  buildings: Record<string, PlacedBuilding>
): Array<{ x: number; y: number }> {
  if (stopUids.length < 2) return [];

  const roadVarByKey = new Map<string, string>();
  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (def?.isRoad) {
      roadVarByKey.set(`${b.x},${b.y}`, def.roadVariant ?? 'street');
    }
  }
  if (roadVarByKey.size === 0) return [];

  // Encontra um tile de estrada adjacente a cada parada
  const stopRoadKeys: string[] = [];
  for (const uid of stopUids) {
    const b = buildings[uid];
    if (!b) continue;
    const def = BUILDING_MAP[b.defId];
    if (!def) continue;
    const { w, h } = getBuildingFootprint(def);
    let foundKey: string | null = null;
    for (let dy = -1; dy <= h && !foundKey; dy++) {
      for (let dx = -1; dx <= w && !foundKey; dx++) {
        const onBorder =
          ((dx === -1 || dx === w) && dy >= 0 && dy < h) ||
          ((dy === -1 || dy === h) && dx >= 0 && dx < w);
        if (!onBorder) continue;
        const rk = `${b.x + dx},${b.y + dy}`;
        if (roadVarByKey.has(rk)) foundKey = rk;
      }
    }
    if (foundKey) stopRoadKeys.push(foundKey);
  }

  if (stopRoadKeys.length < 2) return [];

  const fullPath: Array<{ x: number; y: number }> = [];

  for (let s = 0; s < stopRoadKeys.length - 1; s++) {
    const start = stopRoadKeys[s];
    const goal = stopRoadKeys[s + 1];
    if (start === goal) {
      if (fullPath.length === 0) {
        const [sx, sy] = parseKey(start);
        fullPath.push({ x: sx, y: sy });
      }
      continue;
    }

    const parent = new Map<string, string | null>();
    parent.set(start, null);
    const queue = [start];
    let reached = false;

    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      if (cur === goal) {
        reached = true;
        break;
      }
      const [cx, cy] = parseKey(cur);
      const curVar = roadVarByKey.get(cur);
      for (const [dx, dy] of ORTHO_DIRS) {
        const nk = `${cx + dx},${cy + dy}`;
        if (!parent.has(nk) && roadsCanConnect(curVar, roadVarByKey.get(nk))) {
          parent.set(nk, cur);
          queue.push(nk);
        }
      }
    }

    if (!reached) return [];

    const seg: Array<{ x: number; y: number }> = [];
    let node: string | null = goal;
    while (node) {
      const [nx, ny] = parseKey(node);
      seg.push({ x: nx, y: ny });
      node = parent.get(node) ?? null;
    }
    seg.reverse();

    for (let i = 0; i < seg.length; i++) {
      if (i === 0 && fullPath.length > 0) continue;
      fullPath.push(seg[i]);
    }
  }

  return fullPath;
}

/**
 * Inspeciona um segmento de rede (poste/cabo/cano azul/cano roxo/fibra) em um tile.
 */
export function inspectNetworkAtTile(
  x: number,
  y: number,
  layer: InfraLayerView,
  networks: UtilityNetworksState,
  sim: CityInfraSimulation
): NetworkInspectionInfo | null {
  const key = `${x},${y}`;

  const tryKind = (kind: 'power' | 'water' | 'sewage' | 'internet'): NetworkInspectionInfo | null => {
    if (kind === 'power') {
      const cid = sim.powerCompByKey[key];
      if (cid === undefined && !networks.power[key]) return null;
      const meta = cid !== undefined ? sim.powerCompMeta[cid] : undefined;
      const cap = meta?.capacity ?? 0;
      const dem = meta?.demand ?? 0;
      return {
        x,
        y,
        kind: 'power',
        energized: sim.energizedPowerKeys.has(key),
        producerNames: meta?.producerNames ?? [],
        capacity: cap,
        demand: dem,
        utilizationPct: cap > 0 ? Math.min(999, Math.round((dem / cap) * 100)) : dem > 0 ? 100 : 0,
        connectedBuildings: meta?.buildings ?? 0,
      };
    }
    if (kind === 'water') {
      const cid = sim.waterCompByKey[key];
      if (cid === undefined && !networks.water[key]) return null;
      const meta = cid !== undefined ? sim.waterCompMeta[cid] : undefined;
      const cap = meta?.capacity ?? 0;
      const dem = meta?.demand ?? 0;
      return {
        x,
        y,
        kind: 'water',
        energized: sim.pressurizedWaterKeys.has(key),
        producerNames: meta?.producerNames ?? [],
        capacity: cap,
        demand: dem,
        utilizationPct: cap > 0 ? Math.min(999, Math.round((dem / cap) * 100)) : dem > 0 ? 100 : 0,
        connectedBuildings: meta?.buildings ?? 0,
      };
    }
    if (kind === 'sewage') {
      const cid = sim.sewageCompByKey[key];
      if (cid === undefined && !networks.sewage[key]) return null;
      const meta = cid !== undefined ? sim.sewageCompMeta[cid] : undefined;
      const cap = meta?.capacity ?? 0;
      const dem = meta?.demand ?? 0;
      return {
        x,
        y,
        kind: 'sewage',
        energized: sim.activeSewageKeys.has(key),
        producerNames: meta?.producerNames ?? [],
        capacity: cap,
        demand: dem,
        utilizationPct: cap > 0 ? Math.min(999, Math.round((dem / cap) * 100)) : dem > 0 ? 100 : 0,
        connectedBuildings: meta?.buildings ?? 0,
      };
    }
    if (kind === 'internet') {
      if (!networks.internet[key] && !sim.activeInternetKeys.has(key)) return null;
      const cap = sim.internet.produced;
      const dem = sim.internet.consumed;
      return {
        x,
        y,
        kind: 'internet',
        energized: sim.activeInternetKeys.has(key),
        producerNames: sim.internet.antennaCount > 0 ? [`Antenas / Provedores (${sim.internet.antennaCount})`] : [],
        capacity: cap,
        demand: dem,
        utilizationPct: sim.internet.utilizationPct,
        connectedBuildings: sim.internet.suppliedBuildings,
      };
    }
    return null;
  };

  if (layer === 'power' || layer === 'water' || layer === 'sewage' || layer === 'internet') {
    const direct = tryKind(layer);
    if (direct) return direct;
  }

  for (const kind of ['power', 'water', 'sewage', 'internet'] as const) {
    const res = tryKind(kind);
    if (res) return res;
  }
  return null;
}

/**
 * Motor central de avaliação das redes conectadas e necessidades urbanas (O(N), event-driven).
 */
export function evaluateCityInfrastructure(
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  networks: UtilityNetworksState,
  mapSize: number,
  urbanNeedsEnabled: boolean,
  weather: WeatherType = 'sunny',
  busLines: BusLine[] = [],
  populationSimEnabled = false
): CityInfraSimulation {
  const weatherModifiers = getWeatherInfraModifiers(weather);

  // Fator de capacidade por funcionários (Seções 8 & 9):
  // Utilidades essenciais operam provisoriamente a 45% antes da chegada dos primeiros trabalhadores.
  const getStaffCapacityFactor = (b: PlacedBuilding, def: BuildingDefinition): number => {
    if (!populationSimEnabled) return 1;
    const cap = getStaffCapacityForLevel(def, b.level);
    if (cap <= 0) return 1;
    const w = Math.max(0, Math.min(cap, Math.round(b.workers ?? 0)));
    const spec = getBuildingPopulationSpec(def);
    if (w === 0 && spec.isEssentialBootstrap) return 0.45;
    return w / cap;
  };
  // ==================== 1. MALHA VIÁRIA CONECTADA (SEÇÃO 3) ====================
  const roadVarByKey = new Map<string, string>();
  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (def?.isRoad) {
      roadVarByKey.set(`${b.x},${b.y}`, def.roadVariant ?? 'street');
    }
  }

  const connectedRoadKeys = new Set<string>();
  const roadComponentByKey = new Map<string, number>();
  const isolatedRoadKeys = new Set<string>();
  const visitedRoad = new Set<string>();
  let nextRoadComponent = 1;

  for (const startKey of roadVarByKey.keys()) {
    if (visitedRoad.has(startKey)) continue;
    const queue = [startKey];
    visitedRoad.add(startKey);
    const comp: string[] = [];
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i];
      comp.push(k);
      const [x, y] = parseKey(k);
      const vA = roadVarByKey.get(k);
      for (const [dx, dy] of ORTHO_DIRS) {
        const nk = `${x + dx},${y + dy}`;
        if (!visitedRoad.has(nk) && roadsCanConnect(vA, roadVarByKey.get(nk))) {
          visitedRoad.add(nk);
          queue.push(nk);
        }
      }
    }
    if (comp.length >= INFRA_CONFIG.minConnectedRoadTiles) {
      for (const k of comp) {
        connectedRoadKeys.add(k);
        roadComponentByKey.set(k, nextRoadComponent);
      }
      nextRoadComponent++;
    } else {
      for (const k of comp) isolatedRoadKeys.add(k);
    }
  }

  // Coleta metadados de todas as construções não-viárias
  const metas: BuildingMeta[] = [];
  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (!def || def.isRoad) continue;
    const { w, h } = getBuildingFootprint(def);
    const footprintKeys = getFootprintTiles(b.x, b.y, w, h).map((ft) => `${ft.x},${ft.y}`);
    const isUnderInitialConstruction = Boolean(
      b.workMode === 'new' && b.upgradeDurationMs && b.upgradeDurationMs > 0
    );
    metas.push({
      b,
      def,
      w,
      h,
      cx: b.x + (w - 1) * 0.5,
      cy: b.y + (h - 1) * 0.5,
      footprintKeys,
      profile: getBuildingResourceProfile(def, b.level),
      isUnderInitialConstruction,
    });
  }

  const getMetaRoadComponents = (m: BuildingMeta): number[] => {
    const components = new Set<number>();
    for (let dy = -1; dy <= m.h; dy++) {
      for (let dx = -1; dx <= m.w; dx++) {
        const onBorder =
          ((dx === -1 || dx === m.w) && dy >= 0 && dy < m.h) ||
          ((dy === -1 || dy === m.h) && dx >= 0 && dx < m.w);
        if (!onBorder) continue;
        const component = roadComponentByKey.get(`${m.b.x + dx},${m.b.y + dy}`);
        if (component !== undefined) components.add(component);
      }
    }
    return [...components];
  };

  const roadConnMap = new Map<string, boolean>();
  const roadComponentsByBuilding = new Map<string, number[]>();
  for (const m of metas) {
    const components = getMetaRoadComponents(m);
    roadComponentsByBuilding.set(m.b.uid, components);
    roadConnMap.set(m.b.uid, components.length > 0);
  }

  // ==================== 2. REDE ELÉTRICA POR COMPONENTE (SEÇÃO 4) ====================
  // As próprias ruas já conduzem energia automaticamente (além de postes/cabos manuais em terreno sem rua)
  const powerNodes = new Set<string>([...Object.keys(networks.power), ...roadVarByKey.keys()]);
  const powerCapByKey = new Map<string, number>();
  const powerProducersByKey = new Map<string, string[]>();
  const powerSubstationKeys = new Set<string>();
  for (const [k, variant] of Object.entries(networks.power)) {
    if (variant === 'substation' || variant === 'tower') powerSubstationKeys.add(k);
  }
  for (const m of metas) {
    if (m.profile.powerCapacity > 0 && !m.isUnderInitialConstruction) {
      for (const fk of m.footprintKeys) {
        powerNodes.add(fk);
        if (m.def.id === 'infra_substation') powerSubstationKeys.add(fk);
      }
      const mult =
        m.def.id === 'infra_solar'
          ? weatherModifiers.solarMult
          : m.def.id === 'infra_wind'
          ? weatherModifiers.windMult
          : 1;
      const staffFactor = getStaffCapacityFactor(m.b, m.def);
      const effectivePowerCap = Math.max(
        staffFactor > 0 ? 1 : 0,
        Math.round(m.profile.powerCapacity * mult * staffFactor)
      );
      const anchor = m.footprintKeys[0];
      powerCapByKey.set(anchor, (powerCapByKey.get(anchor) ?? 0) + effectivePowerCap);
      const list = powerProducersByKey.get(anchor) ?? [];
      list.push(`${m.def.name} (Nv.${m.b.level})`);
      powerProducersByKey.set(anchor, list);
    }
  }
  const powerGraph = buildGraphComponents(powerNodes, powerCapByKey);
  const powerServiceKeys = new Set(Object.keys(networks.power).filter(key => powerGraph.activeKeys.has(key)));
  const powerCompDemand = new Map<number, number>();
  const powerCompBuildings = new Map<number, number>();
  const buildingPowerComp = new Map<string, number | null>();

  for (const m of metas) {
    if (m.profile.powerDemand <= 0) {
      buildingPowerComp.set(m.b.uid, null);
      continue;
    }
    const cid = findNearestActiveComponent(
      m,
      powerServiceKeys,
      powerGraph.compByKey,
      INFRA_CONFIG.powerAutoConnectDist,
      powerSubstationKeys,
      INFRA_CONFIG.powerSubstationConnectDist
    );
    buildingPowerComp.set(m.b.uid, cid);
    if (cid !== null) {
      powerCompDemand.set(cid, (powerCompDemand.get(cid) ?? 0) + m.profile.powerDemand);
      powerCompBuildings.set(cid, (powerCompBuildings.get(cid) ?? 0) + 1);
    }
  }

  // ==================== 3. REDE DE ÁGUA SUBTERRÂNEA (SEÇÃO 5) ====================
  // As próprias ruas já possuem encanamento de água embutido automaticamente
  const waterNodes = new Set<string>([...Object.keys(networks.water), ...roadVarByKey.keys()]);
  const waterCapByKey = new Map<string, number>();
  const waterProducersByKey = new Map<string, string[]>();
  for (const m of metas) {
    if (m.profile.waterCapacity > 0 && !m.isUnderInitialConstruction) {
      for (const fk of m.footprintKeys) waterNodes.add(fk);
      const staffFactor = getStaffCapacityFactor(m.b, m.def);
      const effectiveWaterCap = Math.max(
        staffFactor > 0 ? 1 : 0,
        Math.round(m.profile.waterCapacity * weatherModifiers.waterMult * staffFactor)
      );
      const anchor = m.footprintKeys[0];
      waterCapByKey.set(anchor, (waterCapByKey.get(anchor) ?? 0) + effectiveWaterCap);
      const list = waterProducersByKey.get(anchor) ?? [];
      list.push(`${m.def.name} (Nv.${m.b.level})`);
      waterProducersByKey.set(anchor, list);
    }
  }
  const waterGraph = buildGraphComponents(waterNodes, waterCapByKey);
  const waterServiceKeys = new Set(Object.keys(networks.water).filter(key => waterGraph.activeKeys.has(key)));
  const waterCompDemand = new Map<number, number>();
  const waterCompBuildings = new Map<number, number>();
  const buildingWaterComp = new Map<string, number | null>();

  for (const m of metas) {
    if (m.profile.waterDemand <= 0) {
      buildingWaterComp.set(m.b.uid, null);
      continue;
    }
    const cid = findNearestActiveComponent(
      m,
      waterServiceKeys,
      waterGraph.compByKey,
      INFRA_CONFIG.waterAutoConnectDist
    );
    buildingWaterComp.set(m.b.uid, cid);
    if (cid !== null) {
      waterCompDemand.set(cid, (waterCompDemand.get(cid) ?? 0) + m.profile.waterDemand);
      waterCompBuildings.set(cid, (waterCompBuildings.get(cid) ?? 0) + 1);
    }
  }

  // ==================== 4. REDE DE ESGOTO INDEPENDENTE (SEÇÃO 6) ====================
  // As próprias ruas já conduzem coleta de esgoto automaticamente até a ETE
  const sewageNodes = new Set<string>([...Object.keys(networks.sewage), ...roadVarByKey.keys()]);
  const sewageCapByKey = new Map<string, number>();
  const sewageProducersByKey = new Map<string, string[]>();
  for (const m of metas) {
    if (m.profile.sewageCapacity > 0 && !m.isUnderInitialConstruction) {
      for (const fk of m.footprintKeys) sewageNodes.add(fk);
      const anchor = m.footprintKeys[0];
      const staffFactor = getStaffCapacityFactor(m.b, m.def);
      const effectiveSewageCap = Math.max(
        staffFactor > 0 ? 1 : 0,
        Math.round(m.profile.sewageCapacity * staffFactor)
      );
      sewageCapByKey.set(anchor, (sewageCapByKey.get(anchor) ?? 0) + effectiveSewageCap);
      const list = sewageProducersByKey.get(anchor) ?? [];
      list.push(`${m.def.name} (Nv.${m.b.level})`);
      sewageProducersByKey.set(anchor, list);
    }
  }
  const sewageGraph = buildGraphComponents(sewageNodes, sewageCapByKey);
  const sewageServiceKeys = new Set(Object.keys(networks.sewage).filter(key => sewageGraph.activeKeys.has(key)));
  const sewageCompDemand = new Map<number, number>();
  const sewageCompBuildings = new Map<number, number>();
  const buildingSewageComp = new Map<string, number | null>();

  for (const m of metas) {
    if (m.profile.sewageGenerated <= 0) {
      buildingSewageComp.set(m.b.uid, null);
      continue;
    }
    const cid = findNearestActiveComponent(
      m,
      sewageServiceKeys,
      sewageGraph.compByKey,
      INFRA_CONFIG.sewageAutoConnectDist
    );
    buildingSewageComp.set(m.b.uid, cid);
    if (cid !== null) {
      sewageCompDemand.set(cid, (sewageCompDemand.get(cid) ?? 0) + m.profile.sewageGenerated);
      sewageCompBuildings.set(cid, (sewageCompBuildings.get(cid) ?? 0) + 1);
    }
  }

  // ==================== 5. REDE DE INTERNET: FIBRA + ANTENAS (SEÇÃO 8) ====================
  // As ruas também conduzem fibra óptica automaticamente a partir de torres/centrais
  const internetNodes = new Set<string>([...Object.keys(networks.internet), ...roadVarByKey.keys()]);
  const internetCapByKey = new Map<string, number>();
  const antennas: Array<{ x: number; y: number; cap: number; used: number }> = [];
  let fiberCount = 0;

  for (const [k, kind] of Object.entries(networks.internet)) {
    if (kind === 'fiber') fiberCount++;
    if (kind === 'antenna') {
      const [ax, ay] = parseKey(k);
      antennas.push({ x: ax, y: ay, cap: INFRA_CONFIG.antennaBuildingCapacity, used: 0 });
      internetCapByKey.set(k, (internetCapByKey.get(k) ?? 0) + INFRA_CONFIG.antennaBuildingCapacity);
    }
  }
  for (const m of metas) {
    if (m.profile.internetCapacity > 0 && !m.isUnderInitialConstruction) {
      for (const fk of m.footprintKeys) internetNodes.add(fk);
      internetCapByKey.set(
        m.footprintKeys[0],
        (internetCapByKey.get(m.footprintKeys[0]) ?? 0) + m.profile.internetCapacity
      );
      antennas.push({
        x: m.cx,
        y: m.cy,
        cap: m.profile.internetCapacity,
        used: 0,
      });
    }
  }
  const internetGraph = buildGraphComponents(internetNodes, internetCapByKey);
  const buildingInternetStatus = new Map<string, NeedStatus>();
  let internetSupplied = 0;
  let internetUnsupplied = 0;
  let internetProducedTotal = 0;
  let internetConsumedTotal = 0;
  for (const cap of internetGraph.compCapacity.values()) internetProducedTotal += cap;

  for (const m of metas) {
    if (m.def.category === 'decoration') continue;
    const fiberCid = findNearestActiveComponent(
      m,
      internetGraph.activeKeys,
      internetGraph.compByKey,
      INFRA_CONFIG.fiberAutoConnectDist
    );
    if (fiberCid !== null) {
      buildingInternetStatus.set(m.b.uid, 'met');
      internetSupplied++;
      internetConsumedTotal++;
      continue;
    }
    // Verifica cobertura regional por antena com capacidade finita
    let coveredByAntenna: NeedStatus = 'unmet';
    for (const ant of antennas) {
      if (Math.hypot(m.cx - ant.x, m.cy - ant.y) <= INFRA_CONFIG.antennaCoverageRadius) {
        if (ant.used < ant.cap) {
          ant.used++;
          coveredByAntenna = 'met';
        } else {
          coveredByAntenna = 'partial';
        }
        break;
      }
    }
    buildingInternetStatus.set(m.b.uid, coveredByAntenna);
    if (coveredByAntenna === 'met') {
      internetSupplied++;
      internetConsumedTotal++;
    } else if (coveredByAntenna === 'partial') {
      internetConsumedTotal++;
      internetUnsupplied++;
    } else {
      internetUnsupplied++;
    }
  }

  // ==================== 6. COLETA DE LIXO (SEÇÃO 7) ====================
  let wasteCapacityTotal = 0;
  let wasteFacilitiesActive = 0;
  const wasteCapacityByComponent = new Map<number, number>();
  const wasteDemandByComponent = new Map<number, number>();
  const wasteBuildingComponent = new Map<string, number>();
  const wasteFacilities: Array<{ capacity: number; components: number[] }> = [];
  for (const m of metas) {
    const components = roadComponentsByBuilding.get(m.b.uid) ?? [];
    if (m.profile.wasteCapacity <= 0 || m.isUnderInitialConstruction || components.length === 0) continue;
    // A empresa municipal tem capacidade inicial de coleta enquanto contrata moradores.
    const factor = m.def.id === 'infra_waste_company'
      ? Math.max(0.45, getStaffCapacityFactor(m.b, m.def))
      : 1;
    const capacity = Math.round(m.profile.wasteCapacity * factor);
    wasteFacilities.push({ capacity, components });
    for (const component of components) {
      wasteCapacityByComponent.set(component, (wasteCapacityByComponent.get(component) ?? 0) + capacity);
    }
    wasteCapacityTotal += capacity;
    wasteFacilitiesActive++;
  }
  let wasteDemandTotal = 0;
  for (const m of metas) {
    if (m.profile.wasteGenerated <= 0 || m.isUnderInitialConstruction) continue;
    const components = roadComponentsByBuilding.get(m.b.uid) ?? [];
    const component = components.reduce<number | undefined>((best, candidate) => {
      if (best === undefined) return candidate;
      return (wasteCapacityByComponent.get(candidate) ?? 0) > (wasteCapacityByComponent.get(best) ?? 0)
        ? candidate : best;
    }, undefined);
    if (component !== undefined) {
      wasteBuildingComponent.set(m.b.uid, component);
      wasteDemandByComponent.set(component, (wasteDemandByComponent.get(component) ?? 0) + m.profile.wasteGenerated);
    }
    wasteDemandTotal += m.profile.wasteGenerated;
  }
  // Distribui uma capacidade única de cada empresa entre as ruas que consegue acessar.
  // Assim uma unidade com dois acessos não multiplica sua capacidade artificialmente.
  wasteCapacityByComponent.clear();
  for (const facility of wasteFacilities) {
    const demand = facility.components.reduce(
      (total, component) => total + (wasteDemandByComponent.get(component) ?? 0), 0
    );
    for (const component of facility.components) {
      const share = demand > 0
        ? (wasteDemandByComponent.get(component) ?? 0) / demand
        : 1 / facility.components.length;
      wasteCapacityByComponent.set(component,
        (wasteCapacityByComponent.get(component) ?? 0) + facility.capacity * share);
    }
  }

  // ==================== 7. SERVIÇOS PÚBLICOS COM CAPACIDADE REAL (SEÇÃO 9) ====================
  const collectServiceFacilities = (pred: (m: BuildingMeta) => boolean) =>
    metas
      .filter((m) => pred(m) && !m.isUnderInitialConstruction)
      .map((m) => {
        const pCid = buildingPowerComp.get(m.b.uid) ?? null;
        const powerOk = !populationSimEnabled || m.profile.powerDemand <= 0 || pCid !== null;
        const staffFactor = getStaffCapacityFactor(m.b, m.def);
        const effCap = powerOk ? Math.round(m.profile.serviceCapacity * staffFactor) : 0;
        return {
          meta: m,
          roadOk: Boolean(roadConnMap.get(m.b.uid)) || Boolean(m.def.canBuildOnWater),
          cap: effCap,
          radius: m.profile.serviceRadius,
          used: 0,
        };
      });

  const secFacs = collectServiceFacilities(
    (m) =>
      m.def.id === 'service_police' ||
      m.def.id === 'service_coast_guard' ||
      m.def.id === 'service_security_center' ||
      m.def.id === 'military_base' ||
      m.def.id === 'military_barracks'
  );
  const fireFacs = collectServiceFacilities(
    (m) =>
      m.def.id === 'service_fire' ||
      m.def.id === 'service_civil_defense' ||
      m.def.id === 'service_coast_guard'
  );
  const healthFacs = collectServiceFacilities(
    (m) =>
      m.def.id === 'service_hospital' ||
      m.def.id === 'service_samu' ||
      m.def.id === 'mega_hospital_complex'
  );
  const eduFacs = collectServiceFacilities(
    (m) =>
      m.def.id === 'service_school' ||
      m.def.id === 'service_campus_univ' ||
      m.def.id === 'mega_university'
  );
  const leisureFacs = collectServiceFacilities(
    (m) =>
      m.def.category === 'leisure' ||
      m.def.id === 'mega_stadium' ||
      m.def.id === 'mega_amusement_park'
  );
  // Linhas de ônibus ativas ampliam capacidade/raio dos pontos conectados e reduzem trânsito
  const busServedStopUids = new Set<string>();
  const busServedRoadKeys = new Set<string>();
  for (const line of busLines) {
    if (line.routeCoords.length >= 2) {
      for (const uid of line.stopUids) busServedStopUids.add(uid);
      for (const c of line.routeCoords) busServedRoadKeys.add(`${c.x},${c.y}`);
    }
  }

  const transitFacs = collectServiceFacilities(
    (m) =>
      m.def.id === 'infra_bus_stop' ||
      m.def.id === 'infra_heliport' ||
      m.def.id === 'infra_train_station' ||
      m.def.id === 'infra_control_tower' ||
      m.def.id === 'infra_exec_hangar' ||
      m.def.id === 'infra_airport_apron' ||
      m.def.id === 'infra_floating_marina' ||
      m.def.id === 'infra_ferry_boat' ||
      m.def.id === 'mega_airport_terminal'
  ).map((f) =>
    busServedStopUids.has(f.meta.b.uid)
      ? { ...f, cap: Math.round(f.cap * 1.5), radius: f.radius + 3 }
      : f
  );
  const commercialMetas = metas.filter(
    (m) => (m.def.category === 'commercial' || m.def.id === 'mega_shopping') && !m.isUnderInitialConstruction
  );

  const checkServiceFor = (
    m: BuildingMeta,
    facs: ReturnType<typeof collectServiceFacilities>,
    weight: number,
    requireRoad: boolean
  ): NeedStatus => {
    if (requireRoad && !roadConnMap.get(m.b.uid)) return 'unmet';
    let foundNearOverloaded = false;
    for (const f of facs) {
      if (requireRoad && !f.roadOk) continue;
      if (Math.hypot(m.cx - f.meta.cx, m.cy - f.meta.cy) <= f.radius) {
        if (f.used + weight <= f.cap) {
          f.used += weight;
          return 'met';
        }
        foundNearOverloaded = true;
      }
    }
    return foundNearOverloaded ? 'partial' : 'unmet';
  };

  // ==================== 8. RELATÓRIO INDIVIDUAL & NECESSIDADES (SEÇÕES 2, 10, 11, 12, 15) ====================
  const reports: Record<string, BuildingInfraReport> = {};

  let powerSupplied = 0;
  let powerUnsupplied = 0;
  let waterSupplied = 0;
  let waterUnsupplied = 0;
  let sewageSupplied = 0;
  let sewageUnsupplied = 0;
  let wasteSupplied = 0;
  let wasteUnsupplied = 0;

  let secCov = 0;
  let secUncov = 0;
  let fireCov = 0;
  let fireUncov = 0;
  let healthCov = 0;
  let healthUncov = 0;
  let eduCov = 0;
  let eduUncov = 0;
  let leisureCov = 0;
  let leisureUncov = 0;
  let transitCov = 0;
  let transitUncov = 0;

  for (const m of metas) {
    const roadOk = Boolean(roadConnMap.get(m.b.uid));
    const pCid = buildingPowerComp.get(m.b.uid) ?? null;
    const wCid = buildingWaterComp.get(m.b.uid) ?? null;
    const sCid = buildingSewageComp.get(m.b.uid) ?? null;

    const pCap = pCid !== null ? powerGraph.compCapacity.get(pCid) ?? 0 : 0;
    const pDem = pCid !== null ? powerCompDemand.get(pCid) ?? 0 : 0;
    const pOver = pCid !== null && pDem > pCap;
    const powerStatus: NeedStatus =
      m.profile.powerDemand <= 0
        ? 'met'
        : pCid === null
        ? 'unmet'
        : pDem <= pCap
        ? 'met'
        : pCap / Math.max(1, pDem) >= 0.55
        ? 'partial'
        : 'unmet';
    if (m.profile.powerDemand > 0) {
      if (powerStatus === 'met') powerSupplied++;
      else powerUnsupplied++;
    }

    const wCap = wCid !== null ? waterGraph.compCapacity.get(wCid) ?? 0 : 0;
    const wDem = wCid !== null ? waterCompDemand.get(wCid) ?? 0 : 0;
    const wOver = wCid !== null && wDem > wCap;
    const waterStatus: NeedStatus =
      m.profile.waterDemand <= 0
        ? 'met'
        : wCid === null
        ? 'unmet'
        : wDem <= wCap
        ? 'met'
        : wCap / Math.max(1, wDem) >= 0.55
        ? 'partial'
        : 'unmet';
    if (m.profile.waterDemand > 0) {
      if (waterStatus === 'met') waterSupplied++;
      else waterUnsupplied++;
    }

    const sCap = sCid !== null ? sewageGraph.compCapacity.get(sCid) ?? 0 : 0;
    const sDem = sCid !== null ? sewageCompDemand.get(sCid) ?? 0 : 0;
    const sOver = sCid !== null && sDem > sCap;
    const sewageStatus: NeedStatus =
      m.profile.sewageGenerated <= 0
        ? 'met'
        : sCid === null
        ? 'unmet'
        : sDem <= sCap
        ? 'met'
        : sCap / Math.max(1, sDem) >= 0.55
        ? 'partial'
        : 'unmet';
    if (m.profile.sewageGenerated > 0) {
      if (sewageStatus === 'met') sewageSupplied++;
      else sewageUnsupplied++;
    }

    const wasteComponent = wasteBuildingComponent.get(m.b.uid);
    const wasteCapacity = wasteComponent === undefined ? 0 : wasteCapacityByComponent.get(wasteComponent) ?? 0;
    const wasteDemand = wasteComponent === undefined ? 0 : wasteDemandByComponent.get(wasteComponent) ?? 0;
    const wasteRatio = wasteCapacity / Math.max(1, wasteDemand);
    const wasteOverloaded = wasteCapacity > 0 && wasteRatio < 1;
    const wasteStatus: NeedStatus =
      m.profile.wasteGenerated <= 0
        ? 'met'
        : !roadOk || wasteCapacity <= 0
        ? 'unmet'
        : wasteRatio >= 1
        ? 'met'
        : wasteRatio >= 0.55
        ? 'partial'
        : 'unmet';
    if (m.profile.wasteGenerated > 0 && !m.isUnderInitialConstruction) {
      if (wasteStatus === 'met') wasteSupplied++;
      else wasteUnsupplied++;
    }

    const internetStatus: NeedStatus = buildingInternetStatus.get(m.b.uid) ?? 'unmet';

    const weight = Math.max(4, m.profile.maxPopulation || m.profile.maxJobs || 8);
    const secStatus = checkServiceFor(m, secFacs, weight, true);
    const fireStatus = checkServiceFor(m, fireFacs, weight, true);
    const combinedSecurity: NeedStatus =
      secStatus === 'met' && (fireFacs.length === 0 || fireStatus !== 'unmet')
        ? 'met'
        : secStatus === 'met' || fireStatus === 'met' || secStatus === 'partial'
        ? 'partial'
        : 'unmet';
    const healthStatus = checkServiceFor(m, healthFacs, weight, true);
    const eduStatus = checkServiceFor(m, eduFacs, weight, true);
    const leisureStatus = checkServiceFor(m, leisureFacs, weight, false);
    const transitStatus = checkServiceFor(m, transitFacs, weight, true);
    const hasCommerceNear = commercialMetas.some(
      (cm) => Math.hypot(m.cx - cm.cx, m.cy - cm.cy) <= INFRA_CONFIG.commerceLeisureRadius
    );
    const commerceLeisureStatus: NeedStatus =
      leisureStatus === 'met' && hasCommerceNear
        ? 'met'
        : leisureStatus === 'met' || hasCommerceNear || leisureStatus === 'partial'
        ? 'partial'
        : 'unmet';

    if (m.def.category !== 'decoration' && m.def.category !== 'infrastructure') {
      if (secStatus === 'met') secCov++;
      else secUncov++;
      if (fireStatus === 'met') fireCov++;
      else fireUncov++;
      if (healthStatus === 'met') healthCov++;
      else healthUncov++;
      if (m.def.category === 'residential' || m.def.category === 'megastructures') {
        if (eduStatus === 'met') eduCov++;
        else eduUncov++;
      }
      if (leisureStatus === 'met') leisureCov++;
      else leisureUncov++;
      if (transitStatus === 'met') transitCov++;
      else transitUncov++;
    }

    const rawStatusByKey: Record<NeedKey, NeedStatus> = {
      road: roadOk ? 'met' : 'unmet',
      power: powerStatus,
      water: waterStatus,
      sewage: sewageStatus,
      waste: wasteStatus,
      internet: internetStatus,
      security: combinedSecurity,
      health: healthStatus,
      education: eduStatus,
      commerce_leisure: commerceLeisureStatus,
      transit: transitStatus,
    };

    const requiredNowSet = new Set(getRequiredNeedsForLevel(m.def, m.b.level));

    const needs: BuildingNeedItem[] = NEED_DISPLAY_ORDER.map((key) => {
      const reqNow = requiredNowSet.has(key);
      const raw = rawStatusByKey[key];
      const tracksActualUtilities =
        (key === 'power' && m.profile.powerDemand > 0) ||
        (key === 'water' && m.profile.waterDemand > 0) ||
        (key === 'sewage' && m.profile.sewageGenerated > 0) ||
        (key === 'waste' && m.profile.wasteGenerated > 0);
      const status: NeedStatus = reqNow || tracksActualUtilities ? raw : raw === 'met' ? 'met' : 'not_required';
      const overFlag =
        (key === 'power' && pOver) || (key === 'water' && wOver) || (key === 'sewage' && sOver) ||
        (key === 'waste' && wasteOverloaded);
      const help = buildNeedGuidance(key, status, overFlag);
      return {
        key,
        label: NEED_LABELS[key],
        status,
        requiredNow: reqNow,
        guidance: help.guidance,
        fixAction: help.fixAction,
      };
    });

    // Necessidade mais urgente (somente entre exigidas atualmente e não atendidas)
    let mostUrgentNeed: NeedKey | null = null;
    for (const item of needs) {
      if (item.requiredNow && (item.status === 'unmet' || item.status === 'partial')) {
        mostUrgentNeed = item.key;
        break;
      }
    }

    // Requisitos para evolução ao próximo nível (Seção 10)
    const canEvolveDef =
      !m.def.isRoad && m.def.canEvolve !== false && (m.def.maxLevel ?? 5) > m.b.level;
    let evolutionCheck: EvolutionRequirementCheck | null = null;
    if (canEvolveDef) {
      const nextLvl = m.b.level + 1;
      const nextReqs = getRequiredNeedsForLevel(m.def, nextLvl);
      const missingLabels: string[] = [];
      for (const rk of nextReqs) {
        if (rawStatusByKey[rk] !== 'met') {
          missingLabels.push(NEED_LABELS[rk]);
        }
      }
      // Verifica folga de capacidade para o consumo adicional do próximo nível
      const nextProfile = getBuildingResourceProfile(m.def, nextLvl);
      const extraPower = Math.max(0, nextProfile.powerDemand - m.profile.powerDemand);
      const extraWater = Math.max(0, nextProfile.waterDemand - m.profile.waterDemand);
      const extraSewage = Math.max(0, nextProfile.sewageGenerated - m.profile.sewageGenerated);
      let hasCapacityHeadroom = true;
      if (extraPower > 0 && pCid !== null && pDem + extraPower > pCap) {
        hasCapacityHeadroom = false;
        missingLabels.push('Capacidade extra de energia');
      }
      if (extraWater > 0 && wCid !== null && wDem + extraWater > wCap) {
        hasCapacityHeadroom = false;
        missingLabels.push('Capacidade extra de água');
      }
      if (extraSewage > 0 && sCid !== null && sDem + extraSewage > sCap) {
        hasCapacityHeadroom = false;
        missingLabels.push('Capacidade extra de esgoto');
      }
      evolutionCheck = {
        canEvolve: !urbanNeedsEnabled || missingLabels.length === 0,
        nextLevel: nextLvl,
        missingLabels: Array.from(new Set(missingLabels)),
        hasCapacityHeadroom,
      };
    }

    // Ocupação alvo realista baseada em necessidades básicas (Seção 15)
    let targetPopulation = 0;
    if (m.profile.maxPopulation > 0 && !m.isUnderInitialConstruction) {
      if (!urbanNeedsEnabled) {
        targetPopulation = m.profile.maxPopulation;
      } else {
        const basicMet = [rawStatusByKey.road, rawStatusByKey.power, rawStatusByKey.water].filter(
          (s) => s === 'met'
        ).length;
        if (basicMet < 2) {
          targetPopulation = 0;
        } else if (basicMet === 2) {
          targetPopulation = Math.max(1, Math.round(m.profile.maxPopulation * 0.25));
        } else {
          // Básica 100% atendida -> escala com demais necessidades exigidas
          const reqItems = needs.filter((n) => n.requiredNow);
          const metCount = reqItems.filter((n) => n.status === 'met').length;
          const partialCount = reqItems.filter((n) => n.status === 'partial').length;
          const ratio =
            reqItems.length > 0 ? (metCount + partialCount * 0.5) / reqItems.length : 1;
          targetPopulation = Math.max(1, Math.round(m.profile.maxPopulation * (0.35 + ratio * 0.65)));
        }
      }
    }

    reports[m.b.uid] = {
      uid: m.b.uid,
      maxPopulation: m.profile.maxPopulation,
      targetPopulation,
      maxJobs: m.profile.maxJobs,
      powerDemand: m.profile.powerDemand,
      waterDemand: m.profile.waterDemand,
      sewageGenerated: m.profile.sewageGenerated,
      wasteGenerated: m.profile.wasteGenerated,
      wasteAccumulated: wasteStatus === 'met' ? 0 : wasteStatus === 'partial' ? 50 : 100,
      roadConnected: roadOk,
      powerNetworkId: pCid,
      waterNetworkId: wCid,
      sewageNetworkId: sCid,
      internetConnected: internetStatus === 'met',
      needs,
      mostUrgentNeed,
      hasAnyProblem: mostUrgentNeed !== null,
      evolutionCheck,
    };
  }

  // ==================== 9. RESUMOS GERAIS PARA A CENTRAL DE INFRAESTRUTURA ====================
  const summarizeGraph = (
    graph: ReturnType<typeof buildGraphComponents>,
    compDemand: Map<number, number>,
    supplied: number,
    unsupplied: number,
    segmentKeysCount: number
  ): UtilityNetworkSummary => {
    let produced = 0;
    let consumed = 0;
    let overloaded = false;
    for (const [cid, cap] of graph.compCapacity.entries()) {
      produced += cap;
      const dem = compDemand.get(cid) ?? 0;
      consumed += dem;
      if (cap > 0 && dem > cap) overloaded = true;
    }
    const available = Math.max(0, produced - consumed);
    const utilizationPct =
      produced > 0 ? Math.min(999, Math.round((consumed / produced) * 100)) : consumed > 0 ? 100 : 0;
    return {
      produced,
      consumed,
      available,
      utilizationPct,
      suppliedBuildings: supplied,
      unsuppliedBuildings: unsupplied,
      connectedSegments: segmentKeysCount,
      disconnectedNetworks: graph.disconnectedNetworks,
      overloaded: overloaded || (consumed > produced && consumed > 0),
    };
  };

  const summarizeService = (
    facs: ReturnType<typeof collectServiceFacilities>,
    covered: number,
    uncovered: number
  ): ServiceCapacitySummary => {
    let capacity = 0;
    let demand = 0;
    for (const f of facs) {
      if (f.roadOk) capacity += f.cap;
      demand += f.used;
    }
    const utilizationPct = capacity > 0 ? Math.min(999, Math.round((demand / capacity) * 100)) : 0;
    return {
      capacity,
      demand,
      coveredBuildings: covered,
      uncoveredBuildings: uncovered,
      facilities: facs.length,
      utilizationPct,
      overloaded: uncovered > 0 && facs.length > 0 && utilizationPct >= 95,
    };
  };

  const powerSummary = summarizeGraph(
    powerGraph,
    powerCompDemand,
    powerSupplied,
    powerUnsupplied,
    Object.keys(networks.power).filter((k) => powerGraph.activeKeys.has(k)).length
  );
  const waterSummary = summarizeGraph(
    waterGraph,
    waterCompDemand,
    waterSupplied,
    waterUnsupplied,
    Object.keys(networks.water).filter((k) => waterGraph.activeKeys.has(k)).length
  );
  const sewageSummary = summarizeGraph(
    sewageGraph,
    sewageCompDemand,
    sewageSupplied,
    sewageUnsupplied,
    Object.keys(networks.sewage).filter((k) => sewageGraph.activeKeys.has(k)).length
  );

  const wasteSummary: CityInfraSimulation['waste'] = {
    produced: wasteCapacityTotal,
    consumed: wasteDemandTotal,
    available: Math.max(0, wasteCapacityTotal - wasteDemandTotal),
    utilizationPct:
      wasteCapacityTotal > 0
        ? Math.min(999, Math.round((wasteDemandTotal / wasteCapacityTotal) * 100))
        : wasteDemandTotal > 0
        ? 100
        : 0,
    suppliedBuildings: wasteSupplied,
    unsuppliedBuildings: wasteUnsupplied,
    connectedSegments: wasteFacilitiesActive,
    disconnectedNetworks: [...wasteDemandByComponent.keys()].filter(
      component => (wasteCapacityByComponent.get(component) ?? 0) <= 0
    ).length,
    overloaded: wasteDemandTotal > wasteCapacityTotal ||
      [...wasteDemandByComponent].some(([component, demand]) => {
        const cap = wasteCapacityByComponent.get(component) ?? 0;
        return cap > 0 && demand > cap;
      }),
    activeTrucksTarget: Math.min(6, wasteFacilitiesActive),
  };

  const internetSummary: CityInfraSimulation['internet'] = {
    produced: internetProducedTotal,
    consumed: internetConsumedTotal,
    available: Math.max(0, internetProducedTotal - internetConsumedTotal),
    utilizationPct:
      internetProducedTotal > 0
        ? Math.min(999, Math.round((internetConsumedTotal / internetProducedTotal) * 100))
        : internetConsumedTotal > 0
        ? 100
        : 0,
    suppliedBuildings: internetSupplied,
    unsuppliedBuildings: internetUnsupplied,
    connectedSegments: Object.keys(networks.internet).filter((k) =>
      internetGraph.activeKeys.has(k)
    ).length,
    disconnectedNetworks: internetGraph.disconnectedNetworks,
    overloaded: internetConsumedTotal > internetProducedTotal && internetConsumedTotal > 0,
    antennaCount: antennas.length,
    fiberCount,
  };

  // ==================== 10. TRÂNSITO & CONGESTIONAMENTO VIÁRIO ====================
  const roadLoadMap = new Map<string, number>();
  for (const rk of roadVarByKey.keys()) {
    roadLoadMap.set(rk, 0);
  }
  for (const m of metas) {
    if (m.def.category === 'decoration' || m.isUnderInitialConstruction) continue;
    const tripGen = Math.max(
      3,
      Math.round(
        m.profile.maxPopulation * 0.45 +
          m.profile.maxJobs * 0.55 +
          (m.def.category === 'commercial' || m.def.category === 'industrial' ? 8 : 2)
      )
    );
    const r = 4;
    const minX = Math.max(0, Math.floor(m.cx) - r);
    const maxX = Math.min(mapSize - 1, Math.ceil(m.cx) + r);
    const minY = Math.max(0, Math.floor(m.cy) - r);
    const maxY = Math.min(mapSize - 1, Math.ceil(m.cy) + r);
    const nearRoads: Array<{ k: string; w: number }> = [];
    let wSum = 0;
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const rk = `${tx},${ty}`;
        if (!roadVarByKey.has(rk)) continue;
        const dist = Math.hypot(tx - m.cx, ty - m.cy);
        if (dist <= r + 0.4) {
          const wt = 1 / (1 + dist * 0.75);
          nearRoads.push({ k: rk, w: wt });
          wSum += wt;
        }
      }
    }
    if (wSum > 0) {
      for (const nr of nearRoads) {
        // Distribui tráfego com leve amplificação em vias locais para congestionamento visível
        const share = (tripGen * (nr.w / wSum)) * 2.2;
        roadLoadMap.set(nr.k, (roadLoadMap.get(nr.k) ?? 0) + share);
      }
    }
  }

  const roadCongestionByKey: Record<string, { load: number; capacity: number; ratio: number }> = {};
  for (const [rk, variant] of roadVarByKey.entries()) {
    const baseCap = ROAD_CAPACITY_BY_VARIANT[variant] ?? 42;
    let load = roadLoadMap.get(rk) ?? 0;
    if (busServedRoadKeys.has(rk)) load *= 0.8;
    const roundedLoad = Math.round(load);
    const ratio = Number((load / Math.max(1, baseCap)).toFixed(2));
    roadCongestionByKey[rk] = { load: roundedLoad, capacity: baseCap, ratio };
  }

  // ==================== 11. POLUIÇÃO, RUÍDO E VALORIZAÇÃO DO SOLO ====================
  const totalTiles = mapSize * mapSize;
  const pollArr = new Float32Array(totalTiles);
  const valArr = new Float32Array(totalTiles);

  const addRadial = (
    arr: Float32Array,
    cx: number,
    cy: number,
    radius: number,
    peak: number
  ) => {
    const rCeil = Math.ceil(radius);
    const minX = Math.max(0, Math.floor(cx) - rCeil);
    const maxX = Math.min(mapSize - 1, Math.ceil(cx) + rCeil);
    const minY = Math.max(0, Math.floor(cy) - rCeil);
    const maxY = Math.min(mapSize - 1, Math.ceil(cy) + rCeil);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const d = Math.hypot(tx - cx, ty - cy);
        if (d > radius) continue;
        const factor = 1 - d / (radius + 0.5);
        arr[ty * mapSize + tx] += peak * factor;
      }
    }
  };

  // Base do terreno e bônus de orla/árvores
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t) continue;
    if (t.terrain === 'water') {
      valArr[i] = 0;
      continue;
    }
    valArr[i] = t.terrain === 'sand' ? 50 : t.terrain === 'fertile' ? 46 : 42;
    if (t.hasNaturalTree) {
      pollArr[i] -= 5;
      valArr[i] += 5;
    }
    // Bônus de vista para a água (orla)
    for (const [dx, dy] of ORTHO_DIRS) {
      const nx = t.x + dx;
      const ny = t.y + dy;
      if (nx < 0 || ny < 0 || nx >= mapSize || ny >= mapSize) continue;
      if (tiles[ny * mapSize + nx]?.terrain === 'water') {
        valArr[i] += 14;
        break;
      }
    }
  }

  // Impacto das construções sobre poluição e valorização do solo
  for (const m of metas) {
    if (m.isUnderInitialConstruction) continue;
    const rep = reports[m.b.uid];

    if (m.def.category === 'industrial') {
      addRadial(pollArr, m.cx, m.cy, 6, 36 + m.b.level * 5);
    } else if (m.def.id === 'infra_landfill') {
      addRadial(pollArr, m.cx, m.cy, 7, 48);
    } else if (m.def.id === 'infra_power') {
      addRadial(pollArr, m.cx, m.cy, 5, 30);
    } else if (m.def.id === 'infra_recycling') {
      addRadial(pollArr, m.cx, m.cy, 5, -18);
      addRadial(valArr, m.cx, m.cy, 4, 8);
    } else if (m.def.category === 'leisure' || m.def.id === 'mega_amusement_park') {
      addRadial(pollArr, m.cx, m.cy, 4, -14);
      addRadial(valArr, m.cx, m.cy, 5, 18 + m.b.level * 2);
    } else if (m.def.category === 'services' || m.def.id === 'mega_university' || m.def.id === 'mega_hospital_complex') {
      addRadial(valArr, m.cx, m.cy, 5, 12);
    } else if (m.def.category === 'commercial' || m.def.id === 'mega_shopping') {
      addRadial(valArr, m.cx, m.cy, 4, 10);
    }

    if (rep) {
      const sewageUnmet = rep.sewageGenerated > 0 &&
        (rep.sewageNetworkId === null || rep.needs.some((n) => n.key === 'sewage' && n.status === 'unmet'));
      if (sewageUnmet) {
        addRadial(pollArr, m.cx, m.cy, 2.5, 12);
      }
      if (rep.wasteGenerated > 0 && rep.wasteAccumulated > 0) {
        addRadial(pollArr, m.cx, m.cy, 2.5, rep.wasteAccumulated * 0.1);
      }
      if (!rep.hasAnyProblem) {
        for (const fk of m.footprintKeys) {
          const [fx, fy] = parseKey(fk);
          if (fx >= 0 && fy >= 0 && fx < mapSize && fy < mapSize) {
            valArr[fy * mapSize + fx] += 10;
          }
        }
      }
    }
  }

  // Trânsito congestionado gera ruído/poluição; avenidas arborizadas valorizam
  for (const [rk, cong] of Object.entries(roadCongestionByKey)) {
    const [rx, ry] = parseKey(rk);
    const rv = roadVarByKey.get(rk);
    if (cong.ratio >= 0.6) {
      addRadial(pollArr, rx, ry, 2.2, Math.min(24, Math.round((cong.ratio - 0.5) * 28)));
    }
    if (rv === 'avenue' || rv === 'dual_avenue') {
      addRadial(valArr, rx, ry, 2, 6);
    }
  }

  const tilePollution: Record<string, number> = {};
  const tileLandValue: Record<string, number> = {};
  for (let y = 0; y < mapSize; y++) {
    for (let x = 0; x < mapSize; x++) {
      const idx = y * mapSize + x;
      const t = tiles[idx];
      if (!t || t.terrain === 'water') continue;
      const rawP = Math.max(0, pollArr[idx]) * weatherModifiers.pollutionMult;
      const pVal = Math.min(100, Math.round(rawP));
      const lv = Math.max(5, Math.min(100, Math.round(valArr[idx] - pVal * 0.72)));
      const k = `${x},${y}`;
      if (pVal >= 3) tilePollution[k] = pVal;
      tileLandValue[k] = lv;
    }
  }

  let pollSum = 0;
  let lvSum = 0;
  let sampleCount = 0;
  for (const m of metas) {
    const k = m.footprintKeys[0];
    pollSum += tilePollution[k] ?? 0;
    lvSum += tileLandValue[k] ?? 42;
    sampleCount++;
  }
  const avgPollution = sampleCount > 0 ? Math.round(pollSum / sampleCount) : 0;
  const avgLandValue = sampleCount > 0 ? Math.round(lvSum / sampleCount) : 45;

  // ==================== 12. METADADOS POR COMPONENTE (INSPETOR DE SEGMENTOS) ====================
  const buildCompMeta = (
    graph: ReturnType<typeof buildGraphComponents>,
    producersByKey: Map<string, string[]>,
    compDemand: Map<number, number>,
    compBuildings: Map<number, number>
  ) => {
    const meta: Record<
      number,
      { producerNames: string[]; capacity: number; demand: number; buildings: number }
    > = {};
    const byKey: Record<string, number> = {};
    for (const [k, cid] of graph.compByKey.entries()) {
      byKey[k] = cid;
    }
    for (const [cid, nodes] of graph.compNodes.entries()) {
      const names: string[] = [];
      for (const nk of nodes) {
        const list = producersByKey.get(nk);
        if (list) names.push(...list);
      }
      meta[cid] = {
        producerNames: Array.from(new Set(names)),
        capacity: graph.compCapacity.get(cid) ?? 0,
        demand: compDemand.get(cid) ?? 0,
        buildings: compBuildings.get(cid) ?? 0,
      };
    }
    return { meta, byKey };
  };

  const powerInspect = buildCompMeta(powerGraph, powerProducersByKey, powerCompDemand, powerCompBuildings);
  const waterInspect = buildCompMeta(waterGraph, waterProducersByKey, waterCompDemand, waterCompBuildings);
  const sewageInspect = buildCompMeta(sewageGraph, sewageProducersByKey, sewageCompDemand, sewageCompBuildings);

  return {
    urbanNeedsEnabled,
    connectedRoadKeys,
    isolatedRoadKeys,
    energizedPowerKeys: powerGraph.activeKeys,
    disconnectedPowerKeys: powerGraph.disconnectedKeys,
    pressurizedWaterKeys: waterGraph.activeKeys,
    disconnectedWaterKeys: waterGraph.disconnectedKeys,
    activeSewageKeys: sewageGraph.activeKeys,
    disconnectedSewageKeys: sewageGraph.disconnectedKeys,
    activeInternetKeys: internetGraph.activeKeys,
    disconnectedInternetKeys: internetGraph.disconnectedKeys,
    power: powerSummary,
    water: waterSummary,
    sewage: sewageSummary,
    waste: wasteSummary,
    internet: internetSummary,
    services: {
      security: summarizeService(secFacs, secCov, secUncov),
      fire: summarizeService(fireFacs, fireCov, fireUncov),
      health: summarizeService(healthFacs, healthCov, healthUncov),
      education: summarizeService(eduFacs, eduCov, eduUncov),
      leisure: summarizeService(leisureFacs, leisureCov, leisureUncov),
      transit: summarizeService(transitFacs, transitCov, transitUncov),
    },
    weatherModifiers,
    roadCongestionByKey,
    tilePollution,
    tileLandValue,
    avgPollution,
    avgLandValue,
    powerCompMeta: powerInspect.meta,
    waterCompMeta: waterInspect.meta,
    sewageCompMeta: sewageInspect.meta,
    powerCompByKey: powerInspect.byKey,
    waterCompByKey: waterInspect.byKey,
    sewageCompByKey: sewageInspect.byKey,
    reports,
  };
}

export interface DistrictInfraSummary {
  inhabitants: number;
  maxCapacity: number;
  availableCapacity: number;
  powerConsumption: number;
  waterConsumption: number;
  sewageProduction: number;
  wasteProduction: number;
  internetCoveragePct: number;
  servicesCoveragePct: number;
  buildingsWithProblems: number;
  totalBuildings: number;
  avgPollution: number;
  avgLandValue: number;
}

/**
 * Integração completa da infraestrutura com o sistema de Distritos (Seção 16).
 */
export function computeDistrictInfraSummary(
  district: CustomDistrict,
  infraSim: CityInfraSimulation,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize: number
): DistrictInfraSummary {
  const seen = new Set<string>();
  let dPollSum = 0;
  let dValSum = 0;
  let dLandTiles = 0;
  for (const key of district.tileKeys) {
    const [x, y] = parseKey(key);
    if (x < 0 || y < 0 || x >= mapSize || y >= mapSize) continue;
    const tile = tiles[getTileIndex(x, y, mapSize)];
    if (tile?.buildingUid) seen.add(tile.buildingUid);
    if (tile && tile.terrain !== 'water') {
      dPollSum += infraSim.tilePollution[key] ?? 0;
      dValSum += infraSim.tileLandValue[key] ?? 42;
      dLandTiles++;
    }
  }

  let inhabitants = 0;
  let maxCapacity = 0;
  let powerConsumption = 0;
  let waterConsumption = 0;
  let sewageProduction = 0;
  let wasteProduction = 0;
  let internetOk = 0;
  let servicesOk = 0;
  let buildingsWithProblems = 0;
  let totalBuildings = 0;

  for (const uid of seen) {
    const b = buildings[uid];
    if (!b) continue;
    const def = BUILDING_MAP[b.defId];
    if (!def || def.isRoad) continue;
    totalBuildings++;
    inhabitants += b.residents ?? 0;
    const rep = infraSim.reports[uid];
    if (!rep) continue;
    maxCapacity += rep.maxPopulation;
    powerConsumption += rep.powerDemand;
    waterConsumption += rep.waterDemand;
    sewageProduction += rep.sewageGenerated;
    wasteProduction += rep.wasteGenerated;
    if (rep.internetConnected) internetOk++;
    const hasCoreServices = rep.needs
      .filter((n) => n.key === 'security' || n.key === 'health' || n.key === 'education')
      .some((n) => n.status === 'met');
    if (hasCoreServices) servicesOk++;
    if (rep.hasAnyProblem) buildingsWithProblems++;
  }

  return {
    inhabitants,
    maxCapacity,
    availableCapacity: Math.max(0, maxCapacity - inhabitants),
    powerConsumption,
    waterConsumption,
    sewageProduction,
    wasteProduction,
    internetCoveragePct: totalBuildings > 0 ? Math.round((internetOk / totalBuildings) * 100) : 0,
    servicesCoveragePct: totalBuildings > 0 ? Math.round((servicesOk / totalBuildings) * 100) : 0,
    buildingsWithProblems,
    totalBuildings,
    avgPollution: dLandTiles > 0 ? Math.round(dPollSum / dLandTiles) : 0,
    avgLandValue: dLandTiles > 0 ? Math.round(dValSum / dLandTiles) : 45,
  };
}
