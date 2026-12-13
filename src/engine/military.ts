import type { DistrictData, FactionId } from '../types/game';

/**
 * ARQUITETURA MODULAR — SISTEMA MILITAR (ETAPA 2)
 *
 * Este módulo define os contratos, facções, unidades, defesas e simulação
 * de combate urbano para expansão futura sem quebrar o núcleo city-builder.
 */

export interface FactionProfile {
  id: FactionId;
  name: string;
  color: string;
  isPlayer: boolean;
  aggression: number; // 0-1
}

export type MilitaryUnitType = 'infantry' | 'armored_car' | 'tank' | 'drone_squad';

export interface MilitaryUnit {
  id: string;
  type: MilitaryUnitType;
  factionId: FactionId;
  districtId: string;
  strength: number; // 0-100
  attackPower: number;
  defensePower: number;
}

export interface CombatSnapshot {
  id: string;
  districtId: string;
  attackerFaction: FactionId;
  defenderFaction: FactionId;
  attackerHealthPct: number;
  defenderHealthPct: number;
  casualtiesAttacker: number;
  casualtiesDefender: number;
  active: boolean;
}

export const FACTIONS: Record<FactionId, FactionProfile> = {
  player: {
    id: 'player',
    name: 'República Urbana (Você)',
    color: '#3b82f6',
    isPlayer: true,
    aggression: 0,
  },
  neutral: {
    id: 'neutral',
    name: 'Distrito Independente',
    color: '#94a3b8',
    isPlayer: false,
    aggression: 0.1,
  },
  rival_north: {
    id: 'rival_north',
    name: 'Sindicato do Norte',
    color: '#ef4444',
    isPlayer: false,
    aggression: 0.65,
  },
  rival_east: {
    id: 'rival_east',
    name: 'Coalizão Oriental',
    color: '#f97316',
    isPlayer: false,
    aggression: 0.5,
  },
};

export interface MilitarySystemState {
  phase2Enabled: boolean;
  units: MilitaryUnit[];
  activeCombats: CombatSnapshot[];
}

export function createInitialMilitaryState(): MilitarySystemState {
  return {
    phase2Enabled: false,
    units: [],
    activeCombats: [],
  };
}

/**
 * Calcula a prontidão defensiva total de um distrito com base em suas estruturas militares.
 */
export function getDistrictDefenseStatus(district: DistrictData): {
  label: string;
  score: number;
} {
  if (district.defenseRating >= 100) return { label: 'Fortificado', score: district.defenseRating };
  if (district.defenseRating >= 50) return { label: 'Guarnecido', score: district.defenseRating };
  if (district.defenseRating > 0) return { label: 'Patrulhado', score: district.defenseRating };
  return { label: 'Desprotegido', score: 0 };
}
