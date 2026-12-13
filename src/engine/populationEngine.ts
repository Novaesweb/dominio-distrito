import { BUILDING_MAP } from '../data/buildings';
import {
  DEFAULT_POPULATION_DISTRIBUTION,
  OPERATIONAL_STATE_LABELS,
  WORKPLACE_GROUP_LABELS,
  WORKPLACE_PRIORITY_ORDER,
  getBuildingPopulationSpec,
  getResidentialCapacityForLevel,
  getStaffCapacityForLevel,
} from '../data/populationConfig';
import type {
  BuildingDefinition,
  BuildingLaborReport,
  BuildingOperationalState,
  CityInfraSimulation,
  CityPopulationSimulation,
  CustomDistrict,
  PlacedBuilding,
  PopulationDistributionConfig,
  TileData,
  WorkplacePriorityGroup,
} from '../types/game';
import { getBuildingFootprint } from './footprint';
import { getTileIndex } from './mapGenerator';
import { roadsCanConnect } from './roadNetwork';

const ORTHO_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Divide a população total em 3 grupos usando números inteiros exatos
 * cuja soma é sempre igual à população total (Seção 5).
 */
export function distributePopulationGroups(
  totalPopulation: number,
  cfg: PopulationDistributionConfig = DEFAULT_POPULATION_DISTRIBUTION
): { workable: number; youth: number; retired: number } {
  const safePop = Math.max(0, Math.floor(totalPopulation));
  if (safePop === 0) return { workable: 0, youth: 0, retired: 0 };
  const workable = Math.floor(safePop * cfg.workablePct);
  const youth = Math.floor(safePop * cfg.youthPct);
  const retired = Math.max(0, safePop - workable - youth);
  return { workable, youth, retired };
}

/**
 * Mapeia cada tile de estrada para um ID de componente conectado real (Seção 11 & 18).
 */
export function computeRoadComponentMap(
  buildings: Record<string, PlacedBuilding>
): Map<string, number> {
  const roadVarByKey = new Map<string, string>();
  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (def?.isRoad) {
      roadVarByKey.set(`${b.x},${b.y}`, def.roadVariant ?? 'street');
    }
  }

  const compByKey = new Map<string, number>();
  let nextComp = 1;
  for (const startKey of roadVarByKey.keys()) {
    if (compByKey.has(startKey)) continue;
    const cid = nextComp++;
    const queue = [startKey];
    compByKey.set(startKey, cid);
    for (let qi = 0; qi < queue.length; qi++) {
      const k = queue[qi];
      const comma = k.indexOf(',');
      const x = Number(k.slice(0, comma));
      const y = Number(k.slice(comma + 1));
      const vA = roadVarByKey.get(k);
      for (const [dx, dy] of ORTHO_DIRS) {
        const nk = `${x + dx},${y + dy}`;
        if (!compByKey.has(nk) && roadsCanConnect(vA, roadVarByKey.get(nk))) {
          compByKey.set(nk, cid);
          queue.push(nk);
        }
      }
    }
  }
  return compByKey;
}

function getBuildingRoadComponentId(
  b: PlacedBuilding,
  def: BuildingDefinition,
  roadCompMap: Map<string, number>,
  connectedRoadKeys: Set<string>
): number | null {
  const { w, h } = getBuildingFootprint(def);
  for (let dy = -1; dy <= h; dy++) {
    for (let dx = -1; dx <= w; dx++) {
      const onBorder =
        ((dx === -1 || dx === w) && dy >= 0 && dy < h) ||
        ((dy === -1 || dy === h) && dx >= 0 && dx < w);
      if (!onBorder) continue;
      const rk = `${b.x + dx},${b.y + dy}`;
      if (connectedRoadKeys.has(rk)) {
        const cid = roadCompMap.get(rk);
        if (cid !== undefined) return cid;
      }
    }
  }
  return null;
}

export interface PopulationEvaluationResult {
  simulation: CityPopulationSimulation;
  updatedWorkersByUid: Record<string, number>;
}

/**
 * Motor agregado de População, Contratação Automática por Prioridade e Conectividade Viária,
 * Eficiência Operacional (0–100%), Estados das Construções e Satisfação da População (Parte 02).
 */
