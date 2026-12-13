import { getSectorEconomySpec } from '../data/economyCatalog';
import { BUILDING_MAP } from '../data/buildings';
import type { PlacedBuilding, TileData } from '../types/game';
import { getBuildingFootprint } from './footprint';

export interface ExpansionSector {
  id: string;
  row: number;
  col: number;
  name: string;
  tierLabel: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  /** Valores centralizados no catálogo econômico (gratuitos no Modo Livre) */
  futureRequirements: {
    moneyCost: number;
    minLevel: number;
    minPopulation: number;
  };
}

export interface SectorCharacteristics {
  sector: ExpansionSector;
  totalTiles: number;
  buildableTiles: number;
  waterTiles: number;
  sandTiles: number;
  fertileTiles: number;
  treeCount: number;
  hasRiverOrWater: boolean;
  vegetationLabel: string;
  terrainSummary: string;
  isAdjacentToUnlocked: boolean;
}

const SECTOR_NAMES: string[][] = [
  ['Planície Noroeste', 'Terras do Norte', 'Vale das Águas Norte'],
  ['Encosta Oeste', 'Núcleo Central', 'Orla Leste'],
  ['Campos Sudoeste', 'Horizonte Sul', 'Península Sudeste'],
];

const SECTOR_FUTURE_POP: number[][] = [
  [240, 100, 240],
  [100, 0, 100],
  [240, 100, 240],
];

export const STARTER_SECTOR_ID = 'sector_1_1';
const PARCEL_SIZE = 20;
const PARCEL_GRID = 12;

export function usesLandParcels(mapSize: number): boolean {
  return mapSize === 240;
}

export function getStarterSectorIds(mapSize: number): string[] {
  return usesLandParcels(mapSize)
    ? ['parcel_5_5', 'parcel_5_6', 'parcel_6_5', 'parcel_6_6']
    : [STARTER_SECTOR_ID];
}

/**
 * Divide o mapa inteiro (36x36, 48x48 ou 60x60) em 9 grandes setores conectados (3x3).
 * Todos pertencem à mesma cidade contínua — desbloquear um setor integra a área imediatamente.
 */
export function getExpansionSectors(mapSize: number): ExpansionSector[] {
  if (usesLandParcels(mapSize)) {
    return Array.from({ length: PARCEL_GRID * PARCEL_GRID }, (_, index) => {
      const row = Math.floor(index / PARCEL_GRID);
      const col = index % PARCEL_GRID;
      const id = `parcel_${row}_${col}`;
      const landSpec = getSectorEconomySpec(id);
      return {
        id, row, col,
        name: `Terreno ${String.fromCharCode(65 + row)}${col + 1}`,
        tierLabel: landSpec.label,
        minX: col * PARCEL_SIZE, maxX: (col + 1) * PARCEL_SIZE - 1,
        minY: row * PARCEL_SIZE, maxY: (row + 1) * PARCEL_SIZE - 1,
        width: PARCEL_SIZE, height: PARCEL_SIZE,
        futureRequirements: {
          moneyCost: landSpec.price,
          minLevel: landSpec.requiredLevel,
          minPopulation: 0,
        },
      };
    });
  }
  const step = Math.floor(mapSize / 3);
  const bounds = [
    [0, step - 1],
    [step, step * 2 - 1],
    [step * 2, mapSize - 1],
  ];
  const sectors: ExpansionSector[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const [minX, maxX] = bounds[col];
      const [minY, maxY] = bounds[row];
      const sectorId = `sector_${row}_${col}`;
      const landSpec = getSectorEconomySpec(sectorId);
      sectors.push({
        id: sectorId,
        row,
        col,
        name: SECTOR_NAMES[row][col],
        tierLabel: landSpec.label,
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        futureRequirements: {
          moneyCost: landSpec.price,
          minLevel: landSpec.requiredLevel,
          minPopulation: SECTOR_FUTURE_POP[row][col],
        },
      });
    }
  }
  return sectors;
}

export function getSectorIdForTile(x: number, y: number, mapSize: number): string {
  if (usesLandParcels(mapSize)) return `parcel_${Math.floor(y / PARCEL_SIZE)}_${Math.floor(x / PARCEL_SIZE)}`;
  const step = Math.floor(mapSize / 3);
  const col = x < step ? 0 : x < step * 2 ? 1 : 2;
  const row = y < step ? 0 : y < step * 2 ? 1 : 2;
  return `sector_${row}_${col}`;
}

export function isTileInUnlockedSector(
  x: number,
  y: number,
  mapSize: number,
  unlockedSectorIds: string[]
): boolean {
  if (!unlockedSectorIds || unlockedSectorIds.length === 0) return true;
  const sid = getSectorIdForTile(x, y, mapSize);
  return unlockedSectorIds.includes(sid);
}

/**
 * Para partidas salvas antigas (sem unlockedSectorIds), garante 100% de preservação:
 * desbloqueia o Núcleo Central + todos os setores que já possuam construções do jogador.
 */
