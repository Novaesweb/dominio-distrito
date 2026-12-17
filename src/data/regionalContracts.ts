import type { CityInfraSimulation, EconomySnapshot, PlacedBuilding } from '../types/game';
import { BUILDING_MAP } from './buildings';

export interface RegionalContract {
  id: string;
  partnerCity: string;
  title: string;
  description: string;
  rewardCredits: number;
  rewardXp: number;
  evaluate: (
    economy: EconomySnapshot,
    infra: CityInfraSimulation,
    buildings: Record<string, PlacedBuilding>
  ) => { current: number; target: number; completed: boolean; unit: string };
}

export const REGIONAL_CONTRACTS: RegionalContract[] = [
  {
    id: 'export_clean_power',
    partnerCity: 'Baía do Sol',
    title: 'Exportação de Energia Limpa',
    description: 'Mantenha pelo menos 120 MW de sobra de energia para abastecer a cidade vizinha.',
    rewardCredits: 4500,
    rewardXp: 120,
    evaluate: (_e, infra) => {
      const surplus = Math.max(0, Math.round(infra.power.produced - infra.power.consumed));
      return { current: surplus, target: 120, completed: surplus >= 120, unit: 'MW' };
    },
  },
  {
    id: 'water_reserve',
    partnerCity: 'Serra Verde',
    title: 'Reserva Hídrica Regional',
    description: 'Garanta 150 m³ de excedente de água tratada na rede municipal.',
    rewardCredits: 4200,
    rewardXp: 110,
    evaluate: (_e, infra) => {
      const surplus = Math.max(0, Math.round(infra.water.produced - infra.water.consumed));
      return { current: surplus, target: 150, completed: surplus >= 150, unit: 'm³' };
    },
  },
  {
    id: 'happy_metropolis',
    partnerCity: 'Porto Esmeralda',
    title: 'Selo Cidade Modelo',
    description: 'Alcance 82% de felicidade com pelo menos 80 habitantes na cidade.',
    rewardCredits: 6000,
    rewardXp: 180,
    evaluate: (economy) => {
      const hap = Math.round(economy.happiness);
      const ok = hap >= 82 && economy.population >= 80;
      return { current: hap, target: 82, completed: ok, unit: '%' };
    },
  },
  {
    id: 'industrial_export',
    partnerCity: 'Distrito Atlântico',
    title: 'Encomenda de Bens & Empregos',
    description: 'Gere pelo menos 60 vagas de emprego ativas em comércios e indústrias.',
    rewardCredits: 5200,
    rewardXp: 150,
    evaluate: (economy) => {
      const jobs = Math.round(economy.jobs);
      return { current: jobs, target: 60, completed: jobs >= 60, unit: 'vagas' };
    },
  },
  {
    id: 'green_parks',
    partnerCity: 'Vale das Palmeiras',
    title: 'Corredor Ecológico & Lazer',
    description: 'Construa 5 áreas de lazer ou praças para impulsionar o turismo regional.',
    rewardCredits: 3800,
    rewardXp: 100,
    evaluate: (_e, _i, buildings) => {
      const count = Object.values(buildings).filter((b) => BUILDING_MAP[b.defId]?.category === 'leisure').length;
      return { current: count, target: 5, completed: count >= 5, unit: 'praças' };
    },
  },
  {
    id: 'clean_sanitation',
    partnerCity: 'Costa Dourada',
    title: 'Saneamento 100% Tratado',
    description: 'Trate pelo menos 180 m³ de esgoto com 0 construções sem cobertura.',
    rewardCredits: 5500,
    rewardXp: 160,
    evaluate: (_e, infra) => {
      const cap = Math.round(infra.sewage.produced);
      const ok = cap >= 180 && infra.sewage.unsuppliedBuildings === 0;
      return { current: cap, target: 180, completed: ok, unit: 'm³' };
    },
  },
];

const claimedKey = (cityName: string) =>
  `dd:regional_contracts_v1:${cityName.trim().toLowerCase() || 'default'}`;

export function loadClaimedContracts(cityName: string): string[] {
  try {
    const raw = localStorage.getItem(claimedKey(cityName));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function markContractClaimed(cityName: string, contractId: string): string[] {
  const next = [...new Set([...loadClaimedContracts(cityName), contractId])];
  try {
    localStorage.setItem(claimedKey(cityName), JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
