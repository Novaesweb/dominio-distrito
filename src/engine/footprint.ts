import { MAP_SIZE } from '../data/districts';
import type { BuildingDefinition, BuildingRotation } from '../types/game';

export interface FootprintSize {
  w: number;
  h: number;
}

export function getBuildingFootprint(def?: BuildingDefinition | null): FootprintSize {
  if (!def) return { w: 1, h: 1 };
  return {
    w: Math.max(1, def.footprintW ?? 1),
    h: Math.max(1, def.footprintH ?? 1),
  };
}

export function formatFootprint(def?: BuildingDefinition | null): string {
  const { w, h } = getBuildingFootprint(def);
  return `${w}×${h}`;
}

export function getFootprintTiles(
  x: number,
  y: number,
  w: number,
  h: number
): Array<{ x: number; y: number }> {
  const result: Array<{ x: number; y: number }> = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      result.push({ x: x + dx, y: y + dy });
    }
  }
  return result;
}

export function getFootprintCenter(x: number, y: number, w: number, h: number): { cx: number; cy: number } {
  return {
    cx: x + (w - 1) / 2,
    cy: y + (h - 1) / 2,
  };
}

/**
 * Converte o tile sob o cursor (gx, gy) na coordenada âncora (canto norte)
 * para centralizar construções multi-terreno diretamente sob o ponteiro do mouse.
 */
export function getCenteredPlacementOrigin(
  gx: number,
  gy: number,
  w: number,
  h: number
): { x: number; y: number } {
  return {
    x: gx - Math.floor((w - 1) / 2),
    y: gy - Math.floor((h - 1) / 2),
  };
}

export interface PerimeterNeighbor {
  x: number;
  y: number;
  rot: BuildingRotation;
}

/**
 * Retorna todos os terrenos imediatamente adjacentes ao perímetro externo de uma
 * construção de tamanho w x h, junto com a orientação correspondente (0=SE, 1=SW, 2=NW, 3=NE).
 */
export function getFootprintPerimeterNeighbors(
  x: number,
  y: number,
  w: number,
  h: number,
  mapSize = MAP_SIZE
): PerimeterNeighbor[] {
  const out: PerimeterNeighbor[] = [];

  // SE (x + w, y..y+h-1) -> rot 0
  if (x + w < mapSize) {
    for (let dy = 0; dy < h; dy++) {
      const ny = y + dy;
      if (ny >= 0 && ny < mapSize) out.push({ x: x + w, y: ny, rot: 0 });
    }
  }
  // SW (x..x+w-1, y + h) -> rot 1
  if (y + h < mapSize) {
    for (let dx = 0; dx < w; dx++) {
      const nx = x + dx;
      if (nx >= 0 && nx < mapSize) out.push({ x: nx, y: y + h, rot: 1 });
    }
  }
  // NW (x - 1, y..y+h-1) -> rot 2
  if (x - 1 >= 0) {
    for (let dy = 0; dy < h; dy++) {
      const ny = y + dy;
      if (ny >= 0 && ny < mapSize) out.push({ x: x - 1, y: ny, rot: 2 });
    }
  }
  // NE (x..x+w-1, y - 1) -> rot 3
  if (y - 1 >= 0) {
    for (let dx = 0; dx < w; dx++) {
      const nx = x + dx;
      if (nx >= 0 && nx < mapSize) out.push({ x: nx, y: y - 1, rot: 3 });
    }
  }

  return out;
}
