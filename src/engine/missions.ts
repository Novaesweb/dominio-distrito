import { BUILDING_MAP } from '../data/buildings';
import type { BuildingInfraReport, EconomySnapshot, PlacedBuilding } from '../types/game';

export interface CityMissionProgress {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  rewardMoney: number;
  completed: boolean;
  claimed: boolean;
}

interface MissionDef {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardMoney: number;
  measure: (
    buildings: Record<string, PlacedBuilding>,
    economy: EconomySnapshot,
    reports?: Record<string, BuildingInfraReport>
  ) => number;
}

const SURVIVAL_STARTER_MISSIONS: MissionDef[] = [
  {
    id: 'survival_connected_home',
    title: 'Primeiras famílias',
    description: 'Tenha uma moradia concluída com moradores e acesso a uma rua.',
    target: 1,
    rewardMoney: 1_000,
    measure: (buildings, _economy, reports) =>
      Object.values(buildings).filter((building) =>
        building.workMode !== 'new' && building.residents > 0 &&
        BUILDING_MAP[building.defId]?.category === 'residential' &&
        reports?.[building.uid]?.roadConnected
      ).length,
  },
  {
    id: 'survival_first_jobs',
    title: 'Empregos no bairro',
    description: 'Abra duas vagas em comércios ou indústrias concluídos e ligados à rua. A Padaria Sabor & Tradição pode atender à meta.',
    target: 2,
    rewardMoney: 1_500,
    measure: (buildings, _economy, reports) =>
      Object.values(buildings).reduce((jobs, building) => {
        const category = BUILDING_MAP[building.defId]?.category;
        const report = reports?.[building.uid];
        if (building.workMode === 'new' || !report?.roadConnected || (category !== 'commercial' && category !== 'industrial')) {
          return jobs;
        }
        return jobs + report.maxJobs;
      }, 0),
  },
  {
    id: 'survival_connected_utilities',
    title: 'Água e energia em casa',
    description: 'Abasteça uma moradia concluída e ligada à rua com água e energia pelas redes do bairro.',
    target: 1,
    rewardMoney: 2_000,
    measure: (buildings, _economy, reports) =>
      Object.values(buildings).filter((building) => {
        const report = reports?.[building.uid];
        if (building.workMode === 'new' || BUILDING_MAP[building.defId]?.category !== 'residential' || !report?.roadConnected) {
          return false;
        }
        return report.powerNetworkId !== null && report.waterNetworkId !== null &&
          report.needs.some((need) => need.key === 'power' && need.status === 'met') &&
          report.needs.some((need) => need.key === 'water' && need.status === 'met');
      }).length,
  },
];

const MISSION_DEFS: MissionDef[] = [
  {
    id: 'roads_starter',
    title: 'Malha Viária Inicial',
    description: 'Construa pelo menos 6 trechos de rua, avenida ou rodovia.',
    target: 6,
    rewardMoney: 500,
    measure: (buildings) =>
      Object.values(buildings).filter((b) => BUILDING_MAP[b.defId]?.isRoad).length,
  },
  {
    id: 'pop_60',
    title: 'Primeiro Bairro Vivo',
    description: 'Alcance 60 habitantes morando na sua cidade.',
    target: 60,
    rewardMoney: 800,
    measure: (_b, eco) => eco.population,
  },
  {
    id: 'public_service_1',
    title: 'Cuidado com o Cidadão',
    description: 'Construa 1 Serviço Público (Hospital, Escola, Delegacia ou Bombeiros).',
    target: 1,
    rewardMoney: 1000,
    measure: (buildings) =>
      Object.values(buildings).filter((b) => BUILDING_MAP[b.defId]?.category === 'services').length,
  },
  {
    id: 'leisure_2',
    title: 'Cidade Verde e Lazer',
    description: 'Instale 2 parques, praças ou áreas de esporte/lazer.',
    target: 2,
    rewardMoney: 900,
    measure: (buildings) =>
      Object.values(buildings).filter((b) => BUILDING_MAP[b.defId]?.category === 'leisure').length,
  },
  {
    id: 'economy_mix',
    title: 'Motor Econômico',
    description: 'Construa ao menos 3 estabelecimentos de Comércio ou Indústria.',
    target: 3,
    rewardMoney: 1200,
    measure: (buildings) =>
      Object.values(buildings).filter((b) => {
        const cat = BUILDING_MAP[b.defId]?.category;
        return cat === 'commercial' || cat === 'industrial';
      }).length,
  },
  {
    id: 'bridge_cross',
    title: 'Travessia nas Águas',
    description: 'Construa pelo menos 1 trecho de Ponte sobre rios ou mar.',
    target: 1,
    rewardMoney: 1500,
    measure: (buildings) =>
      Object.values(buildings).filter((b) => BUILDING_MAP[b.defId]?.roadVariant === 'bridge').length,
  },
  {
    id: 'pop_300_happy',
    title: 'Cidade Próspera',
    description: 'Alcance 300 habitantes mantendo a felicidade em 75% ou mais.',
    target: 300,
    rewardMoney: 2500,
    measure: (_b, eco) => (eco.happiness >= 75 ? eco.population : Math.min(299, eco.population)),
  },
  {
    id: 'city_evolution',
    title: 'Metrópole em Ascensão',
    description: 'Tenha 25+ construções e evolua pelo menos 1 imóvel acima do Nível 1.',
    target: 25,
    rewardMoney: 4000,
    measure: (buildings) => {
      const list = Object.values(buildings);
      const nonRoads = list.filter((b) => !BUILDING_MAP[b.defId]?.isRoad);
      const hasEvolved = nonRoads.some((b) => b.level > 1);
      return hasEvolved ? nonRoads.length : Math.min(24, nonRoads.length);
    },
  },
];

export function evaluateCityMissions(
  buildings: Record<string, PlacedBuilding>,
  economy: EconomySnapshot,
  claimedIds: string[],
  survival = false,
  reports?: Record<string, BuildingInfraReport>
): CityMissionProgress[] {
  const claimedSet = new Set(claimedIds);
  const missions = survival ? [...SURVIVAL_STARTER_MISSIONS, ...MISSION_DEFS] : MISSION_DEFS;
  return missions.map((m) => {
    const raw = Math.max(0, Math.floor(m.measure(buildings, economy, reports)));
    const current = Math.min(m.target, raw);
    const completed = raw >= m.target;
    return {
      id: m.id,
      title: m.title,
      description: m.description,
      current,
      target: m.target,
      rewardMoney: m.rewardMoney,
      completed,
      claimed: claimedSet.has(m.id),
    };
  });
}

export function getMissionById(id: string, survival = false): MissionDef | undefined {
  return MISSION_DEFS.find((m) => m.id === id) ??
    (survival ? SURVIVAL_STARTER_MISSIONS.find((m) => m.id === id) : undefined);
}