export function inferUnlockedSectorsForLegacySave(
  buildings: Record<string, PlacedBuilding>,
  mapSize: number
): string[] {
  const set = new Set<string>(getStarterSectorIds(mapSize));
  for (const b of Object.values(buildings)) {
    set.add(getSectorIdForTile(b.x, b.y, mapSize));
  }
  return Array.from(set);
}

/** Converte setores 80×80 dos saves antigos, resguardando toda área ocupada pelo jogador. */
export function migrateUnlockedParcels(
  mapSize: number,
  previousIds: string[] | undefined,
  freeMode: boolean,
  purchasedIds: string[],
  buildings: Record<string, PlacedBuilding>,
  protectedTileKeys: string[],
): string[] {
  const validIds = new Set(getExpansionSectors(mapSize).map(sector => sector.id));
  const unlocked = new Set(getStarterSectorIds(mapSize));
  const addLegacySector = (id: string) => {
    const match = /^sector_([0-2])_([0-2])$/.exec(id);
    if (!match) return;
    const row = Number(match[1]) * 4;
    const col = Number(match[2]) * 4;
    for (let dr = 0; dr < 4; dr++) {
      for (let dc = 0; dc < 4; dc++) unlocked.add(`parcel_${row + dr}_${col + dc}`);
    }
  };
  for (const id of previousIds ?? []) {
    if (validIds.has(id)) unlocked.add(id);
    // Modo Livre antigo liberava tudo automaticamente; compras registradas serão preservadas abaixo.
    else if (!freeMode) addLegacySector(id);
  }
  for (const id of purchasedIds) {
    if (validIds.has(id)) unlocked.add(id);
    else if (id !== STARTER_SECTOR_ID) addLegacySector(id);
  }
  const protect = (x: number, y: number) => {
    if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < mapSize && y < mapSize) {
      unlocked.add(getSectorIdForTile(x, y, mapSize));
    }
  };
  for (const building of Object.values(buildings)) {
    // Vias regionais automáticas não entregam gratuitamente todos os arredores da cidade.
    if (building.uid.startsWith('entry_') && BUILDING_MAP[building.defId]?.isRoad) continue;
    const { w, h } = getBuildingFootprint(BUILDING_MAP[building.defId]);
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) protect(building.x + dx, building.y + dy);
    }
  }
  for (const key of protectedTileKeys) {
    const [x, y] = key.split(',').map(Number);
    protect(x, y);
  }
  return [...unlocked].filter(id => validIds.has(id));
}

export function analyzeSectorCharacteristics(
  sector: ExpansionSector,
  tiles: TileData[],
  mapSize: number,
  unlockedSectorIds: string[]
): SectorCharacteristics {
  let totalTiles = 0;
  let buildableTiles = 0;
  let waterTiles = 0;
  let sandTiles = 0;
  let fertileTiles = 0;
  let treeCount = 0;

  for (let y = sector.minY; y <= sector.maxY; y++) {
    for (let x = sector.minX; x <= sector.maxX; x++) {
      const tile = tiles[y * mapSize + x];
      if (!tile) continue;
      totalTiles++;
      if (tile.terrain === 'water') {
        waterTiles++;
      } else {
        if (!tile.buildingUid) buildableTiles++;
        if (tile.terrain === 'sand') sandTiles++;
        if (tile.terrain === 'fertile') fertileTiles++;
      }
      if (tile.hasNaturalTree) treeCount++;
    }
  }

  const treeRatio = totalTiles > 0 ? treeCount / totalTiles : 0;
  const vegetationLabel =
    treeRatio > 0.24
      ? `Densa (${treeCount} árvores)`
      : treeRatio > 0.08
      ? `Moderada (${treeCount} árvores)`
      : `Esparsa (${treeCount} árvores)`;

  let terrainSummary = 'Planície aberta de fácil expansão urbana';
  if (sandTiles > totalTiles * 0.35 && waterTiles > 6) {
    terrainSummary = 'Faixa costeira com praias arenosas e águas navegáveis';
  } else if (sandTiles > totalTiles * 0.45) {
    terrainSummary = 'Dunas arenosas ensolaradas com área de oásis';
  } else if (waterTiles > 10 && fertileTiles > 10) {
    terrainSummary = 'Margens férteis cortadas por rio navegável';
  } else if (fertileTiles > totalTiles * 0.25) {
    terrainSummary = 'Solo fértil arborizado ideal para bairros e parques';
  }

  const unlockedSet = new Set(unlockedSectorIds);
  const gridSize = usesLandParcels(mapSize) ? PARCEL_GRID : 3;
  const prefix = usesLandParcels(mapSize) ? 'parcel' : 'sector';
  const isAdjacentToUnlocked = [
    [sector.row - 1, sector.col],
    [sector.row + 1, sector.col],
    [sector.row, sector.col - 1],
    [sector.row, sector.col + 1],
  ].some(([r, c]) => r >= 0 && r < gridSize && c >= 0 && c < gridSize && unlockedSet.has(`${prefix}_${r}_${c}`));

  return {
    sector,
    totalTiles,
    buildableTiles,
    waterTiles,
    sandTiles,
    fertileTiles,
    treeCount,
    hasRiverOrWater: waterTiles > 0,
    vegetationLabel,
    terrainSummary,
    isAdjacentToUnlocked,
  };
}