export function evaluateCityPopulation(
  buildings: Record<string, PlacedBuilding>,
  infraSim: CityInfraSimulation,
  enabled: boolean,
  prevTotalPopulation = 0,
  distCfg: PopulationDistributionConfig = DEFAULT_POPULATION_DISTRIBUTION,
  advanceHiring?: boolean
): PopulationEvaluationResult {
  const roadCompMap = computeRoadComponentMap(buildings);

  interface Entry {
    b: PlacedBuilding;
    def: BuildingDefinition;
    spec: ReturnType<typeof getBuildingPopulationSpec>;
    resCap: number;
    residents: number;
    staffCap: number;
    roadCompId: number | null;
    isNewWork: boolean;
    isEvolving: boolean;
    roadOk: boolean;
    powerOk: boolean;
    waterOk: boolean;
    sewageOk: boolean;
    internetOk: boolean;
    powerRequired: boolean;
    waterRequired: boolean;
    sewageRequired: boolean;
    internetRequired: boolean;
  }

  const entries: Entry[] = [];
  let totalPopulation = 0;
  let totalResidentialCapacity = 0;
  const popByRoadComp = new Map<number, number>();

  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (!def || def.isRoad) continue;
    const spec = getBuildingPopulationSpec(def);
    const isNewWork = Boolean(b.workMode === 'new' && b.upgradeDurationMs && b.upgradeDurationMs > 0);
    const isEvolving = Boolean(b.workMode === 'upgrade' && b.upgradeDurationMs && b.upgradeDurationMs > 0);
    const resCap = isNewWork ? 0 : getResidentialCapacityForLevel(def, b.level);
    const residents = isNewWork ? 0 : Math.max(0, Math.min(resCap, Math.round(b.residents ?? 0)));
    const staffCap = isNewWork ? 0 : getStaffCapacityForLevel(def, b.level);
    const roadCompId = getBuildingRoadComponentId(b, def, roadCompMap, infraSim.connectedRoadKeys);

    const isOffshore = Boolean(def.canBuildOnWater && !def.isRoad);
    const rep = infraSim.reports[b.uid];
    const needStatus = (k: string) => rep?.needs.find((n) => n.key === k);
    const roadOk = isOffshore || Boolean(rep?.roadConnected);
    const pNeed = needStatus('power');
    const wNeed = needStatus('water');
    const sNeed = needStatus('sewage');
    const iNeed = needStatus('internet');

    const powerRequired = !isOffshore && Boolean(pNeed?.requiredNow && (rep?.powerDemand ?? 0) > 0);
    const waterRequired = !isOffshore && Boolean(wNeed?.requiredNow && (rep?.waterDemand ?? 0) > 0);
    const sewageRequired = !isOffshore && Boolean(sNeed?.requiredNow && (rep?.sewageGenerated ?? 0) > 0);
    const internetRequired = !isOffshore && Boolean(iNeed?.requiredNow);

    const powerOk = !powerRequired || pNeed?.status === 'met' || pNeed?.status === 'partial';
    const waterOk = !waterRequired || wNeed?.status === 'met' || wNeed?.status === 'partial';
    const sewageOk = !sewageRequired || sNeed?.status === 'met' || sNeed?.status === 'partial';
    const internetOk = !internetRequired || iNeed?.status === 'met' || iNeed?.status === 'partial';

    totalPopulation += residents;
    totalResidentialCapacity += resCap;
    if (residents > 0 && roadCompId !== null) {
      popByRoadComp.set(roadCompId, (popByRoadComp.get(roadCompId) ?? 0) + residents);
    }

    entries.push({
      b,
      def,
      spec,
      resCap,
      residents,
      staffCap,
      roadCompId,
      isNewWork,
      isEvolving,
      roadOk,
      powerOk,
      waterOk,
      sewageOk,
      internetOk,
      powerRequired,
      waterRequired,
      sewageRequired,
      internetRequired,
    });
  }

  // Distribuição inteira exata da população (Seção 5)
  const groups = distributePopulationGroups(totalPopulation, distCfg);
  const workableTotal = groups.workable;

  // Trabalhadores disponíveis por componente viário conectado (soma <= workableTotal)
  const workableByComp = new Map<number, number>();
  let assignedWorkableToComps = 0;
  const compIds = Array.from(popByRoadComp.keys()).sort((a, b) => a - b);
  for (const cid of compIds) {
    const cPop = popByRoadComp.get(cid) ?? 0;
    const share = totalPopulation > 0 ? Math.floor((cPop / totalPopulation) * workableTotal) : 0;
    workableByComp.set(cid, share);
    assignedWorkableToComps += share;
  }
  // Distribui eventual resto de arredondamento para o maior componente viário conectado
  if (compIds.length > 0 && assignedWorkableToComps < workableTotal) {
    let largestCid = compIds[0];
    let largestPop = -1;
    for (const cid of compIds) {
      const cp = popByRoadComp.get(cid) ?? 0;
      if (cp > largestPop) {
        largestPop = cp;
        largestCid = cid;
      }
    }
    const connectedPopSum = Array.from(popByRoadComp.values()).reduce((s, v) => s + v, 0);
    if (connectedPopSum > 0) {
      const maxConnectedWorkable = Math.floor((connectedPopSum / Math.max(1, totalPopulation)) * workableTotal);
      const bonus = Math.max(0, maxConnectedWorkable - assignedWorkableToComps);
      workableByComp.set(largestCid, (workableByComp.get(largestCid) ?? 0) + bonus);
    }
  }

  // ==================== CONTRATAÇÃO AUTOMÁTICA COM PRIORIDADE & ESTABILIDADE (SEÇÃO 11) ====================
  const updatedWorkersByUid: Record<string, number> = {};
  const priorityIndex = (g: WorkplacePriorityGroup | null): number =>
    g ? WORKPLACE_PRIORITY_ORDER.indexOf(g) : 99;

  // Instalações elegíveis a contratar: têm vagas, têm conexão viária ativa (ou são embarcações/plataformas offshore) e não estão em construção inicial
  let primaryRoadCompId: number | null = null;
  let primaryRoadPop = -1;
  for (const cid of compIds) {
    const cp = popByRoadComp.get(cid) ?? 0;
    if (cp > primaryRoadPop) {
      primaryRoadPop = cp;
      primaryRoadCompId = cid;
    }
  }

  const workplaces = entries.filter((e) => e.staffCap > 0);
  const workplacesByComp = new Map<number, Entry[]>();

  for (const wp of workplaces) {
    if (!enabled) {
      // Quando a simulação de população/empregos está desativada (Modo Livre), não exige trabalhadores
      updatedWorkersByUid[wp.b.uid] = wp.staffCap;
      continue;
    }
    const effectiveCompId =
      wp.roadCompId !== null
        ? wp.roadCompId
        : wp.def.canBuildOnWater && !wp.def.isRoad
        ? primaryRoadCompId
        : null;
    if (wp.isNewWork || !wp.roadOk || effectiveCompId === null) {
      updatedWorkersByUid[wp.b.uid] = 0;
      continue;
    }
    const list = workplacesByComp.get(effectiveCompId) ?? [];
    list.push(wp);
    workplacesByComp.set(effectiveCompId, list);
  }

  if (enabled) {
    for (const [cid, list] of workplacesByComp.entries()) {
      const available = workableByComp.get(cid) ?? 0;
      // Ordena por prioridade (1..6) e estabilidade determinística por UID
      list.sort((a, b) => {
        const pa = priorityIndex(a.spec.priorityGroup);
        const pb = priorityIndex(b.spec.priorityGroup);
        if (pa !== pb) return pa - pb;
        return a.b.uid.localeCompare(b.b.uid);
      });

      // Passo 1: preserva funcionários já empregados para evitar rotatividade desnecessária
      let retainedTotal = 0;
      const alloc = new Map<string, number>();
      for (const wp of list) {
        const prevW = Math.max(0, Math.min(wp.staffCap, Math.round(wp.b.workers ?? 0)));
        alloc.set(wp.b.uid, prevW);
        retainedTotal += prevW;
      }

      // Passo 2: se a força de trabalho diminuiu, reduz primeiro dos grupos de MENOR prioridade
      if (retainedTotal > available) {
        let excess = retainedTotal - available;
        for (let i = list.length - 1; i >= 0 && excess > 0; i--) {
          const wp = list[i];
          const cur = alloc.get(wp.b.uid) ?? 0;
          if (cur > 0) {
            const cut = Math.min(cur, excess);
            alloc.set(wp.b.uid, cur - cut);
            excess -= cut;
          }
        }
        retainedTotal = available;
      }

      // Passo 3: distribui trabalhadores livres estritamente na ordem de prioridade (1 → 6)
      let freeWorkers = Math.max(0, available - retainedTotal);
      for (const wp of list) {
        if (freeWorkers <= 0) break;
        const cur = alloc.get(wp.b.uid) ?? 0;
        const need = wp.staffCap - cur;
        if (need > 0) {
          const hire = Math.min(need, freeWorkers, advanceHiring === undefined ? need : advanceHiring ? Math.max(1, Math.ceil(wp.staffCap * 0.08)) : 0);
          alloc.set(wp.b.uid, cur + hire);
          freeWorkers -= hire;
        }
      }

      for (const wp of list) {
        updatedWorkersByUid[wp.b.uid] = alloc.get(wp.b.uid) ?? 0;
      }
    }
  }

  // ==================== EFICIÊNCIA, ESTADOS & RESUMOS POR CATEGORIA (SEÇÕES 12, 13, 20) ====================
  const buildingReports: Record<string, BuildingLaborReport> = {};
  const jobsByCategory: Record<string, { label: string; filled: number; capacity: number }> = {};
  for (const g of WORKPLACE_PRIORITY_ORDER) {
    jobsByCategory[g] = { label: WORKPLACE_GROUP_LABELS[g], filled: 0, capacity: 0 };
  }

  let employedWorkers = 0;
  let totalJobSlots = 0;
  let buildingsMissingWorkers = 0;
  let utilitiesMissingWorkers = 0;
  let infraScoreSum = 0;
  let infraScoreCount = 0;

  for (const e of entries) {
    const activeWorkers = e.staffCap > 0 ? updatedWorkersByUid[e.b.uid] ?? 0 : 0;
    const openVacancies = Math.max(0, e.staffCap - activeWorkers);
    if (e.staffCap > 0 && !e.isNewWork) {
      totalJobSlots += e.staffCap;
      employedWorkers += activeWorkers;
      const gKey = e.spec.priorityGroup ?? 'commerce_business';
      if (jobsByCategory[gKey]) {
        jobsByCategory[gKey].filled += activeWorkers;
        jobsByCategory[gKey].capacity += e.staffCap;
      }
    }

    // Regra de inicialização (Seção 9): primeiras utilidades essenciais operam a 45% antes dos trabalhadores chegarem
    const isBootstrapEssential = Boolean(
      enabled && e.spec.isEssentialBootstrap && activeWorkers === 0 && e.roadOk && !e.isNewWork
    );

    const workerEfficiencyPct =
      e.staffCap <= 0
        ? 100
        : !enabled
        ? 100
        : isBootstrapEssential
        ? 45
        : Math.round((activeWorkers / e.staffCap) * 100);

    // Eficiência de infraestrutura
    let infraEfficiencyPct = 100;
    if (enabled && e.def.category !== 'decoration') {
      if (!e.roadOk) {
        infraEfficiencyPct = 0;
      } else if (!e.powerOk) {
        infraEfficiencyPct = 0;
      } else if (!e.waterOk) {
        infraEfficiencyPct = 20;
      } else {
        if (!e.sewageOk) infraEfficiencyPct -= 25;
        if (!e.internetOk) infraEfficiencyPct -= 15;
        infraEfficiencyPct = Math.max(25, infraEfficiencyPct);
      }
      infraScoreSum += infraEfficiencyPct;
      infraScoreCount++;
    }

    const operationalEfficiencyPct = e.isNewWork
      ? 0
      : Math.max(0, Math.min(100, Math.round((workerEfficiencyPct * infraEfficiencyPct) / 100)));

    // Estado operacional exato (Seção 13)
    let operationalState: BuildingOperationalState = 'normal_operation';
    if (e.isNewWork) {
      operationalState = 'under_construction';
    } else if (e.isEvolving) {
      operationalState = 'evolving';
    } else if (enabled && e.def.category !== 'decoration') {
      if (!e.roadOk) {
        operationalState = 'no_road';
      } else if (!e.powerOk) {
        operationalState = 'no_power';
      } else if (!e.waterOk) {
        operationalState = 'no_water';
      } else if (!e.sewageOk) {
        operationalState = 'no_sewage';
      } else if (e.resCap > 0 && e.residents === 0) {
        operationalState = 'awaiting_residents';
      } else if (e.staffCap > 0 && activeWorkers === 0 && !isBootstrapEssential) {
        operationalState = 'awaiting_workers';
      } else if (operationalEfficiencyPct === 0) {
        operationalState = 'halted';
      } else if (operationalEfficiencyPct < 85 || (e.staffCap > 0 && activeWorkers < e.staffCap)) {
        operationalState = 'partial_operation';
      } else {
        operationalState = 'normal_operation';
      }
    }

    if (enabled && e.staffCap > 0 && activeWorkers < e.staffCap && !e.isNewWork) {
      buildingsMissingWorkers++;
      if (e.spec.priorityGroup === 'essential_utility' || e.spec.priorityGroup === 'waste') {
        utilitiesMissingWorkers++;
      }
    }

    const occupancyRatePct = e.resCap > 0 ? Math.round((e.residents / e.resCap) * 100) : 0;
    const wageTotal = activeWorkers * e.spec.hourlyWagePerWorker;

    buildingReports[e.b.uid] = {
      uid: e.b.uid,
      residentialCapacity: e.resCap,
      residents: e.residents,
      occupancyRatePct,
      staffCapacity: e.staffCap,
      activeWorkers,
      openVacancies,
      workerEfficiencyPct,
      infraEfficiencyPct,
      operationalEfficiencyPct,
      operationalState,
      operationalStateLabel: OPERATIONAL_STATE_LABELS[operationalState],
      priorityGroup: e.spec.priorityGroup,
      roadComponentId: e.roadCompId,
      isBootstrapEssential,
      financialPrep: {
        maxHourlyRevenue: e.spec.maxHourlyRevenue,
        hourlyWagePerWorker: e.spec.hourlyWagePerWorker,
        hourlyMaintenanceCost: e.spec.hourlyMaintenanceCost,
        operationalExpenses: wageTotal + e.spec.hourlyMaintenanceCost,
        operationalEfficiency: operationalEfficiencyPct,
        occupancyRate: occupancyRatePct,
        staffCapacity: e.staffCap,
        activeWorkers,
      },
    };
  }

  const unemployedWorkers = Math.max(0, workableTotal - employedWorkers);
  const unemploymentRatePct =
    workableTotal > 0 ? Math.round((unemployedWorkers / workableTotal) * 100) : 0;
  const openJobVacancies = Math.max(0, totalJobSlots - employedWorkers);
  const availableHousing = Math.max(0, totalResidentialCapacity - totalPopulation);
  const occupancyRatePct =
    totalResidentialCapacity > 0
      ? Math.round((totalPopulation / totalResidentialCapacity) * 100)
      : 0;

  // ==================== SISTEMA DE SATISFAÇÃO (0% a 100% — SEÇÃO 14) ====================
  const ratioPct = (ok: number, bad: number, fallback: number) =>
    ok + bad > 0 ? Math.round((ok / (ok + bad)) * 100) : fallback;

  const fInfra = infraScoreCount > 0 ? Math.round(infraScoreSum / infraScoreCount) : 70;
  const fJobs = workableTotal > 0 ? Math.max(15, 100 - unemploymentRatePct) : 75;
  const fWaste = ratioPct(infraSim.waste.suppliedBuildings, infraSim.waste.unsuppliedBuildings, 75);
  const fSecurity = ratioPct(
    infraSim.services.security.coveredBuildings,
    infraSim.services.security.uncoveredBuildings,
    65
  );
  const fHealth = ratioPct(
    infraSim.services.health.coveredBuildings,
    infraSim.services.health.uncoveredBuildings,
    65
  );
  const fEducation = ratioPct(
    infraSim.services.education.coveredBuildings,
    infraSim.services.education.uncoveredBuildings,
    65
  );
  const fLeisure = ratioPct(
    infraSim.services.leisure.coveredBuildings,
    infraSim.services.leisure.uncoveredBuildings,
    65
  );
  const fHousing =
    totalResidentialCapacity === 0
      ? 60
      : occupancyRatePct < 92
      ? 90
      : 72;

  const baselineSatisfaction = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        fInfra * 0.24 +
          fJobs * 0.18 +
          fWaste * 0.1 +
          fSecurity * 0.12 +
          fHealth * 0.12 +
          fEducation * 0.1 +
          fLeisure * 0.08 +
          fHousing * 0.06
      )
    )
  );

  let satisfactionSum = 0;
  let weightedResidents = 0;
  for (const [uid, report] of Object.entries(buildingReports)) {
    if (report.residentialCapacity <= 0) continue;
    const needs = infraSim.reports[uid]?.needs ?? [];
    const pending = needs.filter(need => need.requiredNow && need.status === 'unmet');
    const available = needs.filter(need => need.status === 'met').length;
    const satisfaction = Math.min(100, Math.max(0, Math.round(baselineSatisfaction + available * 2 - pending.length * 7)));
    report.residentSatisfactionPct = satisfaction;
    report.residentialAttractivenessPct = satisfaction;
    report.residentialDemandNote = pending.length
      ? `Melhore ${pending[0].label.toLowerCase()} para atrair moradores.`
      : 'A residência tem condições para receber novos moradores.';
    satisfactionSum += satisfaction * report.residents;
    weightedResidents += report.residents;
  }
  const satisfactionPct = weightedResidents > 0 ? Math.round(satisfactionSum / weightedResidents) : baselineSatisfaction;

  return {
    simulation: {
      enabled,
      totalPopulation,
      totalResidentialCapacity,
      availableHousing,
      occupancyRatePct,
      workablePopulation: workableTotal,
      youthPopulation: groups.youth,
      retiredPopulation: groups.retired,
      employedWorkers,
      unemployedWorkers,
      unemploymentRatePct,
      totalJobSlots,
      openJobVacancies,
      satisfactionPct,
      satisfactionFactors: {
        infra: fInfra,
        jobs: fJobs,
        waste: fWaste,
        security: fSecurity,
        health: fHealth,
        education: fEducation,
        leisure: fLeisure,
        housing: fHousing,
        taxFuture: 0,
      },
      populationGrowthDelta: totalPopulation - prevTotalPopulation,
      jobsByCategory,
      buildingReports,
      buildingsMissingWorkers,
      utilitiesMissingWorkers,
    },
    updatedWorkersByUid,
  };
}

