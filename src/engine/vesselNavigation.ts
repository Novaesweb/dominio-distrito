import type { PlacedBuilding, TileData } from '../types/game';
import { gridToWorld } from './isoMath';
import { BUILDING_MAP } from '../data/buildings';
import { getBuildingFootprint } from './footprint';
import { MARITIME_TERMINAL_BY_VESSEL } from './maritimeEconomy';

export function buildVesselPath(b: PlacedBuilding, w: number, h: number, tiles: TileData[], size: number, terminals: readonly PlacedBuilding[] = []): Array<{ x: number; y: number }> {
  const origin = gridToWorld(b.x, b.y);
  const key = (x: number, y: number) => y * size + x;
  const start = key(b.x, b.y);
  const queue = [{ x: b.x, y: b.y, distance: 0 }];
  const parent = new Map<number, number | null>([[start, null]]);
  const fits = (x: number, y: number) => {
    if (x < 0 || y < 0 || x + w > size || y + h > size) return false;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const tile = tiles[key(x + dx, y + dy)];
        if (!tile || tile.terrain !== 'water' || (tile.buildingUid && tile.buildingUid !== b.uid)) return false;
      }
    }
    return true;
  };
  if (!fits(b.x, b.y)) return [];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.distance >= 24) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const x = current.x + dx;
      const y = current.y + dy;
      const next = key(x, y);
      if (!fits(x, y) || parent.has(next)) continue;
      parent.set(next, key(current.x, current.y));
      queue.push({ x, y, distance: current.distance + 1 });
    }
  }
  // Escolhe um percurso longo dentro da água, respeitando a largura do casco.
  const nearbyTerminals = terminals
    .filter(t => t.defId === MARITIME_TERMINAL_BY_VESSEL[b.defId] && t.workMode !== 'new' &&
      Math.abs(t.x - b.x) + Math.abs(t.y - b.y) <= 24)
    .map(t => ({ x: t.x, y: t.y, ...getBuildingFootprint(BUILDING_MAP[t.defId]) }));
  const dock = queue.find(point => point.distance > 0 && nearbyTerminals.some(t => {
    const adjacentX = point.x + w === t.x || t.x + t.w === point.x;
    const adjacentY = point.y + h === t.y || t.y + t.h === point.y;
    const overlapX = point.x < t.x + t.w && t.x < point.x + w;
    const overlapY = point.y < t.y + t.h && t.y < point.y + h;
    return (adjacentX && overlapY) || (adjacentY && overlapX);
  }));
  const far = dock ?? queue.reduce((best, point) =>
    Math.hypot(point.x - b.x, point.y - b.y) > Math.hypot(best.x - b.x, best.y - b.y) ? point : best);
  const path: Array<{ x: number; y: number }> = [];
  for (let node: number | null = key(far.x, far.y); node !== null; node = parent.get(node) ?? null) {
    const position = gridToWorld(node % size, Math.floor(node / size));
    path.push({ x: position.x - origin.x, y: position.y - origin.y });
  }
  return path.reverse();
}
