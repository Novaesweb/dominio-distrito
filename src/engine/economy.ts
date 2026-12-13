import { BUILDING_MAP } from '../data/buildings';
import { MAP_SIZE } from '../data/districts';
import type {
  CityAlert,
  CityDemand,
  CityTier,
  DistrictData,
  EconomySnapshot,
  PlacedBuilding,
  TaxRates,
  TileData,
} from '../types/game';
import { getBuildingFootprint, getFootprintCenter, getFootprintPerimeterNeighbors } from './footprint';
import { getTileIndex } from './mapGenerator';
import { computeMaritimeIncomeFactors } from './maritimeEconomy';

export const DEFAULT_TAX_RATES: TaxRates = {
  residential: 9,
  commercial: 9,
  industrial: 9,
};

export interface EconomyTickResult {
  snapshot: EconomySnapshot;
  updatedBuildings: Record<string, PlacedBuilding>;
  updatedDistricts: Record<string, DistrictData>;
  alerts: Array<{
    type: 'info' | 'success' | 'warning' | 'danger';
    title: string;
    message: string;
    key: string;
  }>;
}

function isAdjacentToRoad(
  x: number,
  y: number,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize: number,
  w: number,
  h: number
): boolean {
  for (const n of getFootprintPerimeterNeighbors(x, y, w, h, mapSize)) {
    const tile = tiles[getTileIndex(n.x, n.y, mapSize)];
    if (!tile?.buildingUid) continue;
    const b = buildings[tile.buildingUid];
    if (!b) continue;
    const def = BUILDING_MAP[b.defId];
    if (def?.isRoad && def.roadVariant !== 'highway') return true;
  }
  return false;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function resolveCityTier(population: number): { tier: CityTier; nextTierPop: number | null } {
  if (population >= 2000) return { tier: 'Megalópole', nextTierPop: null };
  if (population >= 900) return { tier: 'Metrópole', nextTierPop: 2000 };
  if (population >= 400) return { tier: 'Cidade Média', nextTierPop: 900 };
  if (population >= 150) return { tier: 'Cidade Pequena', nextTierPop: 400 };
  if (population >= 50) return { tier: 'Povoado', nextTierPop: 150 };
  return { tier: 'Vilarejo', nextTierPop: 50 };
}

/**
 * Executa um ciclo real da economia, demanda R/C/I, impostos, infraestrutura,
 * serviços, crescimento populacional, alertas e atualização das estatísticas dos distritos.
 */
export function runEconomyTick(
  currentMoney: number,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  districts: Record<string, DistrictData>,
  applyCashFlow: boolean,
  taxRates: TaxRates = DEFAULT_TAX_RATES,
  laborReports?: Record<string, { operationalEfficiencyPct: number }>
): EconomyTickResult {
  const buildingList = Object.values(buildings);
  const mapSize = Math.sqrt(tiles.length) || MAP_SIZE;

  // 1. Calcular produção e demanda total de energia, água e empregos por setor
  let powerProduced = 0;
  let powerConsumed = 0;
  let waterProduced = 0;
  let waterConsumed = 0;
  let jobs = 0;
  let commercialJobs = 0;
  let industrialJobs = 0;
  let populationCap = 0;
  let leisureCount = 0;

  // Coletar provedores de serviços para cálculo de cobertura por raio
  const serviceProviders: Array<{
    type: NonNullable<(typeof BUILDING_MAP)[string]['serviceType']>;
    x: number;
    y: number;
    radius: number;
  }> = [];

  for (const b of buildingList) {
    const def = BUILDING_MAP[b.defId];
    if (!def) continue;

    if (def.powerDelta > 0) powerProduced += def.powerDelta;
    else powerConsumed += Math.abs(def.powerDelta);

    if (def.waterDelta > 0) waterProduced += def.waterDelta;
    else waterConsumed += Math.abs(def.waterDelta);

    const levelMult = 1 + (b.level - 1) * 0.35;
    const effectiveJobs = Math.round(def.jobs * (def.category === 'commercial' || def.category === 'industrial' ? levelMult : 1));
    jobs += effectiveJobs;
    if (def.category === 'commercial') commercialJobs += effectiveJobs;
    if (def.category === 'industrial') industrialJobs += effectiveJobs;
    if (def.category === 'leisure') leisureCount += 1;

    populationCap += Math.round(def.populationCap * levelMult);

    if (def.serviceType && def.serviceRadius) {
      const fp = getBuildingFootprint(def);
      const center = getFootprintCenter(b.x, b.y, fp.w, fp.h);
      serviceProviders.push({
        type: def.serviceType,
        x: center.cx,
        y: center.cy,
        radius: def.serviceRadius,
      });
    }
  }

  const hasEnoughPower = powerProduced >= powerConsumed || powerConsumed === 0;
  const hasEnoughWater = waterProduced >= waterConsumed || waterConsumed === 0;
  const maritimeFactors = computeMaritimeIncomeFactors(tiles, buildingList, mapSize, building => {
    const fp = getBuildingFootprint(BUILDING_MAP[building.defId]);
    return isAdjacentToRoad(building.x, building.y, tiles, buildings, mapSize, fp.w, fp.h);
  }, building => {
    const def = BUILDING_MAP[building.defId];
    const laborEfficiency = (laborReports?.[building.uid]?.operationalEfficiencyPct ?? 100) / 100;
    return laborEfficiency * (def.powerDelta < 0 && !hasEnoughPower ? 0 : 1) * (def.waterDelta < 0 && !hasEnoughWater ? 0 : 1);
  });
  const powerRatio = powerConsumed === 0 ? 1 : Math.min(1, powerProduced / powerConsumed);
  const waterRatio = waterConsumed === 0 ? 1 : Math.min(1, waterProduced / waterConsumed);

  // Multiplicadores fiscais (9% = 1.0x)
  const resTaxMult = taxRates.residential / 9;
  const comTaxMult = taxRates.commercial / 9;
  const indTaxMult = taxRates.industrial / 9;

  // 2. Atualizar status de cada construção, crescimento residencial, receitas e despesas
  const updatedBuildings: Record<string, PlacedBuilding> = {};
  let totalPopulation = 0;
  let totalIncome = 0;
  let totalExpenses = 0;
  let happinessAccumulator = 0;
  let disconnectedBuildings = 0;

  const taxIncomeBreakdown = {
    residential: 0,
    commercial: 0,
    industrial: 0,
  };

  const expenseBreakdown = {
    roads: 0,
    utilities: 0,
    services: 0,
    leisure: 0,
    military: 0,
  };

  let residentialCount = 0;
  let healthCoveredRes = 0;
  let educationCoveredRes = 0;
  let safetyCoveredRes = 0;

  // Resetar agregadores dos distritos
  const updatedDistricts: Record<string, DistrictData> = {};
  for (const [id, d] of Object.entries(districts)) {
    updatedDistricts[id] = {
      ...d,
      population: 0,
      populationCap: 0,
      income: 0,
      expenses: 0,
      infrastructureScore: 0,
      buildingCount: 0,
      defenseRating: 0,
    };
  }

  const districtRoadCounts: Record<string, number> = {};
  const districtPoweredCounts: Record<string, number> = {};
  const districtNonRoadCounts: Record<string, number> = {};

  for (const b of buildingList) {
    const def = BUILDING_MAP[b.defId];
    if (!def) continue;

    const fp = getBuildingFootprint(def);
    const roadConnected =
      def.isRoad || def.canBuildOnWater || def.category === 'leisure'
        ? true
        : isAdjacentToRoad(b.x, b.y, tiles, buildings, mapSize, fp.w, fp.h);
    const powered = def.powerDelta >= 0 ? true : hasEnoughPower;
    const watered = def.waterDelta >= 0 ? true : hasEnoughWater;

    if (!def.isRoad && def.category !== 'leisure' && !roadConnected) {
      disconnectedBuildings++;
    }

    let residents = b.residents;

    const levelMult = 1 + (b.level - 1) * 0.35;
    const effectivePopCap = Math.round(def.populationCap * levelMult);

    if (def.category === 'residential' && effectivePopCap > 0) {
      residentialCount++;

      let hasHealth = false;
      let hasEdu = false;
      let hasSafety = false;
      let hasLeisure = false;

      const bCenter = getFootprintCenter(b.x, b.y, fp.w, fp.h);
      for (const sp of serviceProviders) {
        const dist = Math.hypot(sp.x - bCenter.cx, sp.y - bCenter.cy);
        if (dist <= sp.radius + Math.max(fp.w, fp.h) * 0.4) {
          if (sp.type === 'health') hasHealth = true;
          if (sp.type === 'education') hasEdu = true;
          if (
            sp.type === 'police' ||
            sp.type === 'fire' ||
            sp.type === 'civil_defense' ||
            sp.type === 'monitoring'
          ) {
            hasSafety = true;
          }
          if (sp.type === 'leisure') hasLeisure = true;
        }
      }

      if (hasHealth) healthCoveredRes++;
      if (hasEdu) educationCoveredRes++;
      if (hasSafety) safetyCoveredRes++;

      // Crescimento populacional acontece sempre que o tempo avança (tanto no Modo Livre quanto Prefeitura)
      if (applyCashFlow) {
        const taxGrowthPenalty = taxRates.residential >= 15 ? -0.1 : taxRates.residential <= 7 ? 0.06 : 0;
        if (roadConnected && powered && watered) {
          if (taxRates.residential >= 18) {
            // Imposto abusivo expulsa moradores
            residents = Math.max(1, residents - Math.max(1, Math.floor(effectivePopCap * 0.08)));
          } else {
            const serviceBoost = (hasHealth ? 1 : 0) + (hasEdu ? 1 : 0) + (hasLeisure ? 1 : 0);
            const rate = Math.max(0.04, 0.14 + serviceBoost * 0.04 + taxGrowthPenalty);
            const growthStep = Math.max(1, Math.ceil(effectivePopCap * rate));
            residents = Math.min(effectivePopCap, residents + growthStep);
          }
        } else if (roadConnected && (powered || watered)) {
          const partialCap = Math.max(1, Math.floor(effectivePopCap * 0.45));
          if (residents < partialCap) residents = Math.min(partialCap, residents + 1);
          else if (residents > partialCap) residents = Math.max(partialCap, residents - 1);
        } else if (!roadConnected) {
          const isolatedCap = Math.max(1, Math.floor(effectivePopCap * 0.2));
          residents = Math.min(isolatedCap, Math.max(1, residents));
        } else {
          residents = Math.max(1, residents - Math.max(1, Math.floor(effectivePopCap * 0.1)));
        }
      }
    }

    const updatedB: PlacedBuilding = {
      ...b,
      residents,
      powered,
      watered,
      roadConnected,
    };
    updatedBuildings[b.uid] = updatedB;

    // Calcular receita e manutenção desta construção
    let efficiency = (laborReports?.[b.uid]?.operationalEfficiencyPct ?? 100) / 100;
    if (!def.isRoad) {
      if (!roadConnected) efficiency *= 0.35;
      if (!powered) efficiency *= 0.4;
      if (!watered) efficiency *= 0.45;
    }

    let bIncome = 0;
    if (def.category === 'residential' && effectivePopCap > 0) {
      const occupancy = residents / effectivePopCap;
      bIncome = Math.round(def.taxIncome * levelMult * Math.max(0.2, occupancy) * efficiency * resTaxMult);
      taxIncomeBreakdown.residential += bIncome;
    } else if (def.taxIncome > 0) {
      const marketFactor = totalPopulation > 0 || populationCap > 0 ? 1 : 0.65;
      const sectorMult = def.category === 'commercial' ? comTaxMult : def.category === 'industrial' ? indTaxMult : 1;
      // Impostos muito altos reduzem atividade comercial/industrial
      const activityPenalty =
        def.category === 'commercial' && taxRates.commercial > 14
          ? 0.78
          : def.category === 'industrial' && taxRates.industrial > 15
          ? 0.8
          : 1;
      const maritimeFactor = maritimeFactors.get(b.uid) ?? 1;
      bIncome = Math.round(def.taxIncome * levelMult * efficiency * marketFactor * sectorMult * activityPenalty * maritimeFactor);
      if (def.category === 'commercial') taxIncomeBreakdown.commercial += bIncome;
      else if (def.category === 'industrial') taxIncomeBreakdown.industrial += bIncome;
    }

    const bExpense = def.maintenance;
    if (bExpense > 0) {
      if (def.isRoad) expenseBreakdown.roads += bExpense;
      else if (def.category === 'infrastructure') expenseBreakdown.utilities += bExpense;
      else if (def.category === 'services') expenseBreakdown.services += bExpense;
      else if (def.category === 'leisure') expenseBreakdown.leisure += bExpense;
      else if (def.category === 'military') expenseBreakdown.military += bExpense;
      else expenseBreakdown.utilities += bExpense;
    }

    totalPopulation += residents;
    totalIncome += bIncome;
    totalExpenses += bExpense;
    happinessAccumulator += def.happinessBonus;

    // Agregar ao distrito correspondente
    const tile = tiles[getTileIndex(b.x, b.y, mapSize)];
    if (tile && updatedDistricts[tile.districtId]) {
      const dist = updatedDistricts[tile.districtId];
      dist.population += residents;
      dist.populationCap += effectivePopCap;
      dist.income += bIncome;
      dist.expenses += bExpense;
      dist.buildingCount += 1;
      if (def.militaryDefense) {
        dist.defenseRating += def.militaryDefense;
      }
      if (def.isRoad) {
        districtRoadCounts[tile.districtId] = (districtRoadCounts[tile.districtId] || 0) + 1;
      } else {
        districtNonRoadCounts[tile.districtId] = (districtNonRoadCounts[tile.districtId] || 0) + 1;
        if (powered && watered && roadConnected) {
          districtPoweredCounts[tile.districtId] = (districtPoweredCounts[tile.districtId] || 0) + 1;
        }
      }
    }
  }

  // 3. Calcular coberturas, desemprego e felicidade global (0-100)
  const healthCoverage =
    residentialCount === 0 ? 100 : Math.round((healthCoveredRes / residentialCount) * 100);
  const educationCoverage =
    residentialCount === 0 ? 100 : Math.round((educationCoveredRes / residentialCount) * 100);
  const safetyCoverage =
    residentialCount === 0 ? 100 : Math.round((safetyCoveredRes / residentialCount) * 100);

  const workforce = Math.round(totalPopulation * 0.55);
  const unemployed = Math.max(0, workforce - jobs);

  // Impacto dos impostos na felicidade
  const avgTax = (taxRates.residential * 0.5 + taxRates.commercial * 0.25 + taxRates.industrial * 0.25);
  const taxHappinessDelta = (9 - avgTax) * 2.4;

  let happiness = 70;
  happiness += (powerRatio - 1) * 28;
  happiness += (waterRatio - 1) * 28;
  happiness += (healthCoverage - 50) * 0.14;
  happiness += (educationCoverage - 50) * 0.12;
  happiness += (safetyCoverage - 50) * 0.1;
  happiness += Math.max(-18, Math.min(22, happinessAccumulator * 0.7));
  happiness += taxHappinessDelta;

  if (totalPopulation > 20 && jobs < totalPopulation * 0.35) {
    happiness -= 8;
  }
  happiness = clamp(Math.round(happiness), 10, 100);

  // 4. Calcular Demanda R / C / I (-100 a +100) estilo CityRT / SimCity
  const occupancyRatio = populationCap > 0 ? totalPopulation / populationCap : 1;
  const jobSurplus = jobs - workforce;

  // Demanda Residencial: cresce se há empregos sobrando, cidade feliz, ou pouca moradia disponível
  let resDemand = 42;
  resDemand += clamp(jobSurplus * 1.4, -35, 45);
  resDemand += (occupancyRatio - 0.65) * 45;
  resDemand += (happiness - 65) * 0.85;
  resDemand += (9 - taxRates.residential) * 5.5;
  if (!hasEnoughPower) resDemand -= 18;
  if (!hasEnoughWater) resDemand -= 18;

  // Demanda Comercial: cresce conforme a população consome e com parques/lazer
  const targetComJobs = Math.max(8, Math.round(totalPopulation * 0.28));
  let comDemand = 24;
  comDemand += clamp((targetComJobs - commercialJobs) * 2.4, -40, 55);
  comDemand += Math.min(18, leisureCount * 3);
  comDemand += (9 - taxRates.commercial) * 5.2;
  if (totalPopulation < 6) comDemand = Math.min(comDemand, 28);

  // Demanda Industrial: cresce com mão de obra livre e necessidade de abastecer o comércio
  const targetIndJobs = Math.max(10, Math.round(totalPopulation * 0.32 + commercialJobs * 0.45));
  let indDemand = 28;
  indDemand += clamp((targetIndJobs - industrialJobs) * 2.1, -40, 52);
  indDemand += clamp(unemployed * 1.2, 0, 26);
  indDemand += (9 - taxRates.industrial) * 5.0;

  const demand: CityDemand = {
    residential: clamp(Math.round(resDemand), -100, 100),
    commercial: clamp(Math.round(comDemand), -100, 100),
    industrial: clamp(Math.round(indDemand), -100, 100),
  };

  // 5. Finalizar pontuação de infraestrutura e nível de desenvolvimento dos distritos
  for (const [id, dist] of Object.entries(updatedDistricts)) {
    const nonRoads = districtNonRoadCounts[id] || 0;
    const roads = districtRoadCounts[id] || 0;
    const serviced = districtPoweredCounts[id] || 0;

    if (nonRoads === 0 && roads === 0) {
      dist.infrastructureScore = 0;
      dist.developmentLevel = 1;
    } else {
      const roadScore = Math.min(30, roads * 3);
      const utilityScore = nonRoads === 0 ? 30 : Math.round((serviced / nonRoads) * 70);
      dist.infrastructureScore = Math.min(100, roadScore + utilityScore);

      if (dist.population >= 250 && dist.infrastructureScore >= 80) dist.developmentLevel = 5;
      else if (dist.population >= 120 && dist.infrastructureScore >= 65) dist.developmentLevel = 4;
      else if (dist.population >= 50 && dist.infrastructureScore >= 50) dist.developmentLevel = 3;
      else if (dist.buildingCount >= 5) dist.developmentLevel = 2;
      else dist.developmentLevel = 1;
    }
  }

  const netPerTick = totalIncome - totalExpenses;
  const nextMoney = applyCashFlow ? currentMoney + netPerTick : currentMoney;
  const { tier: cityTier, nextTierPop } = resolveCityTier(totalPopulation);

  // 6. Gerar alertas inteligentes e estruturados
  const activeAlerts: CityAlert[] = [];
  const alerts: EconomyTickResult['alerts'] = [];

  const pushAlert = (alert: CityAlert) => {
    activeAlerts.push(alert);
    alerts.push({
      key: alert.key,
      type: alert.severity,
      title: alert.title,
      message: alert.message,
    });
  };

  if (powerConsumed > powerProduced) {
    pushAlert({
      key: 'power_deficit',
      severity: 'danger',
      category: 'power',
      title: 'Falta de Energia',
      message: `Demanda (${powerConsumed} MW) supera a produção (${powerProduced} MW). Construa uma Usina de Energia ou Parque Eólico.`,
    });
  }
  if (waterConsumed > waterProduced) {
    pushAlert({
      key: 'water_deficit',
      severity: 'danger',
      category: 'water',
      title: 'Escassez de Água',
      message: `Consumo (${waterConsumed} m³) supera o abastecimento (${waterProduced} m³). Construa uma Estação de Água.`,
    });
  }
  if (disconnectedBuildings > 0) {
    pushAlert({
      key: 'disconnected_roads',
      severity: 'warning',
      category: 'roads',
      title: `${disconnectedBuildings} construção(ões) sem acesso à rua`,
      message: 'Conecte construções a uma Rua Urbana ou Avenida para liberar 100% da eficiência e crescimento.',
    });
  }
  if (residentialCount >= 3 && healthCoverage < 35) {
    pushAlert({
      key: 'need_hospital',
      severity: 'warning',
      category: 'health',
      title: 'Demanda por Saúde',
      message: `Cobertura hospitalar em ${healthCoverage}%. Construa um Hospital Municipal perto das áreas residenciais.`,
    });
  }
  if (residentialCount >= 3 && educationCoverage < 35) {
    pushAlert({
      key: 'need_school',
      severity: 'info',
      category: 'education',
      title: 'Demanda por Educação',
      message: `Cobertura escolar em ${educationCoverage}%. Uma Escola Pública aumenta a felicidade e os impostos.`,
    });
  }
  if (residentialCount >= 4 && safetyCoverage < 35) {
    pushAlert({
      key: 'need_safety',
      severity: 'info',
      category: 'safety',
      title: 'Reforçar Segurança e Bombeiros',
      message: `Cobertura de segurança em ${safetyCoverage}%. Construa uma Delegacia ou Corpo de Bombeiros.`,
    });
  }
  if (totalPopulation >= 25 && unemployed > Math.max(8, workforce * 0.35)) {
    pushAlert({
      key: 'need_jobs',
      severity: 'warning',
      category: 'jobs',
      title: 'Falta de Empregos',
      message: `${unemployed} moradores sem emprego. Construa Comércios, Escritórios ou Indústrias.`,
    });
  }
  if (buildingList.length >= 6 && netPerTick < 0) {
    pushAlert({
      key: 'budget_deficit',
      severity: 'warning',
      category: 'budget',
      title: 'Orçamento no Vermelho',
      message: `Saldo por ciclo de -$${Math.abs(netPerTick)}. Ajuste impostos na Prefeitura ou amplie zonas produtivas.`,
    });
  }

  return {
    snapshot: {
      money: nextMoney,
      population: totalPopulation,
      populationCap,
      jobs,
      unemployed,
      powerProduced,
      powerConsumed,
      waterProduced,
      waterConsumed,
      happiness,
      incomePerTick: totalIncome,
      expensesPerTick: totalExpenses,
      netPerTick,
      healthCoverage,
      educationCoverage,
      safetyCoverage,
      disconnectedBuildings,
      demand,
      cityTier,
      nextTierPop,
      taxIncomeBreakdown,
      expenseBreakdown,
      activeAlerts,
    },
    updatedBuildings,
    updatedDistricts,
    alerts,
  };
}
