import { BUILDING_MAP } from '../data/buildings';
import type {
  CustomDistrict,
  CustomDistrictType,
  PlacedBuilding,
  TileData,
} from '../types/game';
import { getTileIndex } from './mapGenerator';

export const CUSTOM_DISTRICT_TYPE_META: Record<
  CustomDistrictType,
  { label: string; defaultColor: string }
> = {
  residential: { label: 'Residencial', defaultColor: '#10b981' },
  commercial: { label: 'Comercial', defaultColor: '#3b82f6' },
  business: { label: 'Empresarial', defaultColor: '#6366f1' },
  industrial: { label: 'Industrial', defaultColor: '#f97316' },
  tourist: { label: 'Turístico', defaultColor: '#06b6d4' },
  luxury: { label: 'Luxo', defaultColor: '#f59e0b' },
  military: { label: 'Militar', defaultColor: '#ef4444' },
  custom: { label: 'Personalizado', defaultColor: '#ec4899' },
};

export const DISTRICT_COLOR_PALETTE = [
  '#10b981',
  '#3b82f6',
  '#6366f1',
  '#f97316',
  '#06b6d4',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#a855f7',
  '#84cc16',
];

export interface CustomDistrictStats {
  totalTiles: number;
  occupiedTiles: number;
  availableTiles: number;
  waterTiles: number;
  buildingCount: number;
  activeWorksCount: number;
  population: number;
}

export function computeCustomDistrictStats(
  district: CustomDistrict,
  tiles: TileData[],
  buildings: Record<string, PlacedBuilding>,
  mapSize: number
): CustomDistrictStats {
  let occupiedTiles = 0;
  let availableTiles = 0;
  let waterTiles = 0;
  const seenBuildingUids = new Set<string>();

  for (const key of district.tileKeys) {
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= mapSize || y >= mapSize) {
      continue;
    }
    const tile = tiles[getTileIndex(x, y, mapSize)];
    if (!tile) continue;
    if (tile.terrain === 'water') {
      waterTiles++;
    } else if (tile.buildingUid) {
      occupiedTiles++;
      seenBuildingUids.add(tile.buildingUid);
    } else {
      availableTiles++;
    }
  }

  let buildingCount = 0;
  let activeWorksCount = 0;
  let population = 0;

  for (const uid of seenBuildingUids) {
    const b = buildings[uid];
    if (!b) continue;
    const def = BUILDING_MAP[b.defId];
    if (!def || def.isRoad) continue;
    buildingCount++;
    population += b.residents ?? 0;
    if (b.upgradeDurationMs && (b.workElapsedMs != null || b.upgradeStartedAt != null)) {
      activeWorksCount++;
    }
  }

  return {
    totalTiles: district.tileKeys.length,
    occupiedTiles,
    availableTiles,
    waterTiles,
    buildingCount,
    activeWorksCount,
    population,
  };
}
