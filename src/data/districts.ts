import type { DistrictData } from '../types/game';

export const MAP_SIZE = 36; // 36x36 = 1,296 tiles — ótima escala com alto FPS e 4 grandes distritos de 18x18 (ou 9 distritos de 12x12)

export interface DistrictTemplate {
  id: string;
  name: string;
  color: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

// 9 Distritos organizados em 3x3 de 12x12 tiles cada (total 36x36)
export const DISTRICT_TEMPLATES: DistrictTemplate[] = [
  { id: 'dist_norte', name: 'Alto do Horizonte', color: '#38bdf8', minX: 0, maxX: 11, minY: 0, maxY: 11 },
  { id: 'dist_centro_norte', name: 'Jardim Imperial', color: '#34d399', minX: 12, maxX: 23, minY: 0, maxY: 11 },
  { id: 'dist_nordeste', name: 'Distrito Industrial Leste', color: '#fbbf24', minX: 24, maxX: 35, minY: 0, maxY: 11 },

  { id: 'dist_oeste', name: 'Vila Nova', color: '#a78bfa', minX: 0, maxX: 11, minY: 12, maxY: 23 },
  { id: 'dist_centro', name: 'Centro Cívico', color: '#60a5fa', minX: 12, maxX: 23, minY: 12, maxY: 23 },
  { id: 'dist_leste', name: 'Parque das Águas', color: '#2dd4bf', minX: 24, maxX: 35, minY: 12, maxY: 23 },

  { id: 'dist_sudoeste', name: 'Bairro Operário', color: '#fb923c', minX: 0, maxX: 11, minY: 24, maxY: 35 },
  { id: 'dist_sul', name: 'Bela Vista', color: '#f472b6', minX: 12, maxX: 23, minY: 24, maxY: 35 },
  { id: 'dist_sudeste', name: 'Forte da Fronteira', color: '#f87171', minX: 24, maxX: 35, minY: 24, maxY: 35 },
];

export function createInitialDistricts(): Record<string, DistrictData> {
  const result: Record<string, DistrictData> = {};
  for (const t of DISTRICT_TEMPLATES) {
    result[t.id] = {
      ...t,
      population: 0,
      populationCap: 0,
      income: 0,
      expenses: 0,
      infrastructureScore: 0,
      developmentLevel: 1,
      buildingCount: 0,
      factionId: 'player',
      defenseRating: 0,
      garrisonStrength: 0,
      underAttack: false,
    };
  }
  return result;
}

export function getDistrictIdForCoord(x: number, y: number): string {
  for (const t of DISTRICT_TEMPLATES) {
    if (x >= t.minX && x <= t.maxX && y >= t.minY && y <= t.maxY) {
      return t.id;
    }
  }
  return DISTRICT_TEMPLATES[4].id;
}