/**
 * Passo periódico gradual de chegada/saída de moradores (Seções 2 & 14):
 * - Nunca enche instantaneamente nem esvazia bruscamente.
 * - Residências sem infraestrutura básica permanecem desocupadas ou com ocupação reduzida.
 * - Preserva moradores durante evoluções e nunca ultrapassa a capacidade máxima.
 */
export function stepPopulationOccupancy(
  buildings: Record<string, PlacedBuilding>,
  infraSim: CityInfraSimulation,
  popSim: CityPopulationSimulation,
  free = false,
  tick = 0
): { nextBuildings: Record<string, PlacedBuilding>; changed: boolean; newlyFilledHomes: string[] } {
  if (!popSim.enabled) {
    return { nextBuildings: buildings, changed: false, newlyFilledHomes: [] };
  }

  let changed = false;
  const nextBuildings: Record<string, PlacedBuilding> = { ...buildings };
  const newlyFilledHomes: string[] = [];
  const hasJobsBonus = popSim.openJobVacancies > 0 || popSim.unemploymentRatePct < 20;


  for (const [uid, b] of Object.entries(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (!def || def.isRoad) continue;
    const isNewWork = Boolean(b.workMode === 'new' && b.upgradeDurationMs && b.upgradeDurationMs > 0);
    if (isNewWork) continue;

    const cap = getResidentialCapacityForLevel(def, b.level);
    if (cap <= 0) continue;

    const cur = Math.max(0, Math.min(cap, Math.round(b.residents ?? 0)));
    const rep = infraSim.reports[uid];
    const sat = popSim.buildingReports[uid]?.residentSatisfactionPct ?? popSim.satisfactionPct;
    const roadOk = Boolean(rep?.roadConnected);
    const pStatus = rep?.needs.find((n) => n.key === 'power')?.status;
    const wStatus = rep?.needs.find((n) => n.key === 'water')?.status;
    const sNeed = rep?.needs.find((n) => n.key === 'sewage');
    const powerOk = pStatus === 'met' || pStatus === 'partial';
    const waterOk = wStatus === 'met' || wStatus === 'partial';
    const sewageBlocked = Boolean(sNeed?.requiredNow && sNeed.status === 'unmet');

    let target = 0;
    if (!roadOk || (!powerOk && !waterOk)) {
      // Sem rua ou sem energia e água -> permanece desocupada
      target = 0;
    } else if (!powerOk || !waterOk) {
      // Apenas 1 utilidade básica -> ocupação muito reduzida (20%)
      target = Math.max(1, Math.floor(cap * 0.2));
    } else {
      // Infraestrutura básica OK -> escala com satisfação, esgoto, empregos e serviços
      let factor = 0.55 + (sat / 100) * 0.45;
      if (sewageBlocked) factor *= 0.65;
      if (hasJobsBonus) factor = Math.min(1, factor + 0.18);
      if (sat < 30) factor = Math.min(factor, 0.45);
      target = Math.max(1, Math.min(cap, Math.round(cap * factor)));
    }

    if (cur !== target) {
      const diff = target - cur;
      if (tick % (diff > 0 ? (free ? 2 : 4) : (free ? 16 : 12)) !== 0) continue;
      // Chegada e saída sempre graduais (nunca instantâneas nem quedas bruscas)
      const speedBonus = sat >= 70 && hasJobsBonus ? 0.28 : sat >= 50 ? 0.2 : 0.12;
      const step =
        diff > 0
          ? Math.max(1, Math.min(diff, Math.ceil(cap * speedBonus)))
          : -Math.max(1, Math.min(Math.abs(diff), Math.max(1, Math.ceil(cap * 0.08))));
      const nextRes = Math.max(0, Math.min(cap, cur + step));
      if (nextRes !== cur) {
        nextBuildings[uid] = { ...b, residents: nextRes };
        changed = true;
        if (cur < cap && nextRes === cap) {
          newlyFilledHomes.push(def.name);
        }
      }
    }
  }

  return { nextBuildings, changed, newlyFilledHomes };
}

export interface DistrictPopulationSummary {
  inhabitants: number;
  residentialCapacity: number;
  occupancyPct: number;
  residentWorkers: number;
  businessesCount: number;
  jobsFilled: number;
  jobsCapacity: number;
  openJobs: number;
  publicServicesCount: number;
  buildingsMissingWorkers: number;
  satisfactionPct: number;
}

/**
 * Resumo populacional e de empregos por Distrito (Seção 18).
 */
export function computeDistrictPopulationSummary(
  district: CustomDistrict,
  popSim: CityPopulationSimulation,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize: number
): DistrictPopulationSummary {
  const seen = new Set<string>();
  for (const key of district.tileKeys) {
    const comma = key.indexOf(',');
    const x = Number(key.slice(0, comma));
    const y = Number(key.slice(comma + 1));
    if (x < 0 || y < 0 || x >= mapSize || y >= mapSize) continue;
    const tile = tiles[getTileIndex(x, y, mapSize)];
    if (tile?.buildingUid) seen.add(tile.buildingUid);
  }

  let inhabitants = 0;
  let residentialCapacity = 0;
  let businessesCount = 0;
  let jobsFilled = 0;
  let jobsCapacity = 0;
  let publicServicesCount = 0;
  let buildingsMissingWorkers = 0;

  for (const uid of seen) {
    const b = buildings[uid];
    if (!b) continue;
    const def = BUILDING_MAP[b.defId];
    if (!def || def.isRoad) continue;
    const rep = popSim.buildingReports[uid];
    if (!rep) continue;

    inhabitants += rep.residents;
    residentialCapacity += rep.residentialCapacity;
    if (def.category === 'commercial' || def.category === 'industrial') businessesCount++;
    if (def.category === 'services') publicServicesCount++;
    if (rep.staffCapacity > 0) {
      jobsFilled += rep.activeWorkers;
      jobsCapacity += rep.staffCapacity;
      if (rep.activeWorkers < rep.staffCapacity) buildingsMissingWorkers++;
    }
  }

  const residentWorkers = distributePopulationGroups(inhabitants).workable;
  const occupancyPct =
    residentialCapacity > 0 ? Math.round((inhabitants / residentialCapacity) * 100) : 0;

  return {
    inhabitants,
    residentialCapacity,
    occupancyPct,
    residentWorkers,
    businessesCount,
    jobsFilled,
    jobsCapacity,
    openJobs: Math.max(0, jobsCapacity - jobsFilled),
    publicServicesCount,
    buildingsMissingWorkers,
    satisfactionPct: popSim.satisfactionPct,
  };
}
